import React from 'react';
import { render, screen } from '@testing-library/react';
import { CompileOutputPanel } from '../../web/components/execution/CompileOutputPanel';
import type { CompileTarget } from '../../interfaces/NospaceTypes';
import '@testing-library/jest-dom';

describe('CompileOutputPanel の表示モード', () => {
  const defaultProps = {
    compileOutput: null,
    collapsed: false,
    onToggleCollapse: jest.fn(),
    displayMode: 'visible' as const,
    onDisplayModeChange: jest.fn(),
  };

  it.each([
    ['ws', true],
    ['ex-ws', true],
    ['mnemonic', false],
  ] as const)(
    '%s ターゲットで表示モードトグルを表示するか: %s',
    (target: CompileTarget, shown) => {
      render(
        <CompileOutputPanel
          {...defaultProps}
          compileOutput={{ output: ' \t\n', target }}
        />
      );
      expect(screen.queryByText('SP TB LF') !== null).toBe(shown);
    }
  );

  it('visible モードでは SP/TB/LF で表示される', () => {
    render(
      <CompileOutputPanel
        {...defaultProps}
        displayMode="visible"
        compileOutput={{ output: ' \t\n', target: 'ws' }}
      />
    );
    const textarea = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(textarea.value).toContain('SP');
    expect(textarea.value).toContain('TB');
    expect(textarea.value).toContain('LF');
  });

  it('raw モードでは生テキストが表示される', () => {
    render(
      <CompileOutputPanel
        {...defaultProps}
        displayMode="raw"
        compileOutput={{ output: ' \t\n', target: 'ws' }}
      />
    );
    const textarea = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(textarea.value).toBe(' \t\n');
  });
});
