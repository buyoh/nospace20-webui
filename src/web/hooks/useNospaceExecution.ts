import { useCallback, useMemo } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import { sourceCodeAtom } from '../stores/editorAtom';
import {
  executionOptionsAtom,
  compileOptionsAtom,
} from '../stores/optionsAtom';
import {
  executionStatusAtom,
  outputEntriesAtom,
  backendStateAtom,
  backendCapabilitiesAtom,
  compileOptionChoicesAtom,
  type BackendState,
} from '../stores/executionAtom';
import type {
  CompileOptionChoices,
  ExecutionBackendCapabilities,
} from '../services/backendCapabilities';
import { resolveCompileOptions } from '../libs/compileOptionResolver';
import {
  compileOutputAtom,
  compileStatusAtom,
  compileCompletionCountAtom,
  type CompileStatus,
} from '../stores/compileOutputAtom';
import { compileErrorsAtom } from '../stores/compileErrorsAtom';
import { flavorAtom } from '../stores/flavorAtom';
import type { Flavor } from '../stores/flavorAtom';
import type { CompileOutput } from '../stores/compileOutputAtom';
import {
  useExecutionBackend,
  type BackendFactory,
} from './useExecutionBackend';
// Note: ServerExecutionBackend is dynamically imported for tree-shaking
// import { WasmExecutionBackend } from '../services/WasmExecutionBackend';

/** ExecutionBackend を生成するファクトリ関数（後方互換のため再エクスポート） */
export type { BackendFactory };

/** useNospaceExecution フックの返り値 */
export interface UseNospaceExecutionResult {
  /** 実行中またはコンパイル中かどうか */
  isRunning: boolean;
  /** ソースコードをコンパイルする。コンパイルを開始したら true（準備未完了・実行中・開始失敗は false） */
  handleCompile: () => boolean;
  /** コンパイル済みコードを実行する（Whitespace ターゲット時のみ） */
  handleRunCompileOutput: (compiledCode: string, stdinData?: string) => void;
  /** 実行中のプロセスを停止する */
  handleKill: () => void;
  /** 標準入力にデータを送信し、出力にエコーする */
  handleSendStdin: (data: string) => void;
  /** 出力をクリアする */
  handleClearOutput: () => void;
  /** コンパイル結果 */
  compileOutput: CompileOutput | null;
  /** 直前のコンパイル結果ステータス */
  compileStatus: CompileStatus;
  /** 終了したコンパイルの回数（コンパイルの終了の検出に使う） */
  compileCompletionCount: number;
  /** 実行バックエンドの状態（初期化中・準備完了・切断・失敗） */
  backendState: BackendState;
  /** バックエンドの再生成・再初期化を行う（初期化失敗時の再試行用） */
  retryBackend: () => void;
  /** 現在の flavor の backend が対応する機能 */
  capabilities: ExecutionBackendCapabilities;
  /** コンパイルオプションの選択肢 */
  compileOptionChoices: CompileOptionChoices;
}

/** デフォルトの BackendFactory（動的インポートを使用） */
const defaultBackendFactory: BackendFactory = async (flavor: Flavor) => {
  if (flavor === 'websocket') {
    const { ServerExecutionBackend } =
      await import('../services/ServerExecutionBackend');
    return new ServerExecutionBackend();
  } else {
    // WASM backend
    const { WasmExecutionBackend } =
      await import('../services/WasmExecutionBackend');
    return new WasmExecutionBackend();
  }
};

/**
 * nospace の実行・コンパイルを操作するアプリケーション hook。
 * backend のライフサイクル（useExecutionBackend）の上に、コンパイル・コンパイル済みコードの実行・
 * 停止・対話入力の操作と、送信するオプションの決定（capabilities と選択肢による実効値）を提供する。
 * backend を 1 つだけ持つよう、ExecutionContainer（シェル）だけが呼ぶ。
 */
export function useNospaceExecution(
  backendFactory: BackendFactory = defaultBackendFactory
): UseNospaceExecutionResult {
  const flavor = useAtomValue(flavorAtom);
  const sourceCode = useAtomValue(sourceCodeAtom);
  const executionOptions = useAtomValue(executionOptionsAtom);
  const compileOptions = useAtomValue(compileOptionsAtom);
  const executionStatus = useAtomValue(executionStatusAtom);
  const setExecutionStatus = useSetAtom(executionStatusAtom);
  const backendState = useAtomValue(backendStateAtom);
  const setOutputEntries = useSetAtom(outputEntriesAtom);
  const capabilities = useAtomValue(backendCapabilitiesAtom);
  const compileOptionChoices = useAtomValue(compileOptionChoicesAtom);
  const compileOutput = useAtomValue(compileOutputAtom);
  const setCompileOutput = useSetAtom(compileOutputAtom);
  const setCompileErrors = useSetAtom(compileErrorsAtom);
  const compileStatus = useAtomValue(compileStatusAtom);
  const compileCompletionCount = useAtomValue(compileCompletionCountAtom);
  const setCompileStatus = useSetAtom(compileStatusAtom);

  // バックエンドのライフサイクル管理とイベント配線は useExecutionBackend に委譲
  const {
    backendRef,
    compileSession,
    retry: retryBackend,
    appendOutput,
  } = useExecutionBackend(flavor, backendFactory);

  const isRunning =
    executionStatus === 'running' || executionStatus === 'compiling';
  const backendReady = backendState.kind === 'ready';

  /**
   * 実行・コンパイルの開始に失敗した（未接続などで backend が同期的に例外を投げた）ときに、
   * 楽観的に設定した running / compiling のまま固着しないよう error に戻して理由を表示する。
   */
  const handleStartFailure = useCallback(
    (err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      compileSession.abort();
      setExecutionStatus('error');
      appendOutput({
        type: 'system',
        data: `\n[Failed to start: ${message}]\n`,
        timestamp: Date.now(),
      });
    },
    [compileSession, setExecutionStatus, appendOutput]
  );

  // BUG FIX: 以前は flavor が wasm になると executionOptions.inputMode を 'batch' に書き換える effect があり、
  // websocket に戻しても利用者の設定（interactive）に戻らなかった。
  // 解決策として atom は書き換えず、表示と送信の両方を capabilities とタブから決める
  // （コンパイル済みコードの実行は常に batch。ExecutionOptions の visibility を参照）。

  /**
   * 送信するコンパイルオプション（選択肢に含まれない値を除いた実効値）。
   * BUG FIX: 以前は atom の値をそのまま送っており、websocket で WASM 専用の ex-ws を選ぶと
   * サーバに拒否され、効果のない optPasses も送っていた。解決策として、表示と同じ実効値を送る。
   */
  // 毎回新しいオブジェクトにすると、これに依存するハンドラが描画のたびに作り直されるため memo 化する
  const effectiveCompileOptions = useMemo(
    () => resolveCompileOptions(compileOptions, compileOptionChoices),
    [compileOptions, compileOptionChoices]
  );

  const handleCompile = useCallback((): boolean => {
    const backend = backendRef.current;
    if (!backend || !backend.isReady() || !backendReady || isRunning) {
      return false;
    }

    // 出力の記録先のターゲットは、送信するものと同じ実効値にする。atom の生の target を使うと、
    // websocket で atom が ex-ws のまま ws でコンパイルしたとき ex-ws と記録され、Run が無効になる
    compileSession.begin(effectiveCompileOptions.target);
    setCompileOutput(null);
    setCompileErrors([]);
    setCompileStatus(null);
    setOutputEntries([]);
    setExecutionStatus('compiling');
    try {
      backend.compile(sourceCode, effectiveCompileOptions);
    } catch (err) {
      setCompileStatus('error');
      handleStartFailure(err);
      return false;
    }
    return true;
  }, [
    compileSession,
    sourceCode,
    effectiveCompileOptions,
    isRunning,
    backendReady,
    setOutputEntries,
    setCompileOutput,
    setCompileErrors,
    setCompileStatus,
    setExecutionStatus,
    handleStartFailure,
  ]);

  /** コンパイル済みコードを実行する（Whitespace ターゲット時のみ） */
  const handleRunCompileOutput = useCallback(
    (compiledCode: string, stdinData?: string) => {
      const backend = backendRef.current;
      if (!backend || !backend.isReady() || !backendReady || isRunning) return;

      compileSession.abort();
      setOutputEntries([]);
      setExecutionStatus('running');
      try {
        backend.run(
          compiledCode,
          {
            language: 'ws',
            debug: executionOptions.debug,
            strictHeap: executionOptions.strictHeap,
            randomizeHeap: executionOptions.randomizeHeap,
            maxMemoryCells: executionOptions.maxMemoryCells,
            inputMode: 'batch',
            stepBudget: executionOptions.stepBudget,
            maxTotalSteps: executionOptions.maxTotalSteps,
            // VM の debug 拡張はコンパイル時の --std-ext と揃える（揃わないと __assert / __trace が無効になる）
            stdExtensions: effectiveCompileOptions.stdExtensions,
          },
          stdinData
        );
      } catch (err) {
        handleStartFailure(err);
      }
    },
    [
      compileSession,
      executionOptions,
      effectiveCompileOptions.stdExtensions,
      isRunning,
      backendReady,
      setOutputEntries,
      setExecutionStatus,
      handleStartFailure,
    ]
  );

  const handleKill = useCallback(() => {
    backendRef.current?.kill();
  }, []);

  /** 対話入力を送信し、出力にエコーする（送信 → エコーの順） */
  const handleSendStdin = useCallback(
    (data: string) => {
      backendRef.current?.sendStdin(data);
      appendOutput({
        type: 'stdin-echo',
        data: `> ${data}\n`,
        timestamp: Date.now(),
      });
    },
    [appendOutput]
  );

  const handleClearOutput = useCallback(() => {
    setOutputEntries([]);
  }, [setOutputEntries]);

  return {
    isRunning,
    handleCompile,
    handleRunCompileOutput,
    handleKill,
    handleSendStdin,
    handleClearOutput,
    compileOutput,
    compileStatus,
    compileCompletionCount,
    backendState,
    retryBackend,
    capabilities,
    compileOptionChoices,
  };
}
