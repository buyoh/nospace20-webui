import type { UseNospaceExecutionResult } from '../../../web/hooks/useNospaceExecution';
import {
  BACKEND_CAPABILITIES,
  DEFAULT_COMPILE_OPTION_CHOICES,
} from '../../../web/services/backendCapabilities';

/** ハンドラの呼び出しを記録する、UseNospaceExecutionResult のスタブ */
export interface ExecutionStub extends UseNospaceExecutionResult {
  /** 呼ばれたハンドラ名と引数の記録 */
  calls: Array<[string, ...unknown[]]>;
}

/**
 * タブのコンテナに渡す実行状態のスタブを作る（backend を生成せずにコンテナを検証するため）。
 * 指定した項目だけ差し替える。
 */
export function createExecutionStub(
  overrides: Partial<UseNospaceExecutionResult> = {}
): ExecutionStub {
  const calls: Array<[string, ...unknown[]]> = [];
  return {
    calls,
    isRunning: false,
    handleCompile: () => {
      calls.push(['handleCompile']);
      return true;
    },
    handleRunCompileOutput: (code, stdin) =>
      calls.push(['handleRunCompileOutput', code, stdin]),
    handleKill: () => calls.push(['handleKill']),
    handleSendStdin: (data) => calls.push(['handleSendStdin', data]),
    handleClearOutput: () => calls.push(['handleClearOutput']),
    compileOutput: null,
    compileStatus: null,
    compileCompletionCount: 0,
    backendState: { kind: 'ready' },
    retryBackend: () => calls.push(['retryBackend']),
    capabilities: BACKEND_CAPABILITIES.wasm,
    compileOptionChoices: DEFAULT_COMPILE_OPTION_CHOICES.wasm,
    ...overrides,
  };
}
