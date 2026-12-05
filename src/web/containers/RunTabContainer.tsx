import React from 'react';
import { useAtom, useAtomValue } from 'jotai';
import { batchInputAtom, outputEntriesAtom } from '../stores/executionAtom';
import { executionOptionsAtom } from '../stores/optionsAtom';
import {
  ExecutionOptions,
  type ExecutionOptionsProps,
  type ExecutionOptionsVisibility,
} from '../components/execution/ExecutionOptions';
import { ExecutionControls } from '../components/execution/ExecutionControls';
import {
  OutputPanel,
  type OutputPanelProps,
} from '../components/execution/OutputPanel';
import {
  InputPanel,
  type InputPanelProps,
} from '../components/execution/InputPanel';
import type { UseNospaceExecutionResult } from '../hooks/useNospaceExecution';

/** RunTabContainer の Props */
export interface RunTabContainerProps {
  /** シェルが所有する実行状態（backend はシェルで 1 つだけ持つ） */
  execution: UseNospaceExecutionResult;
  /** backend の状態表示（シェルが生成する） */
  statusBar: React.ReactNode;
  /**
   * コンパイルし、成功したら続けて実行する。タブを切り替えても自動実行を失わないよう、
   * 待機の状態（useCompileAndRun）はシェルが持つ
   */
  compileAndRun: (batchInput: string) => void;
  /** テスト・DI 用: 子コンポーネントの差し替え */
  components?: {
    ExecutionOptions?: React.ComponentType<ExecutionOptionsProps>;
    OutputPanel?: React.ComponentType<OutputPanelProps>;
    InputPanel?: React.ComponentType<InputPanelProps>;
  };
}

/** Run タブ: 実行オプション・Compile/Run・コンパイル済みコードの実行・出力・入力 */
export const RunTabContainer: React.FC<RunTabContainerProps> = ({
  execution,
  statusBar,
  compileAndRun,
  components,
}) => {
  const {
    ExecutionOptions: ExecutionOptionsImpl = ExecutionOptions,
    OutputPanel: OutputPanelImpl = OutputPanel,
    InputPanel: InputPanelImpl = InputPanel,
  } = components ?? {};
  const [batchInput, setBatchInput] = useAtom(batchInputAtom);
  const [executionOptions, setExecutionOptions] = useAtom(executionOptionsAtom);
  const outputEntries = useAtomValue(outputEntriesAtom);
  const { compileOutput, handleRunCompileOutput } = execution;

  // コンパイル済みコードは batch で実行するため、入力モードは効果がなく表示しない
  const visibility: ExecutionOptionsVisibility = {
    inputMode: false,
    stepLimits: execution.capabilities.supportsStepLimits,
  };

  const canRunCompiled =
    compileOutput !== null && compileOutput.target === 'ws';

  const handleRunCompiled = () => {
    if (compileOutput?.target === 'ws') {
      handleRunCompileOutput(compileOutput.output, batchInput);
    }
  };

  return (
    <>
      <ExecutionOptionsImpl
        options={executionOptions}
        onChange={setExecutionOptions}
        visibility={visibility}
      />
      {statusBar}
      <ExecutionControls
        isRunning={execution.isRunning}
        disabled={execution.backendState.kind !== 'ready'}
        onCompileAndRun={() => compileAndRun(batchInput)}
        onRun={handleRunCompiled}
        runDisabled={!canRunCompiled}
        onKill={execution.handleKill}
      />
      <OutputPanelImpl
        entries={outputEntries}
        onClear={execution.handleClearOutput}
      />
      {/* コンパイル済みコードの実行は batch 固定（useNospaceExecution.handleRunCompileOutput） */}
      <InputPanelImpl
        inputMode="batch"
        isRunning={execution.isRunning}
        onSendStdin={execution.handleSendStdin}
        batchInput={batchInput}
        onBatchInputChange={setBatchInput}
      />
    </>
  );
};
