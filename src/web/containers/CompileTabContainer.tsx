import React from 'react';
import { useAtom } from 'jotai';
import { compileOptionsAtom } from '../stores/optionsAtom';
import { whitespaceDisplayModeAtom } from '../stores/compileOutputAtom';
import {
  CompileOptions,
  type CompileOptionsProps,
} from '../components/execution/CompileOptions';
import { CompileOutputPanel } from '../components/execution/CompileOutputPanel';
import { ExecutionControls } from '../components/execution/ExecutionControls';
import type { UseNospaceExecutionResult } from '../hooks/useNospaceExecution';

/** CompileTabContainer の Props */
export interface CompileTabContainerProps {
  /** シェルが所有する実行状態（backend はシェルで 1 つだけ持つ） */
  execution: UseNospaceExecutionResult;
  /** backend の状態表示（シェルが生成する） */
  statusBar: React.ReactNode;
  /** コンパイル出力パネルの折りたたみ状態（タブを切り替えても保持するためシェルが持つ） */
  compileOutputCollapsed: boolean;
  onToggleCompileOutput: () => void;
  /** テスト・DI 用: 子コンポーネントの差し替え */
  components?: {
    CompileOptions?: React.ComponentType<CompileOptionsProps>;
  };
}

/** Compile タブ: コンパイルオプション・コンパイル操作・コンパイル出力 */
export const CompileTabContainer: React.FC<CompileTabContainerProps> = ({
  execution,
  statusBar,
  compileOutputCollapsed,
  onToggleCompileOutput,
  components,
}) => {
  const { CompileOptions: CompileOptionsImpl = CompileOptions } =
    components ?? {};
  const [compileOptions, setCompileOptions] = useAtom(compileOptionsAtom);
  const [displayMode, setDisplayMode] = useAtom(whitespaceDisplayModeAtom);

  return (
    <>
      <CompileOptionsImpl
        options={compileOptions}
        onChange={setCompileOptions}
        choices={execution.compileOptionChoices}
      />
      {statusBar}
      <ExecutionControls
        isRunning={execution.isRunning}
        disabled={execution.backendState.kind !== 'ready'}
        onCompile={execution.handleCompile}
        onKill={execution.handleKill}
        compileStatus={execution.compileStatus}
      />
      <CompileOutputPanel
        compileOutput={execution.compileOutput}
        isRunning={execution.isRunning}
        collapsed={compileOutputCollapsed}
        onToggleCollapse={onToggleCompileOutput}
        displayMode={displayMode}
        onDisplayModeChange={setDisplayMode}
      />
    </>
  );
};
