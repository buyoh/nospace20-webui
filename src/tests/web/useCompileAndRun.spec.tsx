import { renderHook, act } from '@testing-library/react';
import {
  useCompileAndRun,
  type UseCompileAndRunParams,
} from '../../web/hooks/useCompileAndRun';

describe('useCompileAndRun', () => {
  /** handleRunCompileOutput の呼び出しを記録するパラメータ */
  function createParams(compileStarts: boolean) {
    const runCalls: Array<[string, string | undefined]> = [];
    const params: UseCompileAndRunParams = {
      flavor: 'wasm',
      compileStatus: null,
      compileOutput: null,
      compileCompletionCount: 0,
      handleCompile: () => compileStarts,
      handleRunCompileOutput: (code, stdin) => runCalls.push([code, stdin]),
    };
    return { params, runCalls };
  }

  it('BUG: コンパイルが開始されなかった場合は待機せず、後のコンパイル成功で自動実行しない', () => {
    // 以前は handleCompile() の前に待機を設定しており、開始されなかった場合に待機が残っていた
    const { params, runCalls } = createParams(false);
    const { result, rerender } = renderHook(
      (p: UseCompileAndRunParams) => useCompileAndRun(p),
      { initialProps: params }
    );

    act(() => result.current.compileAndRun('input'));
    rerender({
      ...params,
      compileStatus: 'success',
      compileOutput: { output: 'code', target: 'ws' },
      compileCompletionCount: 1,
    });

    expect(runCalls).toEqual([]);
  });

  it('コンパイルが ws で成功したら、保存した入力で実行する', () => {
    const { params, runCalls } = createParams(true);
    const { result, rerender } = renderHook(
      (p: UseCompileAndRunParams) => useCompileAndRun(p),
      { initialProps: params }
    );

    act(() => result.current.compileAndRun('input'));
    rerender({
      ...params,
      compileStatus: 'success',
      compileOutput: { output: 'code', target: 'ws' },
      compileCompletionCount: 1,
    });

    expect(runCalls).toEqual([['code', 'input']]);
  });

  it('flavor が変わると待機を破棄する', () => {
    const { params, runCalls } = createParams(true);
    const { result, rerender } = renderHook(
      (p: UseCompileAndRunParams) => useCompileAndRun(p),
      { initialProps: params }
    );

    act(() => result.current.compileAndRun('input'));
    rerender({ ...params, flavor: 'websocket' });
    rerender({
      ...params,
      flavor: 'websocket',
      compileStatus: 'success',
      compileOutput: { output: 'code', target: 'ws' },
      compileCompletionCount: 1,
    });

    expect(runCalls).toEqual([]);
  });

  it('BUG: 結果の状態が変わらなくても、終了回数が変われば待機を破棄する', () => {
    // 前回と同じ error のまま終わると、以前は終了を検出できず待機が残っていた
    const { params, runCalls } = createParams(true);
    const failed: UseCompileAndRunParams = {
      ...params,
      compileStatus: 'error',
      compileCompletionCount: 1,
    };
    const { result, rerender } = renderHook(
      (p: UseCompileAndRunParams) => useCompileAndRun(p),
      { initialProps: failed }
    );

    act(() => result.current.compileAndRun('input'));
    rerender({ ...failed, compileCompletionCount: 2 });
    rerender({
      ...failed,
      compileStatus: 'success',
      compileOutput: { output: 'code', target: 'ws' },
      compileCompletionCount: 3,
    });

    expect(runCalls).toEqual([]);
  });

  it('終了回数が変わるまでは、状態が success でも実行しない', () => {
    const { params, runCalls } = createParams(true);
    const succeeded: UseCompileAndRunParams = {
      ...params,
      compileStatus: 'success',
      compileOutput: { output: 'old', target: 'ws' },
      compileCompletionCount: 1,
    };
    const { result, rerender } = renderHook(
      (p: UseCompileAndRunParams) => useCompileAndRun(p),
      { initialProps: succeeded }
    );

    act(() => result.current.compileAndRun('input'));
    rerender({ ...succeeded, compileOutput: { output: 'old', target: 'ws' } });
    expect(runCalls).toEqual([]);

    rerender({
      ...succeeded,
      compileOutput: { output: 'new', target: 'ws' },
      compileCompletionCount: 2,
    });
    expect(runCalls).toEqual([['new', 'input']]);
  });
});
