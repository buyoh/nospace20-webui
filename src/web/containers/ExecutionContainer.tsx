import React, { useState, useEffect } from 'react';
import { useAtom, useAtomValue, useSetAtom } from 'jotai';
import { flavorAtom } from '../stores/flavorAtom';
import { operationModeAtom } from '../stores/testEditorAtom';
import { sourceCodeAtom } from '../stores/editorAtom';
import { BackendStatusBar } from '../components/execution/BackendStatusBar';
import { OperationModeTabs } from '../components/execution/OperationModeTabs';
import { SampleList } from '../components/editor/SampleList';
import { editorSamples } from '../libs/editorSamples';
import {
  useNospaceExecution,
  type BackendFactory,
} from '../hooks/useNospaceExecution';
import { useCompileAndRun } from '../hooks/useCompileAndRun';
import { TestEditorContainer } from './TestEditorContainer';
import {
  CompileTabContainer,
  type CompileTabContainerProps,
} from './CompileTabContainer';
import { RunTabContainer, type RunTabContainerProps } from './RunTabContainer';
import './styles/ExecutionContainer.scss';

/** ExecutionContainer の Props */
interface ExecutionContainerProps {
  /** テスト用バックエンドファクトリ（依存性注入） */
  backendFactory?: BackendFactory;
  /**
   * テスト・DI 用: タブの中身の差し替え。
   * 省略時は各コンポーネントのデフォルト実装を使用する。
   * タブ内の子コンポーネントは、各タブのコンテナの components prop で差し替える。
   */
  components?: {
    TestEditorContainer?: React.ComponentType;
    SampleList?: typeof SampleList;
    CompileTabContainer?: React.ComponentType<CompileTabContainerProps>;
    RunTabContainer?: React.ComponentType<RunTabContainerProps>;
  };
}

/**
 * 実行パネルのシェル。タブ（Compile / Run / TestEditor / Sample）の表示と切替を担い、
 * 各タブの中身はタブごとのコンテナに委ねる。
 *
 * backend（useNospaceExecution）はここで 1 つだけ持ち、タブのコンテナに props で渡す。
 * タブのコンテナは表示中のものだけがマウントされるため、タブごとに持つと切替のたびに backend が
 * 作り直されて実行中のプロセスが破棄される。同じ理由で、タブを切り替えても保持する状態
 * （Compile/Run の自動実行の待機・コンパイル出力の折りたたみ）もここに置く。
 */
export const ExecutionContainer: React.FC<ExecutionContainerProps> = ({
  backendFactory,
  components,
}) => {
  const {
    TestEditorContainer: TestEditorContainerImpl = TestEditorContainer,
    SampleList: SampleListImpl = SampleList,
    CompileTabContainer: CompileTabContainerImpl = CompileTabContainer,
    RunTabContainer: RunTabContainerImpl = RunTabContainer,
  } = components ?? {};

  const flavor = useAtomValue(flavorAtom);
  const [operationMode, setOperationMode] = useAtom(operationModeAtom);
  const setSourceCode = useSetAtom(sourceCodeAtom);
  const [compileOutputCollapsed, setCompileOutputCollapsed] = useState(true);

  const execution = useNospaceExecution(backendFactory);
  const {
    compileOutput,
    compileStatus,
    handleCompile,
    handleRunCompileOutput,
  } = execution;

  const isWasm = flavor === 'wasm';

  const { compileAndRun } = useCompileAndRun({
    flavor,
    compileStatus,
    compileOutput,
    compileCompletionCount: execution.compileCompletionCount,
    handleCompile,
    handleRunCompileOutput,
  });

  // コンパイル成功後はパネルを折りたたむ、エラー時は展開する。
  // Run タブの Compile/Run によるコンパイルにも反応させるため、シェルで持つ
  useEffect(() => {
    if (compileStatus === 'success') {
      setCompileOutputCollapsed(true);
    } else if (compileStatus === 'error') {
      setCompileOutputCollapsed(false);
    }
  }, [compileStatus]);

  // WASM flavor は test-editor 非対応のため compile に強制リダイレクト
  useEffect(() => {
    if (isWasm && operationMode === 'test-editor') {
      setOperationMode('compile');
    }
  }, [isWasm, operationMode]);

  /** サンプルをロードしてコンパイルタブへ切り替える */
  const handleLoadSample = (code: string) => {
    setSourceCode(code);
    setOperationMode('compile');
  };

  const statusBar = (
    <BackendStatusBar
      state={execution.backendState}
      flavor={flavor}
      onRetry={execution.retryBackend}
    />
  );

  return (
    <div className="execution-container">
      <OperationModeTabs
        mode={operationMode}
        showTestEditor={flavor === 'websocket'}
        onChange={setOperationMode}
      />

      {operationMode === 'sample' ? (
        <SampleListImpl samples={editorSamples} onLoad={handleLoadSample} />
      ) : operationMode === 'test-editor' ? (
        <TestEditorContainerImpl />
      ) : operationMode === 'compile' ? (
        <CompileTabContainerImpl
          execution={execution}
          statusBar={statusBar}
          compileOutputCollapsed={compileOutputCollapsed}
          onToggleCompileOutput={() =>
            setCompileOutputCollapsed((prev) => !prev)
          }
        />
      ) : operationMode === 'run' ? (
        <RunTabContainerImpl
          execution={execution}
          statusBar={statusBar}
          compileAndRun={compileAndRun}
        />
      ) : null}
    </div>
  );
};
