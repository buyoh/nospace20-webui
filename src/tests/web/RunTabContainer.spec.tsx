// RunTabContainer: Run タブの操作ボタンの制御とバッチ入力の受け渡しを検証する

import React from 'react';
import { render, fireEvent } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import '@testing-library/jest-dom';
import { RunTabContainer } from '../../web/containers/RunTabContainer';
import { batchInputAtom } from '../../web/stores/executionAtom';
import type { ExecutionOptionsProps } from '../../web/components/execution/ExecutionOptions';
import type { UseNospaceExecutionResult } from '../../web/hooks/useNospaceExecution';
import { BACKEND_CAPABILITIES } from '../../web/services/backendCapabilities';
import { createExecutionStub } from './helpers/executionStub';

/** 受け取った visibility を記録する ExecutionOptions のフェイク */
let lastVisibility: ExecutionOptionsProps['visibility'] | null = null;
const fakeComponents = {
  ExecutionOptions: ({ visibility }: ExecutionOptionsProps) => {
    lastVisibility = visibility;
    return <div data-testid="mock-execution-options" />;
  },
  OutputPanel: () => <div data-testid="mock-output-panel" />,
  InputPanel: () => <div data-testid="mock-input-panel" />,
};

function renderRunTab(
  overrides: Partial<UseNospaceExecutionResult> = {},
  store = createStore()
) {
  const execution = createExecutionStub(overrides);
  const compileAndRunCalls: string[] = [];
  const utils = render(
    <Provider store={store}>
      <RunTabContainer
        execution={execution}
        statusBar={null}
        compileAndRun={(input) => compileAndRunCalls.push(input)}
        components={fakeComponents}
      />
    </Provider>
  );
  return { ...utils, execution, compileAndRunCalls };
}

describe('RunTabContainer', () => {
  beforeEach(() => {
    lastVisibility = null;
  });

  describe('Run ボタンの disabled 制御', () => {
    it('compileOutput が null の場合、Run ボタンが disabled', () => {
      const { container } = renderRunTab({ compileOutput: null });

      const runButton = container.querySelector('.btn-run');
      expect(runButton).toBeTruthy();
      expect(runButton).toBeDisabled();
    });

    it('compileOutput.target が "mnemonic" の場合、Run ボタンが disabled', () => {
      const { container } = renderRunTab({
        compileOutput: { output: 'mnemonic output', target: 'mnemonic' },
      });

      expect(container.querySelector('.btn-run')).toBeDisabled();
    });

    it('compileOutput.target が "ws" の場合、Run ボタンが有効で、バッチ入力とともに実行する', () => {
      const store = createStore();
      store.set(batchInputAtom, 'stdin data');
      const { container, execution } = renderRunTab(
        { compileOutput: { output: '   \n   \n', target: 'ws' } },
        store
      );

      const runButton = container.querySelector('.btn-run')!;
      expect(runButton).not.toBeDisabled();
      fireEvent.click(runButton);

      expect(execution.calls).toContainEqual([
        'handleRunCompileOutput',
        '   \n   \n',
        'stdin data',
      ]);
    });
  });

  describe('Compile/Run ボタン', () => {
    it('Run タブに Compile/Run ボタンが表示される', () => {
      const { container } = renderRunTab();

      const button = container.querySelector('.btn-compile-and-run');
      expect(button).toBeTruthy();
      expect(button?.textContent).toBe('Compile/Run');
    });

    it('実行中でない場合、Compile/Run ボタンが有効', () => {
      const { container } = renderRunTab();

      expect(
        container.querySelector('.btn-compile-and-run')
      ).not.toBeDisabled();
    });

    it('クリックするとバッチ入力を渡して compileAndRun を呼ぶ', () => {
      const store = createStore();
      store.set(batchInputAtom, 'abc');
      const { container, compileAndRunCalls } = renderRunTab({}, store);

      fireEvent.click(container.querySelector('.btn-compile-and-run')!);

      expect(compileAndRunCalls).toEqual(['abc']);
    });
  });

  describe('ExecutionOptions の表示項目', () => {
    it.each([
      ['wasm', true],
      ['websocket', false],
    ] as const)(
      '%s では stepLimits=%s、入力モードは常に非表示',
      (flavor, stepLimits) => {
        renderRunTab({ capabilities: BACKEND_CAPABILITIES[flavor] });

        expect(lastVisibility).toEqual({ inputMode: false, stepLimits });
      }
    );
  });
});
