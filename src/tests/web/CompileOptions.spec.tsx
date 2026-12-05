import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { CompileOptions } from '../../web/components/execution/CompileOptions';
import { Provider, createStore } from 'jotai';
import { compileOptionsAtom } from '../../web/stores/optionsAtom';
import type { CompileOptionChoices } from '../../web/services/backendCapabilities';
import '@testing-library/jest-dom';

/** テスト用の選択肢。指定した項目だけ差し替える */
function choicesWith(
  overrides: Partial<CompileOptionChoices> = {}
): CompileOptionChoices {
  return {
    languages: ['standard'],
    targets: ['ws', 'mnemonic'],
    stdExtensions: ['debug', 'alloc'],
    optPasses: ['all'],
    ...overrides,
  };
}

describe('CompileOptions', () => {
  it('Language セレクターが表示される', () => {
    render(
      <Provider>
        <CompileOptions choices={choicesWith()} />
      </Provider>
    );

    const languageSelect = screen.getByLabelText(
      /Language:/i
    ) as HTMLSelectElement;
    expect(languageSelect).toBeInTheDocument();
  });

  it('Target セレクターが表示される', () => {
    render(
      <Provider>
        <CompileOptions choices={choicesWith()} />
      </Provider>
    );

    const targetSelect = screen.getByLabelText(/Target:/i) as HTMLSelectElement;
    expect(targetSelect).toBeInTheDocument();
    expect(targetSelect.value).toBe('ws');
  });

  it('Language セレクターに指定した全てのオプションが含まれる', () => {
    render(
      <Provider>
        <CompileOptions
          choices={choicesWith({ languages: ['standard', 'min'] })}
        />
      </Provider>
    );

    const languageSelect = screen.getByLabelText(
      /Language:/i
    ) as HTMLSelectElement;
    const options = Array.from(languageSelect.options).map((o) => o.value);
    expect(options).toEqual(['standard', 'min']);
  });

  it('Target セレクターに指定した全てのオプションが含まれる', () => {
    render(
      <Provider>
        <CompileOptions
          choices={choicesWith({ targets: ['ws', 'mnemonic', 'ex-ws'] })}
        />
      </Provider>
    );

    const targetSelect = screen.getByLabelText(/Target:/i) as HTMLSelectElement;
    const options = Array.from(targetSelect.options).map((o) => o.value);
    expect(options).toEqual(['ws', 'mnemonic', 'ex-ws']);
  });

  it('Language を変更できる', () => {
    render(
      <Provider>
        <CompileOptions choices={choicesWith()} />
      </Provider>
    );

    const languageSelect = screen.getByLabelText(
      /Language:/i
    ) as HTMLSelectElement;
    fireEvent.change(languageSelect, { target: { value: 'standard' } });
    expect(languageSelect.value).toBe('standard');
  });

  it('Target を変更できる', () => {
    render(
      <Provider>
        <CompileOptions choices={choicesWith()} />
      </Provider>
    );

    const targetSelect = screen.getByLabelText(/Target:/i) as HTMLSelectElement;
    fireEvent.change(targetSelect, { target: { value: 'mnemonic' } });
    expect(targetSelect.value).toBe('mnemonic');
  });

  describe('Std Extensions', () => {
    it('stdExtensions チェックボックスが表示される', () => {
      render(
        <Provider>
          <CompileOptions
            choices={choicesWith({ stdExtensions: ['debug', 'alloc'] })}
          />
        </Provider>
      );

      expect(screen.getByLabelText('Debug')).toBeInTheDocument();
      expect(screen.getByLabelText('Alloc')).toBeInTheDocument();
    });

    it('チェックボックスを ON にすると atom の stdExtensions に値が追加される', () => {
      const store = createStore();
      render(
        <Provider store={store}>
          <CompileOptions
            choices={choicesWith({ stdExtensions: ['debug', 'alloc'] })}
          />
        </Provider>
      );

      const debugCheckbox = screen.getByLabelText('Debug') as HTMLInputElement;
      expect(debugCheckbox.checked).toBe(false);

      fireEvent.click(debugCheckbox);
      expect(debugCheckbox.checked).toBe(true);

      const options = store.get(compileOptionsAtom);
      expect(options.stdExtensions).toContain('debug');
    });

    it('チェックボックスを OFF にすると atom の stdExtensions から値が削除される', () => {
      const store = createStore();
      store.set(compileOptionsAtom, {
        language: 'standard',
        target: 'ws',
        stdExtensions: ['debug'],
        optPasses: [],
      });

      render(
        <Provider store={store}>
          <CompileOptions
            choices={choicesWith({ stdExtensions: ['debug', 'alloc'] })}
          />
        </Provider>
      );

      const debugCheckbox = screen.getByLabelText('Debug') as HTMLInputElement;
      expect(debugCheckbox.checked).toBe(true);

      fireEvent.click(debugCheckbox);
      expect(debugCheckbox.checked).toBe(false);

      const options = store.get(compileOptionsAtom);
      expect(options.stdExtensions).not.toContain('debug');
    });

    it('choices の stdExtensions が表示される', () => {
      render(
        <Provider>
          <CompileOptions
            choices={choicesWith({ stdExtensions: ['custom-ext'] })}
          />
        </Provider>
      );

      expect(screen.getByLabelText('custom-ext')).toBeInTheDocument();
    });

    it('choices の stdExtensions が空配列の場合はセクションが表示されない', () => {
      render(
        <Provider>
          <CompileOptions choices={choicesWith({ stdExtensions: [] })} />
        </Provider>
      );

      expect(screen.queryByText('Std Extensions:')).not.toBeInTheDocument();
    });
  });

  describe('Opt Passes', () => {
    it('optPasses のチェックボックスが表示される', () => {
      render(
        <Provider>
          <CompileOptions
            choices={choicesWith({ optPasses: ['all', 'condition-opt'] })}
          />
        </Provider>
      );

      // 'all' は直接表示される
      expect(screen.getByLabelText('All')).toBeInTheDocument();

      // 'all' 以外は More セクション内に入るため、展開してから確認
      fireEvent.click(screen.getByRole('button', { name: /More/i }));
      expect(screen.getByLabelText('Condition Opt')).toBeInTheDocument();
    });

    it('チェックボックスを ON にすると atom の optPasses に値が追加される', () => {
      const store = createStore();
      store.set(compileOptionsAtom, {
        language: 'standard',
        target: 'ws',
        stdExtensions: [],
        optPasses: [],
      });
      render(
        <Provider store={store}>
          <CompileOptions
            choices={choicesWith({ optPasses: ['all', 'condition-opt'] })}
          />
        </Provider>
      );

      const allCheckbox = screen.getByLabelText('All') as HTMLInputElement;
      expect(allCheckbox.checked).toBe(false);

      fireEvent.click(allCheckbox);
      expect(allCheckbox.checked).toBe(true);

      const options = store.get(compileOptionsAtom);
      expect(options.optPasses).toContain('all');
    });

    it('チェックボックスを OFF にすると atom の optPasses から値が削除される', () => {
      const store = createStore();
      store.set(compileOptionsAtom, {
        language: 'standard',
        target: 'ws',
        stdExtensions: [],
        optPasses: ['all'],
      });

      render(
        <Provider store={store}>
          <CompileOptions
            choices={choicesWith({ optPasses: ['all', 'condition-opt'] })}
          />
        </Provider>
      );

      const allCheckbox = screen.getByLabelText('All') as HTMLInputElement;
      expect(allCheckbox.checked).toBe(true);

      fireEvent.click(allCheckbox);
      expect(allCheckbox.checked).toBe(false);

      const options = store.get(compileOptionsAtom);
      expect(options.optPasses).not.toContain('all');
    });

    it('choices の optPasses が表示される', () => {
      render(
        <Provider>
          <CompileOptions
            choices={choicesWith({ optPasses: ['custom-pass'] })}
          />
        </Provider>
      );

      // 'all' 以外の項目は More セクション内に入るため、展開してから確認
      fireEvent.click(screen.getByRole('button', { name: /More/i }));
      expect(screen.getByLabelText('custom-pass')).toBeInTheDocument();
    });

    it('choices の optPasses が空配列の場合はセクションが表示されない', () => {
      render(
        <Provider>
          <CompileOptions choices={choicesWith({ optPasses: [] })} />
        </Provider>
      );

      expect(screen.queryByText('Optimization:')).not.toBeInTheDocument();
    });
  });

  describe('選択肢にない値（実効値の表示）', () => {
    it('選択肢にない language / target は選択肢の先頭を表示し、atom は書き換えない', () => {
      const store = createStore();
      store.set(compileOptionsAtom, {
        language: 'min',
        target: 'ex-ws',
        stdExtensions: [],
        optPasses: [],
      });
      render(
        <Provider store={store}>
          <CompileOptions choices={choicesWith()} />
        </Provider>
      );

      expect(
        (screen.getByLabelText(/Language:/i) as HTMLSelectElement).value
      ).toBe('standard');
      expect(
        (screen.getByLabelText(/Target:/i) as HTMLSelectElement).value
      ).toBe('ws');
      expect(store.get(compileOptionsAtom).language).toBe('min');
      expect(store.get(compileOptionsAtom).target).toBe('ex-ws');
    });

    it('選択肢にない optPasses を持つ状態で Language を変えても、optPasses は保存される（回帰）', () => {
      // 以前は表示用の実効値を基に保存し、選択肢にない値（websocket での optPasses）が消えていた
      const store = createStore();
      store.set(compileOptionsAtom, {
        language: 'standard',
        target: 'ws',
        stdExtensions: ['alloc'],
        optPasses: ['all'],
      });
      render(
        <Provider store={store}>
          <CompileOptions
            choices={choicesWith({
              languages: ['standard', 'min'],
              optPasses: [],
            })}
          />
        </Provider>
      );

      fireEvent.change(screen.getByLabelText(/Language:/i), {
        target: { value: 'min' },
      });

      expect(store.get(compileOptionsAtom)).toEqual({
        language: 'min',
        target: 'ws',
        stdExtensions: ['alloc'],
        optPasses: ['all'],
      });
    });
  });
});
