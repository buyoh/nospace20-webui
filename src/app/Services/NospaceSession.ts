import type { ChildProcess } from 'child_process';
import type { TerminalExecutionStatus } from '../../interfaces/NospaceTypes';

/**
 * サーバ上のセッションの状態。CLI プロセスは run / compile を区別しないため 'compiling' を持たない
 * （コンパイル要求の初期状態 'compiling' は、要求の種類を知る Controller が付ける）。
 * ExecutionStatus の部分型として interfaces の終了状態から組み立て、値の二重定義を避ける。
 */
export type SessionStatus = 'running' | TerminalExecutionStatus;

/** Nospace 実行セッションの公開インターフェース */
export interface NospaceSession {
  readonly sessionId: string;
  readonly status: SessionStatus;
  readonly exitCode: number | null;
  /** プロセスが終了し、後始末（解放処理と onExit 通知）が完了したら解決する */
  readonly closed?: Promise<void>;
  kill(): void;
  sendStdin(data: string): void;
  /** 標準入力を閉じる（EOF を伝える）。batch モードで入力を渡し終えたときに呼ぶ */
  closeStdin(): void;
}

/**
 * セッションのイベントコールバック。
 *
 * BUG FIX: 以前のコールバックは sessionId を引数に持たず、呼び出し側が run() の戻り値
 * （session）を参照していた。run() / compile() はエラー時に onExit を同期的に呼ぶため、
 * 戻り値の const が未初期化の状態で参照され ReferenceError（TDZ）となり、socket.io の
 * ハンドラ内の例外としてサーバプロセスが停止していた。
 * 解決策として、sessionId と終了時の status をコールバック引数で渡し、戻り値に依存させない。
 */
export interface SessionCallbacks {
  onStdout: (sessionId: string, data: string) => void;
  onStderr: (sessionId: string, data: string) => void;
  onExit: (
    sessionId: string,
    status: SessionStatus,
    code: number | null
  ) => void;
}

/** 出力の送信先の混雑状況（背圧判定用） */
export interface OutputFlowControl {
  /** 送信待ちが高水位を超えているか */
  isCongested(): boolean;
  /** 送信待ちが捌けたときに呼ばれるリスナーを登録し、解除関数を返す */
  onDrain(listener: () => void): () => void;
}

/** ProcessNospaceSession の設定 */
export interface ProcessSessionOptions {
  /** 実行時間の上限（ミリ秒）。超えたらプロセスを kill する */
  timeoutMs: number;
}

/**
 * 子プロセスを監視するセッション（出力の中継・背圧・タイムアウト・kill・終了処理）。
 * 何を解放するか（一時ファイル・実行枠など）は組み立てる側が release で決め、
 * セッションは終了時に release を一度だけ呼ぶ。
 */
export class ProcessNospaceSession implements NospaceSession {
  private process: ChildProcess | null;
  private timeoutHandle: NodeJS.Timeout | null = null;
  private _status: SessionStatus = 'running';
  private _exitCode: number | null = null;
  private finalized = false;
  private paused = false;
  private unsubscribeDrain: (() => void) | null = null;
  private killRequested = false;
  private killFallbackHandle: NodeJS.Timeout | null = null;
  private resolveClosed!: () => void;
  readonly closed: Promise<void> = new Promise<void>((resolve) => {
    this.resolveClosed = resolve;
  });

  constructor(
    public readonly sessionId: string,
    process: ChildProcess,
    private callbacks: SessionCallbacks,
    private options: ProcessSessionOptions,
    /** 終了時に一度だけ呼ばれる解放処理（finalize から呼ぶ） */
    private release: () => void,
    private flowControl?: OutputFlowControl
  ) {
    this.process = process;

    // マルチバイト文字が chunk 境界で分断されないよう、ストリーム側でデコードする
    process.stdout?.setEncoding?.('utf8');
    process.stderr?.setEncoding?.('utf8');

    // Setup stdout handler
    process.stdout?.on('data', (data: string | Buffer) => {
      this.callbacks.onStdout(this.sessionId, data.toString());
      this.pauseIfCongested();
    });

    // Setup stderr handler
    process.stderr?.on('data', (data: string | Buffer) => {
      this.callbacks.onStderr(this.sessionId, data.toString());
      this.pauseIfCongested();
    });

    // BUG FIX: stdin の 'error' にリスナーがなく、すぐ終了するプロセスへ大きな入力を書き込むと
    // EPIPE が未処理の 'error' となりサーバプロセスが停止していた。
    // 書き込み先が既に閉じていること自体は異常ではないため、EPIPE は無視し、それ以外は記録する。
    process.stdin?.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code !== 'EPIPE') {
        console.error(`stdin error (session ${this.sessionId}):`, err);
      }
    });

    // 送信待ちが捌けたら出力の読み取りを再開する
    this.unsubscribeDrain =
      flowControl?.onDrain(() => this.resumeIfPossible()) ?? null;

    // Setup close handler
    // BUG FIX: 'exit' イベントは stdio ストリームの読み取り完了を保証しない。
    // 'close' イベントは stdio が閉じた後に発火するため、全 stdout/stderr データの
    // 受信を保証できる。'exit' を使うとコンパイル出力が欠損し実行に失敗する原因になっていた。
    process.on('close', (code: number | null) => {
      this.finalize(code, code === 0 ? 'finished' : 'error');
    });

    // BUG FIX: ChildProcess の 'error' イベントにリスナーがなく、spawn 失敗（EACCES / EAGAIN 等）
    // で未処理の 'error' となりサーバプロセスが停止していた。また spawn 失敗では 'close' が
    // 発火しないことがあり、一時ファイルとタイマーと実行枠が解放されなかった。
    // 解決策として 'error' でも冪等な finalize() を呼ぶ。
    process.on('error', (err: Error) => {
      if (this.finalized) return;
      this.callbacks.onStderr(this.sessionId, `${err.message}\n`);
      this.finalize(null, 'error');
    });

    // Setup timeout
    this.timeoutHandle = setTimeout(() => {
      if (!this.finalized) {
        this.callbacks.onStderr(
          this.sessionId,
          `\nProcess timeout (${this.options.timeoutMs / 1000}s). Killing...\n`
        );
        this.kill();
      }
    }, this.options.timeoutMs);
  }

  get status(): SessionStatus {
    return this._status;
  }

  get exitCode(): number | null {
    return this._exitCode;
  }

  /**
   * プロセスを終了させる。SIGTERM を送り、一定時間内に終了しなければ SIGKILL を送る。
   *
   * BUG FIX: 以前は `process.killed` で終了済みかを判定していた。ChildProcess.killed は
   * 「シグナルの送信に成功した」ことを表し、プロセスの終了を意味しない。SIGTERM の送信直後に
   * true になるため、2 秒後の `!process.killed` は常に偽で SIGKILL が送られず、SIGTERM を
   * 無視するプロセスが残り続けて実行枠も戻らなかった。また終了済みのセッションに kill() を
   * 呼ぶと status が 'killed' に書き換わっていた。
   * 解決策として、終了済みかは finalize() の完了（finalized）で判定し、
   * フォールバックのタイマーは cleanup() で解除する。
   */
  kill(): void {
    if (this.finalized || this.killRequested || !this.process) return;
    this.killRequested = true;
    this._status = 'killed';
    // 一時停止中のままだと残りの出力が読まれず 'close' が来ないため、読み取りを再開する
    this.resumeStreams();
    this.process.kill('SIGTERM');

    // Fallback to SIGKILL after 2 seconds
    this.killFallbackHandle = setTimeout(() => {
      this.killFallbackHandle = null;
      if (!this.finalized) {
        this.process?.kill('SIGKILL');
      }
    }, 2000);
  }

  sendStdin(data: string): void {
    if (this.process && this.process.stdin && !this.process.stdin.destroyed) {
      this.process.stdin.write(data);
    }
  }

  closeStdin(): void {
    if (this.process && this.process.stdin && !this.process.stdin.destroyed) {
      this.process.stdin.end();
    }
  }

  /**
   * 終了処理。'close' と 'error' の両方から呼ばれるため冪等にする。
   * タイマー・背圧リスナーを解除し、release を呼んでから onExit を一度だけ通知する。
   * onExit の中で次の実行を始められるよう、release は onExit より先に呼ぶ。
   */
  private finalize(code: number | null, status: SessionStatus): void {
    if (this.finalized) return;
    this.finalized = true;
    this._exitCode = code;
    // Don't overwrite 'killed' status
    if (this._status !== 'killed') {
      this._status = status;
    }
    this.cleanup();
    this.release();
    this.callbacks.onExit(this.sessionId, this._status, code);
    this.resolveClosed();
  }

  /**
   * 送信待ちが溜まっていれば、子プロセスの出力読み取りを止める。
   * パイプが満杯になると子プロセスの write がブロックされ、サーバ内に出力が溜まり続けない。
   */
  private pauseIfCongested(): void {
    if (this.paused || this._status === 'killed' || !this.flowControl) return;
    if (this.flowControl.isCongested()) {
      this.paused = true;
      this.process?.stdout?.pause?.();
      this.process?.stderr?.pause?.();
    }
  }

  private resumeIfPossible(): void {
    if (!this.paused || !this.flowControl) return;
    if (!this.flowControl.isCongested()) {
      this.resumeStreams();
    }
  }

  private resumeStreams(): void {
    if (!this.paused) return;
    this.paused = false;
    this.process?.stdout?.resume?.();
    this.process?.stderr?.resume?.();
  }

  private cleanup(): void {
    if (this.timeoutHandle) {
      clearTimeout(this.timeoutHandle);
      this.timeoutHandle = null;
    }
    if (this.killFallbackHandle) {
      clearTimeout(this.killFallbackHandle);
      this.killFallbackHandle = null;
    }
    this.unsubscribeDrain?.();
    this.unsubscribeDrain = null;
  }
}
