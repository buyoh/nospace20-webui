import React from 'react';
import { render, screen } from '@testing-library/react';
import { ExecutionControls } from '../../web/components/execution/ExecutionControls';
import '@testing-library/jest-dom';

/** 全ボタンを表示して描画する */
function renderAll(props: {
  isRunning: boolean;
  runDisabled?: boolean;
  disabled?: boolean;
}) {
  render(
    <ExecutionControls
      {...props}
      onKill={jest.fn()}
      onCompile={jest.fn()}
      onCompileAndRun={jest.fn()}
      onRun={jest.fn()}
    />
  );
}

describe('ExecutionControls のボタンの有効・無効', () => {
  it('実行中は Compile / Compile/Run / Run が無効で、Stop が有効', () => {
    renderAll({ isRunning: true });

    expect(screen.getByText('Compile')).toBeDisabled();
    expect(screen.getByText('Compile/Run')).toBeDisabled();
    expect(screen.getByText('Run')).toBeDisabled();
    expect(screen.getByText('Stop')).toBeEnabled();
  });

  it('runDisabled は Run だけを無効にする', () => {
    renderAll({ isRunning: false, runDisabled: true });

    expect(screen.getByText('Compile')).toBeEnabled();
    expect(screen.getByText('Compile/Run')).toBeEnabled();
    expect(screen.getByText('Run')).toBeDisabled();
    expect(screen.getByText('Stop')).toBeDisabled();
  });

  it('disabled のとき Compile / Compile/Run / Run が無効になり、Stop は isRunning のみで判断する', () => {
    renderAll({ isRunning: false, disabled: true });

    expect(screen.getByText('Compile')).toBeDisabled();
    expect(screen.getByText('Compile/Run')).toBeDisabled();
    expect(screen.getByText('Run')).toBeDisabled();
    expect(screen.getByText('Stop')).toBeDisabled();
  });

  it('disabled でも実行中なら Stop は押せる', () => {
    renderAll({ isRunning: true, disabled: true });

    expect(screen.getByText('Stop')).toBeEnabled();
  });
});
