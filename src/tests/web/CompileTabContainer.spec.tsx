// CompileTabContainer: Compile タブの構成と props の受け渡しを検証する

import React from 'react';
import { render, fireEvent } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import '@testing-library/jest-dom';
import { CompileTabContainer } from '../../web/containers/CompileTabContainer';
import type { CompileOptionsProps } from '../../web/components/execution/CompileOptions';
import type { UseNospaceExecutionResult } from '../../web/hooks/useNospaceExecution';
import { DEFAULT_COMPILE_OPTION_CHOICES } from '../../web/services/backendCapabilities';
import { createExecutionStub } from './helpers/executionStub';

/** 受け取った choices を記録する CompileOptions のフェイク */
let lastChoices: CompileOptionsProps['choices'] | null = null;
const fakeComponents = {
  CompileOptions: ({ choices }: CompileOptionsProps) => {
    lastChoices = choices;
    return <div data-testid="mock-compile-options" />;
  },
};

function renderCompileTab(overrides: Partial<UseNospaceExecutionResult> = {}) {
  const execution = createExecutionStub(overrides);
  const toggles: number[] = [];
  const utils = render(
    <Provider store={createStore()}>
      <CompileTabContainer
        execution={execution}
        statusBar={null}
        compileOutputCollapsed={false}
        onToggleCompileOutput={() => toggles.push(1)}
        components={fakeComponents}
      />
    </Provider>
  );
  return { ...utils, execution, toggles };
}

describe('CompileTabContainer', () => {
  beforeEach(() => {
    lastChoices = null;
  });

  describe('CompileOutputPanel の Run ボタン', () => {
    it('CompileOutputPanel には Run ボタンが表示されない（ws ターゲットでも）', () => {
      // ws ターゲットのコンパイル結果がある場合でも CompileOutputPanel に Run ボタンは不要
      const { container } = renderCompileTab({
        compileOutput: { output: '   \n', target: 'ws' },
      });

      expect(container.querySelector('.btn-run-compiled')).toBeNull();
    });
  });

  it('backend の選択肢を CompileOptions に渡す', () => {
    renderCompileTab({
      compileOptionChoices: DEFAULT_COMPILE_OPTION_CHOICES.websocket,
    });

    expect(lastChoices).toBe(DEFAULT_COMPILE_OPTION_CHOICES.websocket);
  });

  it('Compile ボタンで handleCompile を呼ぶ', () => {
    const { container, execution } = renderCompileTab();

    fireEvent.click(container.querySelector('.btn-compile')!);

    expect(execution.calls).toContainEqual(['handleCompile']);
  });
});
