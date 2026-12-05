// RunTabContainer: Run タブの操作ボタンの制御とバッチ入力の受け渡しを検証する

import React from 'react';
import { render, fireEvent } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import '@testing-library/jest-dom';
import { RunTabContainer } from '../../web/containers/RunTabContainer';
import {
  batchInputAtom,
  outputEntriesAtom,
} from '../../web/stores/executionAtom';
import { executionOptionsAtom } from '../../web/stores/optionsAtom';
import type { OutputPanelProps } from '../../web/components/execution/OutputPanel';
import type { InputPanelProps } from '../../web/components/execution/InputPanel';
import type { ExecutionOptionsProps } from '../../web/components/execution/ExecutionOptions';
import type { UseNospaceExecutionResult } from '../../web/hooks/useNospaceExecution';
import { BACKEND_CAPABILITIES } from '../../web/services/backendCapabilities';
import { createExecutionStub } from './helpers/executionStub';

/** 子が受け取った props を記録するフェイク */
let lastVisibility: ExecutionOptionsProps['visibility'] | null = null;
let lastOutputEntries: OutputPanelProps['entries'] | null = null;
let lastInputMode: InputPanelProps['inputMode'] | null = null;
const fakeComponents = {
  ExecutionOptions: ({ visibility }: ExecutionOptionsProps) => {
    lastVisibility = visibility;
    return <div data-testid="mock-execution-options" />;
  },
  OutputPanel: ({ entries }: OutputPanelProps) => {
    lastOutputEntries = entries;
    return <div data-testid="mock-output-panel" />;
  },
  InputPanel: ({ inputMode }: InputPanelProps) => {
    lastInputMode = inputMode;
    return <div data-testid="mock-input-panel" />;
  },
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
    lastOutputEntries = null;
    lastInputMode = null;
  });

  it('出力の atom を OutputPanel に渡し、InputPanel は batch で表示する', () => {
    const store = createStore();
    const entries = [{ type: 'stdout' as const, data: 'x', timestamp: 0 }];
    store.set(outputEntriesAtom, entries);
    // 対話入力を選んでいても、コンパイル済みコードの実行は batch
    store.set(executionOptionsAtom, {
      ...store.get(executionOptionsAtom),
      inputMode: 'interactive',
    });
    renderRunTab({}, store);

    expect(lastOutputEntries).toEqual(entries);
    expect(lastInputMode).toBe('batch');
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
