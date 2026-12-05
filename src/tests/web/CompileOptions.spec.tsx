import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { CompileOptions } from '../../web/components/execution/CompileOptions';
import type { CompileOptions as CompileOptionsValue } from '../../interfaces/NospaceTypes';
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

/** テスト用の設定値。指定した項目だけ差し替える */
function optionsWith(
  overrides: Partial<CompileOptionsValue> = {}
): CompileOptionsValue {
  return {
    language: 'standard',
    target: 'ws',
    stdExtensions: [],
    optPasses: [],
    ...overrides,
  };
}

/** CompileOptions を描画し、onChange に渡された値を記録する */
function renderCompileOptions(
  options: CompileOptionsValue,
  choices: CompileOptionChoices = choicesWith()
) {
  const changes: CompileOptionsValue[] = [];
  render(
    <CompileOptions
      options={options}
      onChange={(next) => changes.push(next)}
      choices={choices}
    />
  );
  return { changes };
}

describe('CompileOptions', () => {
  it('Language / Target セレクターに現在の値が表示される', () => {
    renderCompileOptions(optionsWith({ target: 'mnemonic' }));

    expect(
      (screen.getByLabelText(/Language:/i) as HTMLSelectElement).value
    ).toBe('standard');
    expect((screen.getByLabelText(/Target:/i) as HTMLSelectElement).value).toBe(
      'mnemonic'
    );
  });

  it('Language セレクターに choices の全ての値が含まれる', () => {
    renderCompileOptions(
      optionsWith(),
      choicesWith({ languages: ['standard', 'min'] })
    );

    const select = screen.getByLabelText(/Language:/i) as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.value)).toEqual([
      'standard',
      'min',
    ]);
  });

  it('Target セレクターに choices の全ての値が含まれる', () => {
    renderCompileOptions(
      optionsWith(),
      choicesWith({ targets: ['ws', 'mnemonic', 'ex-ws'] })
    );

    const select = screen.getByLabelText(/Target:/i) as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.value)).toEqual([
      'ws',
      'mnemonic',
      'ex-ws',
    ]);
  });

  it('Language を変更すると onChange に新しい値が渡される', () => {
    const { changes } = renderCompileOptions(
      optionsWith(),
      choicesWith({ languages: ['standard', 'min'] })
    );

    fireEvent.change(screen.getByLabelText(/Language:/i), {
      target: { value: 'min' },
    });

    expect(changes).toEqual([optionsWith({ language: 'min' })]);
  });

  it('Target を変更すると onChange に新しい値が渡される', () => {
    const { changes } = renderCompileOptions(optionsWith());

    fireEvent.change(screen.getByLabelText(/Target:/i), {
      target: { value: 'mnemonic' },
    });

    expect(changes).toEqual([optionsWith({ target: 'mnemonic' })]);
  });

  describe('Std Extensions', () => {
    it('choices の stdExtensions がチェックボックスとして表示される', () => {
      renderCompileOptions(
        optionsWith(),
        choicesWith({ stdExtensions: ['debug', 'alloc', 'custom-ext'] })
      );

      expect(screen.getByLabelText('Debug')).toBeInTheDocument();
      expect(screen.getByLabelText('Alloc')).toBeInTheDocument();
      expect(screen.getByLabelText('custom-ext')).toBeInTheDocument();
    });

    it('チェックボックスを ON にすると stdExtensions に値を追加して通知する', () => {
      const { changes } = renderCompileOptions(optionsWith());

      const checkbox = screen.getByLabelText('Debug') as HTMLInputElement;
      expect(checkbox.checked).toBe(false);
      fireEvent.click(checkbox);

      expect(changes).toEqual([optionsWith({ stdExtensions: ['debug'] })]);
    });

    it('チェックボックスを OFF にすると stdExtensions から値を削除して通知する', () => {
      const { changes } = renderCompileOptions(
        optionsWith({ stdExtensions: ['debug'] })
      );

      const checkbox = screen.getByLabelText('Debug') as HTMLInputElement;
      expect(checkbox.checked).toBe(true);
      fireEvent.click(checkbox);

      expect(changes).toEqual([optionsWith({ stdExtensions: [] })]);
    });

    it('choices の stdExtensions が空配列の場合はセクションが表示されない', () => {
      renderCompileOptions(optionsWith(), choicesWith({ stdExtensions: [] }));

      expect(screen.queryByText('Std Extensions:')).not.toBeInTheDocument();
    });
  });

  describe('Opt Passes', () => {
    it('optPasses のチェックボックスが表示される', () => {
      renderCompileOptions(
        optionsWith(),
        choicesWith({ optPasses: ['all', 'condition-opt'] })
      );

      // 'all' は直接表示される
      expect(screen.getByLabelText('All')).toBeInTheDocument();

      // 'all' 以外は More セクション内に入るため、展開してから確認
      fireEvent.click(screen.getByRole('button', { name: /More/i }));
      expect(screen.getByLabelText('Condition Opt')).toBeInTheDocument();
    });

    it('チェックボックスを ON にすると optPasses に値を追加して通知する', () => {
      const { changes } = renderCompileOptions(optionsWith());

      fireEvent.click(screen.getByLabelText('All'));

      expect(changes).toEqual([optionsWith({ optPasses: ['all'] })]);
    });

    it('チェックボックスを OFF にすると optPasses から値を削除して通知する', () => {
      const { changes } = renderCompileOptions(
        optionsWith({ optPasses: ['all'] })
      );

      const checkbox = screen.getByLabelText('All') as HTMLInputElement;
      expect(checkbox.checked).toBe(true);
      fireEvent.click(checkbox);

      expect(changes).toEqual([optionsWith({ optPasses: [] })]);
    });

    it('choices の optPasses が空配列の場合はセクションが表示されない', () => {
      renderCompileOptions(optionsWith(), choicesWith({ optPasses: [] }));

      expect(screen.queryByText('Optimization:')).not.toBeInTheDocument();
    });
  });

  describe('選択肢にない値（実効値の表示）', () => {
    it('選択肢にない language / target は選択肢の先頭を表示し、通知はしない', () => {
      const { changes } = renderCompileOptions(
        optionsWith({ language: 'min', target: 'ex-ws' })
      );

      expect(
        (screen.getByLabelText(/Language:/i) as HTMLSelectElement).value
      ).toBe('standard');
      expect(
        (screen.getByLabelText(/Target:/i) as HTMLSelectElement).value
      ).toBe('ws');
      expect(changes).toEqual([]);
    });

    it('選択肢にない optPasses を持つ状態で Language を変えても、optPasses は保存される（回帰）', () => {
      // 以前は表示用の実効値を基に保存し、選択肢にない値（websocket での optPasses）が消えていた
      const raw = optionsWith({ stdExtensions: ['alloc'], optPasses: ['all'] });
      const { changes } = renderCompileOptions(
        raw,
        choicesWith({ languages: ['standard', 'min'], optPasses: [] })
      );

      fireEvent.change(screen.getByLabelText(/Language:/i), {
        target: { value: 'min' },
      });

      expect(changes).toEqual([{ ...raw, language: 'min' }]);
    });
  });
});
