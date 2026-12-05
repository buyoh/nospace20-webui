import { ChildProcess } from 'child_process';
import { writeFileSync, unlinkSync, existsSync, mkdirSync } from 'fs';
import { randomUUID } from 'crypto';
import {
  ExecutionSlotLimiter,
  ExecutionLimitError,
} from './ExecutionSlotLimiter';
import { createProcessSpawner } from './ChildProcessEnv';
import { TempSourceFileStore, type FileSystem } from './TempSourceFileStore';
import {
  ProcessNospaceSession,
  type NospaceSession,
  type OutputFlowControl,
  type SessionCallbacks,
} from './NospaceSession';
import {
  buildCompileArgs,
  buildRunArgs,
  isCliCompileTarget,
} from './NospaceCliArgs';
import type { RunOptions, CompileOptions } from '../../interfaces/NospaceTypes';

// 既存の import 元（Controller・SocketFlowControl・テスト）を変えずに済むよう再エクスポートする
export type { FileSystem } from './TempSourceFileStore';
export type {
  NospaceSession,
  SessionCallbacks,
  OutputFlowControl,
  SessionStatus,
} from './NospaceSession';
export { ExecutionLimitError };

/** プロセス生成の抽象 */
export interface ProcessSpawner {
  spawn(command: string, args: string[]): ChildProcess;
}

/** 設定値の抽象 */
export interface ExecutionConfig {
  /** nospace20（コンパイラ）のパス */
  nospaceBinPath: string;
  /** whitespace20（Whitespace VM）のパス */
  whitespaceBinPath: string;
  nospaceTimeout: number;
  /** 同時実行プロセス数の上限 */
  nospaceMaxProcesses: number;
}

/** デフォルトのFileSystem実装 */
const defaultFileSystem: FileSystem = {
  existsSync,
  writeFileSync: (path: string, data: string, encoding?: string) => {
    writeFileSync(path, data, {
      encoding: (encoding as BufferEncoding) || 'utf-8',
    });
  },
  unlinkSync,
  mkdirSync,
};

/**
 * Nospace CLI の実行セッションを管理するサービス。
 * 起動の手順（終了中チェック → 実行枠 → 一時ファイル → バイナリ確認 → spawn → セッション登録）と、
 * セッションの登録・終了時の一括 kill を担う。CLI 引数は NospaceCliArgs、一時ファイルは
 * TempSourceFileStore、プロセスの監視は ProcessNospaceSession に委ねる。
 */
export class NospaceExecutionService {
  private sessions = new Map<string, NospaceSession>();
  /**
   * 終了（後始末の完了）までの実プロセスのセッション。
   * removeSession で sessions から外されても、プロセスが終了するまでは killAll の待機対象にする。
   */
  private liveSessions = new Set<NospaceSession>();
  private shuttingDown = false;
  private readonly limiter: ExecutionSlotLimiter;
  private readonly tempFiles: TempSourceFileStore;

  constructor(
    private readonly config: ExecutionConfig,
    private readonly fs: FileSystem = defaultFileSystem,
    private readonly spawner: ProcessSpawner = createProcessSpawner(),
    limiter?: ExecutionSlotLimiter
  ) {
    this.limiter =
      limiter ?? new ExecutionSlotLimiter(config.nospaceMaxProcesses);
    this.tempFiles = new TempSourceFileStore(fs);
  }

  /**
   * Whitespace コードを whitespace20 で実行する。
   *
   * nospace20 は v4.0.0 でコンパイラ専用になり、nospace のソースを直接実行できない。
   * nospace のソースは、先にコンパイルして得た Whitespace を渡すこと。
   * @throws {ExecutionLimitError} 同時実行数の上限に達している場合
   */
  run(
    code: string,
    options: RunOptions,
    callbacks: SessionCallbacks,
    flowControl?: OutputFlowControl
  ): NospaceSession {
    if (options.language !== 'ws') {
      return this.failSession(
        randomUUID(),
        'Only Whitespace code can be run. Compile the nospace source first.\n',
        callbacks
      );
    }

    const args = buildRunArgs(options);

    return this.spawnSession(
      code,
      args,
      this.config.whitespaceBinPath,
      'whitespace20',
      '.ws',
      callbacks,
      flowControl
    );
  }

  /**
   * Compile source code with nospace20
   * @throws {ExecutionLimitError} 同時実行数の上限に達している場合
   */
  compile(
    code: string,
    options: CompileOptions,
    callbacks: SessionCallbacks,
    flowControl?: OutputFlowControl
  ): NospaceSession {
    // Validate compile target: ex-ws is WASM-only and not supported by CLI
    if (!isCliCompileTarget(options.target)) {
      return this.failSession(
        randomUUID(),
        `Unsupported compile target: ${options.target}\n`,
        callbacks
      );
    }

    const args = buildCompileArgs(options);

    return this.spawnSession(
      code,
      args,
      this.config.nospaceBinPath,
      'nospace20',
      '.ns',
      callbacks,
      flowControl
    );
  }

  /**
   * Get session by ID
   */
  getSession(sessionId: string): NospaceSession | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * 実行中の全セッションを終了させ、終了（後始末の完了）を待つ。サーバ終了時に呼ぶ。
   * 終了しないセッションがあっても timeoutMs で待つのをやめる。
   */
  async killAll(timeoutMs = 3000): Promise<void> {
    // 以後の起動を拒否する（待機中に届いた run が、終了処理の対象から漏れて孤児になるのを防ぐ）
    this.shuttingDown = true;
    // BUG FIX: Controller は kill 直後に removeSession するため、sessions だけを走査すると、
    // SIGTERM を無視して終了待ちのプロセスを見逃し、SIGKILL のフォールバック前にサーバが終了して
    // 孤児になっていた。プロセスが終了するまで保持する liveSessions も対象にする。
    const sessions = Array.from(
      new Set([...this.sessions.values(), ...this.liveSessions])
    );
    for (const session of sessions) {
      session.kill();
    }
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, timeoutMs);
    });
    await Promise.race([
      Promise.all(sessions.map((s) => s.closed ?? Promise.resolve())),
      timeout,
    ]);
    clearTimeout(timer);
  }

  /**
   * Remove session from registry
   */
  removeSession(sessionId: string): void {
    this.sessions.delete(sessionId);
  }

  /**
   * プロセスを起動せずにエラーで終了するセッションを作り、コールバックへ通知する。
   *
   * BUG FIX: 以前は sessions.set() がコールバック呼び出しより後だったため、コールバック内の
   * removeSession が先に走り、errorSession が Map に残り続けていた（メモリリーク）。
   * また一時ファイルの書き込み失敗は throw されており、socket.io のハンドラ内の例外として
   * サーバプロセスが停止していた。解決策として、先に登録してから通知し、例外は投げない。
   */
  private failSession(
    sessionId: string,
    message: string,
    callbacks: SessionCallbacks
  ): NospaceSession {
    const errorSession: NospaceSession = {
      sessionId,
      status: 'error',
      exitCode: 1,
      kill: () => {},
      sendStdin: () => {},
      closeStdin: () => {},
    };
    this.sessions.set(sessionId, errorSession);
    callbacks.onStderr(sessionId, message);
    callbacks.onExit(sessionId, 'error', 1);
    return errorSession;
  }

  /**
   * 実行枠の確保・一時ファイルへの書き込み・バイナリ存在チェック・プロセス spawn を行う共通処理。
   * run()（whitespace20）/ compile()（nospace20）の両方から呼び出される。
   */
  private spawnSession(
    code: string,
    args: string[],
    binPath: string,
    binName: string,
    sourceExt: string,
    callbacks: SessionCallbacks,
    flowControl?: OutputFlowControl
  ): NospaceSession {
    // サーバ終了中に新しいプロセスを起動すると、終了処理の対象から漏れて孤児になる
    if (this.shuttingDown) {
      throw new ExecutionLimitError('Server is shutting down.');
    }
    const releaseSlot = this.limiter.tryAcquire();
    if (!releaseSlot) {
      throw new ExecutionLimitError();
    }

    const sessionId = randomUUID();

    // Write code to temporary file
    let tempFilePath: string;
    try {
      tempFilePath = this.tempFiles.write(sessionId, code, sourceExt);
    } catch (error) {
      releaseSlot();
      return this.failSession(
        sessionId,
        `Failed to write temporary file: ${error}\n`,
        callbacks
      );
    }

    // Check if binary exists
    if (!this.fs.existsSync(binPath)) {
      releaseSlot();
      this.tempFiles.remove(tempFilePath);
      return this.failSession(
        sessionId,
        `${binName} binary not found at: ${binPath}\n`,
        callbacks
      );
    }

    // Spawn process
    let process: ChildProcess;
    try {
      process = this.spawner.spawn(binPath, [...args, tempFilePath]);
    } catch (error) {
      releaseSlot();
      this.tempFiles.remove(tempFilePath);
      return this.failSession(
        sessionId,
        `Failed to start process: ${error}\n`,
        callbacks
      );
    }

    const session = new ProcessNospaceSession(
      sessionId,
      process,
      callbacks,
      { timeoutMs: this.config.nospaceTimeout },
      // finalize() から一度だけ呼ばれる。一時ファイルの削除 → 実行枠の解放の順（以前の cleanup と同じ）
      () => {
        this.tempFiles.remove(tempFilePath);
        releaseSlot();
      },
      flowControl
    );

    this.sessions.set(sessionId, session);
    this.liveSessions.add(session);
    void session.closed.then(() => this.liveSessions.delete(session));

    return session;
  }
}
