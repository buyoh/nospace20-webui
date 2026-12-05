import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { Header } from '../../web/components/layout/Header';
import type { Flavor } from '../../web/stores/flavorAtom';
import '@testing-library/jest-dom';

/** Header を描画し、onFlavorChange に渡された値を記録する */
function renderHeader(options?: {
  flavor?: Flavor;
  availableFlavors?: readonly Flavor[];
}) {
  const changes: Flavor[] = [];
  const result = render(
    <Header
      flavor={options?.flavor ?? 'wasm'}
      availableFlavors={options?.availableFlavors ?? ['wasm']}
      onFlavorChange={(flavor) => changes.push(flavor)}
    />
  );
  return { ...result, changes };
}

describe('Header', () => {
  it('バージョン情報が表示される', () => {
    renderHeader();
    const nospaceVersion = screen.getByTestId('nospace-version');
    const webuiVersion = screen.getByTestId('webui-version');
    expect(nospaceVersion).toBeInTheDocument();
    // version が含まれているかどうか
    expect(nospaceVersion.textContent).toMatch(/v\d+\.\d+\.\d+/);
    expect(webuiVersion).toBeInTheDocument();
    expect(webuiVersion.textContent).toMatch(/v?\d+\.\d+\.\d+/);
  });

  it('wasmのみの場合、バッジでフレーバーが表示される', () => {
    renderHeader();
    const badge = screen.getByTestId('flavor-badge');
    expect(badge).toBeInTheDocument();
    expect(badge.textContent).toBe('WASM');
  });

  it('wasmのみの場合、セレクタは表示されない', () => {
    renderHeader();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('server有効時、セレクタが表示される', () => {
    renderHeader({ availableFlavors: ['wasm', 'websocket'] });
    const select = screen.getByLabelText('Execution flavor');
    expect(select).toBeInTheDocument();
  });

  it('server有効時、フレーバーを切り替えると onFlavorChange に通知される', () => {
    const { changes } = renderHeader({
      flavor: 'wasm',
      availableFlavors: ['wasm', 'websocket'],
    });
    const select = screen.getByLabelText(
      'Execution flavor'
    ) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'websocket' } });
    expect(changes).toEqual(['websocket']);
  });
});
