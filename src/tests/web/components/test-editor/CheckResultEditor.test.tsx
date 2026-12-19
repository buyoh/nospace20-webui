import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { CheckResultEditor } from '../../../../web/components/test-editor/CheckResultEditor';

describe('CheckResultEditor', () => {
  describe('初期化', () => {
    it('success_trace の JSON を渡すとフォームモードで表示される', () => {
      const mockOnChange = jest.fn();
      const json = '{"trace_hit_counts":[1,2,3]}';
      render(<CheckResultEditor value={json} onChange={mockOnChange} />);

      const formRadio = screen.getByDisplayValue('form') as HTMLInputElement;
      expect(formRadio.checked).toBe(true);

      expect(screen.getByText('Trace Hit Counts')).toBeInTheDocument();
    });

    it('unknown JSON を渡すと JSON テキストモードで表示される', () => {
      const mockOnChange = jest.fn();
      const json = '{"unknown_field": 123}';
      render(<CheckResultEditor value={json} onChange={mockOnChange} />);

      const jsonRadio = screen.getByDisplayValue('json') as HTMLInputElement;
      expect(jsonRadio.checked).toBe(true);

      const textarea = screen.getByRole('textbox', { hidden: true });
      expect(textarea).toBeInTheDocument();
    });

    it('無効な JSON を渡すと JSON テキストモードで表示される', () => {
      const mockOnChange = jest.fn();
      render(
        <CheckResultEditor value="invalid json" onChange={mockOnChange} />
      );

      const jsonRadio = screen.getByDisplayValue('json') as HTMLInputElement;
      expect(jsonRadio.checked).toBe(true);
    });

    it('空文字列を渡すと JSON テキストモードで表示される', () => {
      const mockOnChange = jest.fn();
      render(<CheckResultEditor value="" onChange={mockOnChange} />);

      const jsonRadio = screen.getByDisplayValue('json') as HTMLInputElement;
      expect(jsonRadio.checked).toBe(true);
    });
  });

  describe('フォーム編集', () => {
    it('success_trace フォームで数値を変更すると onChange が呼ばれる', () => {
      const mockOnChange = jest.fn();
      const json = '{"trace_hit_counts":[1]}';
      render(<CheckResultEditor value={json} onChange={mockOnChange} />);

      const input = screen.getByRole('spinbutton') as HTMLInputElement;
      fireEvent.change(input, { target: { value: '5' } });

      expect(mockOnChange).toHaveBeenCalled();
      const calledWith = mockOnChange.mock.calls[0][0];
      expect(calledWith).toContain('5');
    });

    it('success_trace フォームで Add ボタンを押すと要素が追加される', () => {
      const mockOnChange = jest.fn();
      const json = '{"trace_hit_counts":[1]}';
      render(<CheckResultEditor value={json} onChange={mockOnChange} />);

      const addButton = screen.getByText('+ Add');
      fireEvent.click(addButton);

      expect(mockOnChange).toHaveBeenCalled();
      const calledWith = JSON.parse(mockOnChange.mock.calls[0][0]);
      expect(calledWith.trace_hit_counts).toHaveLength(2);
    });
  });

  describe('JSON テキスト編集', () => {
    it('JSON テキストモードで値を変更すると onChange が呼ばれる', () => {
      const mockOnChange = jest.fn();
      render(
        <CheckResultEditor value='{"unknown":1}' onChange={mockOnChange} />
      );

      const textarea = screen
        .getAllByRole('textbox')
        .find((el) => el.tagName === 'TEXTAREA') as HTMLTextAreaElement;

      fireEvent.change(textarea, {
        target: { value: '{"trace_hit_counts":[1]}' },
      });

      expect(mockOnChange).toHaveBeenCalledWith('{"trace_hit_counts":[1]}');
    });
  });

  describe('別のテストケース（key 変更による remount）への切り替え', () => {
    it('別のテストケースに切り替えると新しい内容に更新される', () => {
      const mockOnChange = jest.fn();
      const { rerender } = render(
        <CheckResultEditor
          key="case-a"
          value='{"trace_hit_counts":[1,2,3]}'
          onChange={mockOnChange}
        />
      );

      expect(screen.getByText('Trace Hit Counts')).toBeInTheDocument();
      const selector = screen.getByRole('combobox') as HTMLSelectElement;
      expect(selector.value).toBe('success_trace');

      rerender(
        <CheckResultEditor
          key="case-b"
          value='{"type":"compile_error","contains":["error msg"]}'
          onChange={mockOnChange}
        />
      );

      expect(screen.getByRole('combobox')).toHaveValue('compile_error');
      expect(screen.getByDisplayValue('error msg')).toBeInTheDocument();
    });

    it('BUG: key が同じなら value が変わってもモードを強制的に変更しない（JSON 編集中にフォームへ戻らない）', () => {
      const mockOnChange = jest.fn();
      const { rerender } = render(
        <CheckResultEditor
          value='{"unknown_field":1}'
          onChange={mockOnChange}
        />
      );
      expect(
        (screen.getByDisplayValue('json') as HTMLInputElement).checked
      ).toBe(true);

      // 編集中の JSON が既知の型になった結果、親から渡される value が変わる
      rerender(
        <CheckResultEditor
          value='{"trace_hit_counts":[1]}'
          onChange={mockOnChange}
        />
      );

      expect(
        (screen.getByDisplayValue('json') as HTMLInputElement).checked
      ).toBe(true);
    });
  });

  describe('JSON 入力の有効性と空の扱い', () => {
    it('不正な JSON を入力すると onValidityChange(false) が通知され、onChange は呼ばれない', () => {
      const mockOnChange = jest.fn();
      const onValidityChange = jest.fn();
      render(
        <CheckResultEditor
          value='{"unknown_field":1}'
          onChange={mockOnChange}
          onValidityChange={onValidityChange}
        />
      );
      expect(onValidityChange).toHaveBeenLastCalledWith(true);

      fireEvent.change(screen.getByRole('textbox', { hidden: true }), {
        target: { value: '{ broken' },
      });

      expect(onValidityChange).toHaveBeenLastCalledWith(false);
      expect(mockOnChange).not.toHaveBeenCalled();
    });

    it('空文字列を入力すると「check なし」として onChange("") が呼ばれ、エラーにならない', () => {
      const mockOnChange = jest.fn();
      const onValidityChange = jest.fn();
      render(
        <CheckResultEditor
          value='{"unknown_field":1}'
          onChange={mockOnChange}
          onValidityChange={onValidityChange}
        />
      );

      fireEvent.change(screen.getByRole('textbox', { hidden: true }), {
        target: { value: '' },
      });

      expect(mockOnChange).toHaveBeenCalledWith('');
      expect(onValidityChange).toHaveBeenLastCalledWith(true);
      expect(screen.queryByText('Invalid JSON syntax')).not.toBeInTheDocument();
    });

    it('空の初期値ではエラーを表示せず、有効として通知する', () => {
      const onValidityChange = jest.fn();
      render(
        <CheckResultEditor
          value=""
          onChange={jest.fn()}
          onValidityChange={onValidityChange}
        />
      );

      expect(onValidityChange).toHaveBeenLastCalledWith(true);
      expect(screen.queryByText('Invalid JSON syntax')).not.toBeInTheDocument();
    });

    it('不正な JSON が初期値の場合、最初からエラーが表示され無効として通知される', () => {
      const onValidityChange = jest.fn();
      render(
        <CheckResultEditor
          value="invalid json"
          onChange={jest.fn()}
          onValidityChange={onValidityChange}
        />
      );

      expect(onValidityChange).toHaveBeenLastCalledWith(false);
      expect(screen.getByText('Invalid JSON syntax')).toBeInTheDocument();
    });
  });
});
