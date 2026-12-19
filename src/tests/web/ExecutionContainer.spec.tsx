// ExecutionContainer（シェル）: タブの構成・リダイレクトと、タブをまたぐ Compile/Run の自動実行を検証する

import React from 'react';
import { render, fireEvent, act } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import '@testing-library/jest-dom';
import { flavorAtom } from '../../web/stores/flavorAtom';
import { operationModeAtom } from '../../web/stores/testEditorAtom';
import { compileOutputAtom } from '../../web/stores/compileOutputAtom';
import { compileOptionsAtom } from '../../web/stores/optionsAtom';
import type { ExecutionBackend } from '../../web/services/ExecutionBackend';
import type {
  OutputEntry,
  ExecutionStatus,
} from '../../interfaces/NospaceTypes';
import type { Flavor } from '../../web/stores/flavorAtom';

import { ExecutionContainer } from '../../web/containers/ExecutionContainer';

// タブの中身のフェイク
const fakeComponents = {
  TestEditorContainer: () => <div data-testid="mock-test-editor" />,
  CompileTabContainer: () => <div data-testid="mock-compile-tab" />,
  RunTabContainer: () => <div data-testid="mock-run-tab" />,
};

/** テスト用の最小限 Fake ExecutionBackend */
class FakeExecutionBackend implements ExecutionBackend {
  readonly flavor: Flavor = 'wasm';
  isReadyValue = false;

  async init(): Promise<void> {
    this.isReadyValue = true;
  }
  isReady(): boolean {
    return this.isReadyValue;
  }
  run(_code: string, _options: any, _stdinData?: string): void {}
  compile(_code: string, _options: any): void {}
  sendStdin(_data: string): void {}
  kill(): void {}
  dispose(): void {
    this.isReadyValue = false;
  }
  onOutput(_callback: (entry: OutputEntry) => void): void {}
  onStatusChange(
    _callback: (
      status: ExecutionStatus,
      sessionId: string,
      exitCode?: number | null
    ) => void
  ): void {}
  onCompileErrors(_callback: (errors: any[]) => void): void {}
}

/**
 * WASM と同じく、compile() の中で完了通知まで同期的に行う Fake backend。
 * run() の呼び出しを記録する（自動実行の検証用）
 */
class SyncCompilingBackend extends FakeExecutionBackend {
  runCalls: Array<[string, string | undefined]> = [];
  compileCount = 0;
  private outputCallback: ((entry: OutputEntry) => void) | null = null;
  private statusCallback:
    | ((status: ExecutionStatus, sessionId: string) => void)
    | null = null;

  protected emitOutput(entry: OutputEntry): void {
    this.outputCallback?.(entry);
  }
  protected emitStatus(status: ExecutionStatus, sessionId: string): void {
    this.statusCallback?.(status, sessionId);
  }

  onOutput(callback: (entry: OutputEntry) => void): void {
    this.outputCallback = callback;
  }
  onStatusChange(
    callback: (status: ExecutionStatus, sessionId: string) => void
  ): void {
    this.statusCallback = callback;
  }
  compile(_code: string, options: any): void {
    const id = `c${++this.compileCount}`;
    this.statusCallback?.('compiling', id);
    this.outputCallback?.({
      type: 'stdout',
      data: `${options.target}-output-${this.compileCount}`,
      timestamp: 0,
    });
    this.statusCallback?.('finished', id);
  }
  run(code: string, _options: any, stdinData?: string): void {
    this.runCalls.push([code, stdinData]);
    // 実行もすぐに終わったことにする（次の操作が実行中として拒否されないように）
    const id = `r${this.runCalls.length}`;
    this.statusCallback?.('running', id);
    this.statusCallback?.('finished', id);
  }
}

/** 設定した回数だけ、出力なしの error でコンパイルを同期的に終える Fake backend */
class FailingThenSyncCompilingBackend extends SyncCompilingBackend {
  constructor(private failuresLeft: number) {
    super();
  }
  compile(code: string, options: any): void {
    if (this.failuresLeft > 0) {
      this.failuresLeft--;
      this.compileCount++;
      this.emitStatus('compiling', 'f');
      this.emitStatus('error', 'f');
      return;
    }
    super.compile(code, options);
  }
}

/** compile() で compiling だけを通知し、完了はテストから finishCompile() で行う Fake backend */
class DeferredCompilingBackend extends SyncCompilingBackend {
  compile(_code: string, _options: any): void {
    this.compileCount++;
    this.emitStatus('compiling', 'c');
  }
  finishCompile(output: string): void {
    this.emitOutput({ type: 'stdout', data: output, timestamp: 0 });
    this.emitStatus('finished', 'c');
  }
}

const fakeBackendFactory = async (
  _flavor: Flavor
): Promise<ExecutionBackend> => {
  return new FakeExecutionBackend();
};

function renderWithStore(store: ReturnType<typeof createStore>) {
  return render(
    <Provider store={store}>
      <ExecutionContainer
        backendFactory={fakeBackendFactory}
        components={fakeComponents}
      />
    </Provider>
  );
}

describe('ExecutionContainer', () => {
  it.each([
    ['wasm', ['Compile', 'Run', 'Sample']],
    ['websocket', ['Compile', 'Run', 'Test Editor', 'Sample']],
  ] as const)('%s flavor のタブ構成', async (flavor, labels) => {
    const store = createStore();
    store.set(flavorAtom, flavor);
    const { container } = await act(async () => renderWithStore(store));

    const tabLabels = Array.from(container.querySelectorAll('.mode-tab')).map(
      (btn) => btn.textContent
    );
    expect(tabLabels).toEqual(labels);
  });

  describe('WASM flavor のリダイレクト', () => {
    it('WASM flavor で operationMode が "test-editor" の場合、"compile" にリダイレクトされる', async () => {
      const store = createStore();
      store.set(flavorAtom, 'wasm');
      store.set(operationModeAtom, 'test-editor');
      await act(async () => {
        renderWithStore(store);
      });

      expect(store.get(operationModeAtom)).toBe('compile');
    });
  });

  describe('Compile/Run の自動実行', () => {
    function renderWithBackend(
      store: ReturnType<typeof createStore>,
      backend: ExecutionBackend
    ) {
      return render(
        <Provider store={store}>
          <ExecutionContainer
            backendFactory={async () => backend}
            components={{
              TestEditorContainer: fakeComponents.TestEditorContainer,
            }}
          />
        </Provider>
      );
    }

    function setTarget(
      store: ReturnType<typeof createStore>,
      target: 'ws' | 'mnemonic'
    ) {
      store.set(compileOptionsAtom, {
        ...store.get(compileOptionsAtom),
        target,
      });
    }

    it('BUG: ws 以外のターゲットで Compile/Run が成功した後、Compile だけを押しても自動実行されない', async () => {
      // 以前は ws 以外のターゲットで成功すると待機が残り、後で Compile だけを押したときに実行されていた
      const store = createStore();
      store.set(flavorAtom, 'wasm');
      store.set(operationModeAtom, 'run');
      setTarget(store, 'mnemonic');
      const backend = new SyncCompilingBackend();
      const { container } = await act(async () =>
        renderWithBackend(store, backend)
      );

      await act(async () => {
        fireEvent.click(container.querySelector('.btn-compile-and-run')!);
      });
      expect(backend.compileCount).toBe(1);
      expect(backend.runCalls).toEqual([]);

      setTarget(store, 'ws');
      await act(async () => {
        store.set(operationModeAtom, 'compile');
      });
      await act(async () => {
        fireEvent.click(container.querySelector('.btn-compile')!);
      });

      expect(backend.compileCount).toBe(2);
      expect(store.get(compileOutputAtom)?.target).toBe('ws');
      expect(backend.runCalls).toEqual([]);
    });

    it('同期的に完了するコンパイルで、2 回続けて Compile/Run したとき 2 回とも自動実行される', async () => {
      const store = createStore();
      store.set(flavorAtom, 'wasm');
      store.set(operationModeAtom, 'run');
      setTarget(store, 'ws');
      const backend = new SyncCompilingBackend();
      const { container } = await act(async () =>
        renderWithBackend(store, backend)
      );

      await act(async () => {
        fireEvent.click(container.querySelector('.btn-compile-and-run')!);
      });
      await act(async () => {
        fireEvent.click(container.querySelector('.btn-compile-and-run')!);
      });

      expect(backend.runCalls.map(([code]) => code)).toEqual([
        'ws-output-1',
        'ws-output-2',
      ]);
    });

    it('Compile/Run の直後に別のタブへ切り替えても、コンパイル完了後に自動実行される', async () => {
      const store = createStore();
      store.set(flavorAtom, 'websocket');
      store.set(operationModeAtom, 'run');
      setTarget(store, 'ws');
      const backend = new DeferredCompilingBackend();
      const { container } = await act(async () =>
        renderWithBackend(store, backend)
      );

      await act(async () => {
        fireEvent.click(container.querySelector('.btn-compile-and-run')!);
      });
      await act(async () => {
        store.set(operationModeAtom, 'compile');
      });
      await act(async () => {
        backend.finishCompile('ws-code');
      });

      expect(backend.runCalls.map(([code]) => code)).toEqual(['ws-code']);
    });

    it('BUG: 同期的に完了するコンパイルが 2 回続けて失敗した後、Compile だけを押しても自動実行されない', async () => {
      // 以前は完了を compileStatus などの「状態の変化」で検出しており、error → error のように
      // 描画上変化しないと effect が動かず、待機が残っていた
      const store = createStore();
      store.set(flavorAtom, 'wasm');
      store.set(operationModeAtom, 'run');
      setTarget(store, 'ws');
      const backend = new FailingThenSyncCompilingBackend(2);
      const { container } = await act(async () =>
        renderWithBackend(store, backend)
      );

      for (let i = 0; i < 2; i++) {
        await act(async () => {
          fireEvent.click(container.querySelector('.btn-compile-and-run')!);
        });
      }
      expect(backend.compileCount).toBe(2);

      await act(async () => {
        store.set(operationModeAtom, 'compile');
      });
      await act(async () => {
        fireEvent.click(container.querySelector('.btn-compile')!);
      });

      expect(backend.compileCount).toBe(3);
      expect(store.get(compileOutputAtom)?.target).toBe('ws');
      expect(backend.runCalls).toEqual([]);
    });
  });
});
