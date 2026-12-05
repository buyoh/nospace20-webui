// バックエンドのライフサイクル管理 + イベント配線フック

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSetAtom } from 'jotai';
import {
  executionStatusAtom,
  currentSessionIdAtom,
  outputEntriesAtom,
  exitCodeAtom,
  backendStateAtom,
  backendCompileChoicesAtom,
} from '../stores/executionAtom';
import {
  compileOutputAtom,
  compileStatusAtom,
  compileCompletionCountAtom,
} from '../stores/compileOutputAtom';
import { compileErrorsAtom } from '../stores/compileErrorsAtom';
import type { ExecutionBackend } from '../services/ExecutionBackend';
import type { Flavor } from '../stores/flavorAtom';
import { CompileSessionTracker } from '../libs/compileSession';
import type { OutputEntry } from '../../interfaces/NospaceTypes';
import {
  appendOutputEntry,
  DEFAULT_OUTPUT_LIMITS,
  type OutputLimits,
} from '../libs/outputBuffer';

/** ExecutionBackend を生成するファクトリ関数 */
export type BackendFactory = (flavor: Flavor) => Promise<ExecutionBackend>;

/** useExecutionBackend フックの返り値 */
export interface UseExecutionBackendResult {
  /** 現在アクティブなバックエンドへの参照 */
  backendRef: React.MutableRefObject<ExecutionBackend | null>;
  /**
   * コンパイルセッションの追跡。stdout の振り分けとコンパイル完了の判定に使う。
   * handleCompile が begin()、開始失敗・コンパイル済みコードの実行時に abort() を呼ぶ
   */
  compileSession: CompileSessionTracker;
  /** バックエンドを破棄して再生成・再初期化する（初期化失敗時の再試行用） */
  retry: () => void;
  /**
   * 出力パネルにエントリを追加する（保持量の上限を適用する）。
   * backend の出力・対話入力のエコー・開始失敗のメッセージは、すべてこの関数を通す
   */
  appendOutput: (entry: OutputEntry) => void;
}

/** unknown なエラーを表示用メッセージにする */
function toErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  return 'Failed to initialize the execution backend';
}

/**
 * バックエンドのライフサイクル管理とイベント配線を担うフック。
 * Flavor が変わると古いバックエンドを dispose し、新しいバックエンドを生成・初期化する。
 * onOutput / onStatusChange / onCompileErrors コールバックを設定し、各 atom に反映する。
 * 初期化の進行状況・失敗・切断は backendStateAtom に反映する。
 *
 * @param outputLimits 出力パネルが保持する量の上限（省略時は既定値）
 */
export function useExecutionBackend(
  flavor: Flavor,
  backendFactory: BackendFactory,
  outputLimits: OutputLimits = DEFAULT_OUTPUT_LIMITS
): UseExecutionBackendResult {
  const setOutputEntries = useSetAtom(outputEntriesAtom);
  const setCompileOutput = useSetAtom(compileOutputAtom);
  const setCompileErrors = useSetAtom(compileErrorsAtom);
  const setCompileStatus = useSetAtom(compileStatusAtom);
  const setCompileCompletionCount = useSetAtom(compileCompletionCountAtom);
  const setExecutionStatus = useSetAtom(executionStatusAtom);
  const setCurrentSessionId = useSetAtom(currentSessionIdAtom);
  const setExitCode = useSetAtom(exitCodeAtom);
  const setBackendState = useSetAtom(backendStateAtom);
  const setBackendCompileChoices = useSetAtom(backendCompileChoicesAtom);

  const backendRef = useRef<ExecutionBackend | null>(null);
  // 初回の描画でだけ生成する（useRef の初期値に new を書くと、描画のたびに生成されるため）
  const compileSessionRef = useRef<CompileSessionTracker | null>(null);
  if (compileSessionRef.current === null) {
    compileSessionRef.current = new CompileSessionTracker();
  }
  const compileSession = compileSessionRef.current;
  /** 出力の保持上限（effect の再実行を避けるため ref で参照する） */
  const outputLimitsRef = useRef(outputLimits);
  outputLimitsRef.current = outputLimits;

  /** 直前の effect で使った flavor。初回マウントと flavor 変更を区別する */
  const lastFlavorRef = useRef<Flavor | null>(null);

  // 再試行のたびに増やし、effect を再実行してバックエンドを再生成する
  const [retryToken, setRetryToken] = useState(0);
  const retry = useCallback(() => setRetryToken((n) => n + 1), []);

  // BUG FIX: 以前は InputPanel（対話入力のエコー）と useNospaceExecution（開始失敗のメッセージ）が
  // 出力の atom に直接書き込み、注入された outputLimits ではなく既定の上限を使っていた。
  // 解決策として、出力への追加をこの関数に集約し、同じ上限を適用する。
  const appendOutput = useCallback(
    (entry: OutputEntry) => {
      setOutputEntries((prev) =>
        appendOutputEntry(prev, entry, outputLimitsRef.current)
      );
    },
    [setOutputEntries]
  );

  // Flavor 変更時にバックエンドを再生成し、イベント配線を設定する
  useEffect(() => {
    // BUG FIX: 以前は `await backend.init()` の後に cancelled を確認せず、
    // backendRef.current を無条件に上書きしていた。接続に時間がかかる websocket の init が
    // 後から完了すると、すでに wasm へ戻していても websocket の backend が採用され、
    // 表示は WASM なのに実行はサーバへ飛ぶ状態になっていた（アンマウント後の完了ではリークも発生）。
    // 解決策として、この effect が所有する backend をローカル変数で保持し、
    // 各 await の後で cancelled を確認する。cleanup もこのローカル変数だけを dispose する。
    let cancelled = false;
    // dispose 済みの backend が遅れて呼ぶコールバックを atom に反映しないためのフラグ
    let disposed = false;
    let backend: ExecutionBackend | null = null;
    const isStale = () => cancelled || disposed;

    // flavor 切り替え時に旧 backend の実行状態・コンパイル追跡状態を引き継がない。
    // 初回マウントと再試行（flavor 不変）では、既存の状態を維持する
    if (lastFlavorRef.current !== null && lastFlavorRef.current !== flavor) {
      setExecutionStatus('idle');
      setCurrentSessionId(null);
      setCompileStatus(null);
      setBackendCompileChoices(null);
      compileSession.abort();
    }
    lastFlavorRef.current = flavor;
    setBackendState({ kind: 'initializing' });

    (async () => {
      try {
        const created = await backendFactory(flavor);
        if (cancelled) {
          created.dispose();
          return;
        }
        backend = created;

        // コンパイル中は stdout を compileOutputAtom にルーティングし、
        // それ以外は outputEntriesAtom に送る
        backend.onOutput((entry) => {
          if (isStale()) return;
          const compileTarget = compileSession.target;
          if (compileTarget !== null && entry.type === 'stdout') {
            setCompileOutput((prev) => ({
              output: (prev?.output ?? '') + entry.data,
              target: compileTarget,
            }));
          } else {
            appendOutput(entry);
          }
        });

        backend.onStatusChange((status, sessionId, exitCode) => {
          if (isStale()) return;
          // コンパイル中に非 compiling の status を受け取ったら、コンパイルの成否を確定する
          const result = compileSession.handleStatus(status);
          if (result) {
            setCompileStatus(result);
            setCompileCompletionCount((n) => n + 1);
          }
          setExecutionStatus(status);
          setCurrentSessionId(sessionId);
          if (exitCode !== undefined) {
            setExitCode(exitCode ?? null);
          }
        });

        backend.onCompileErrors((errors) => {
          if (isStale()) return;
          setCompileErrors(errors);
          // エラー発生を記録（コンパイル完了時にステータスを 'error' に設定するため）
          compileSession.recordErrors(errors.length);
        });

        backend.onConnectionChange?.((state) => {
          if (isStale()) return;
          if (state === 'connected') {
            setBackendState({ kind: 'ready' });
          } else if (state === 'reconnecting') {
            setBackendState({ kind: 'disconnected' });
          } else {
            setBackendState({
              kind: 'error',
              message: 'Disconnected by server',
            });
          }
        });

        // バックエンドを初期化
        await backend.init();
        if (cancelled) return; // dispose は cleanup が行う

        backendRef.current = backend;
        // backend が選択肢を提供する場合のみ設定する（提供しない場合は flavor の既定値が使われる）
        const choices = backend.getCompileOptionChoices?.();
        setBackendCompileChoices(choices ? { flavor, choices } : null);
        setBackendState({ kind: 'ready' });
      } catch (err) {
        if (cancelled) return;
        console.error(
          `[useExecutionBackend] Failed to initialize ${flavor} backend:`,
          err
        );
        // 準備できていない backend は採用せず、失敗を UI に伝えて再試行できるようにする
        disposed = true;
        backend?.dispose();
        backend = null;
        setBackendCompileChoices(null);
        setBackendState({ kind: 'error', message: toErrorMessage(err) });
      }
    })();

    return () => {
      cancelled = true;
      if (backend) {
        if (backendRef.current === backend) {
          backendRef.current = null;
        }
        backend.dispose();
        disposed = true;
      }
    };
  }, [
    flavor,
    backendFactory,
    retryToken,
    setOutputEntries,
    setCompileOutput,
    setCompileErrors,
    setCompileStatus,
    setCompileCompletionCount,
    setExecutionStatus,
    setCurrentSessionId,
    setExitCode,
    setBackendState,
    setBackendCompileChoices,
    compileSession,
    appendOutput,
  ]);

  return {
    backendRef,
    compileSession,
    retry,
    appendOutput,
  };
}
