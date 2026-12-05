// Unit test: ExecutionContainer の Run タブ動作を検証する
// - compileOutput がない場合に Run ボタンが disabled になること
// - compileOutput.target が ws でない場合に Run ボタンが disabled になること
// - compileOutput.target が ws の場合に Run ボタンが有効になること
// - Compile タブの CompileOutputPanel に Run ボタンが表示されないこと

import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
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

// 子コンポーネントは components prop 経由で注入するフェイク実装（jest.mock() 不要）
const fakeComponents = {
  TestEditorContainer: () => <div data-testid="mock-test-editor" />,
  ExecutionOptions: () => <div data-testid="mock-execution-options" />,
  CompileOptions: () => <div data-testid="mock-compile-options" />,
  OutputPanel: () => <div data-testid="mock-output-panel" />,
  InputPanel: () => <div data-testid="mock-input-panel" />,
};

// ExecutionContainer を import する
import { ExecutionContainer } from '../../web/containers/ExecutionContainer';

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
  describe('タブ構成', () => {
    it('WASM flavor で Compile / Run タブが表示される', async () => {
      const store = createStore();
      store.set(flavorAtom, 'wasm');
      const { container } = await act(async () => renderWithStore(store));

      const tabButtons = container.querySelectorAll('.mode-tab');
      const tabLabels = Array.from(tabButtons).map((btn) => btn.textContent);
      expect(tabLabels).toContain('Compile');
      expect(tabLabels).toContain('Run');
    });

    it.each(['wasm', 'websocket'] as const)(
      '%s flavor で Run(Direct) タブが表示されない（直接実行型インタプリタは廃止）',
      async (flavor) => {
        const store = createStore();
        store.set(flavorAtom, flavor);
        const { container } = await act(async () => renderWithStore(store));

        const tabButtons = container.querySelectorAll('.mode-tab');
        const tabLabels = Array.from(tabButtons).map((btn) => btn.textContent);
        expect(tabLabels).not.toContain('Run(Direct)');
      }
    );

    it('WASM flavor で Test Editor タブが表示されない', async () => {
      const store = createStore();
      store.set(flavorAtom, 'wasm');
      const { container } = await act(async () => renderWithStore(store));

      const tabButtons = container.querySelectorAll('.mode-tab');
      const tabLabels = Array.from(tabButtons).map((btn) => btn.textContent);
      expect(tabLabels).not.toContain('Test Editor');
    });

    it('WebSocket flavor で全タブが表示される', async () => {
      const store = createStore();
      store.set(flavorAtom, 'websocket');
      const { container } = await act(async () => renderWithStore(store));

      const tabButtons = container.querySelectorAll('.mode-tab');
      const tabLabels = Array.from(tabButtons).map((btn) => btn.textContent);
      expect(tabLabels).toContain('Compile');
      expect(tabLabels).toContain('Run');
      expect(tabLabels).toContain('Test Editor');
    });
  });

  describe('Run タブ - Run ボタンの disabled 制御', () => {
    it('compileOutput が null の場合、Run ボタンが disabled', async () => {
      const store = createStore();
      store.set(flavorAtom, 'wasm');
      store.set(operationModeAtom, 'run');
      store.set(compileOutputAtom, null);
      const { container } = await act(async () => renderWithStore(store));

      const runButton = container.querySelector(
        '.btn-run'
      ) as HTMLButtonElement;
      expect(runButton).toBeTruthy();
      expect(runButton).toBeDisabled();
    });

    it('compileOutput.target が "mnemonic" の場合、Run ボタンが disabled', async () => {
      const store = createStore();
      store.set(flavorAtom, 'wasm');
      store.set(operationModeAtom, 'run');
      store.set(compileOutputAtom, {
        output: 'mnemonic output',
        target: 'mnemonic',
      });
      const { container } = await act(async () => renderWithStore(store));

      const runButton = container.querySelector(
        '.btn-run'
      ) as HTMLButtonElement;
      expect(runButton).toBeTruthy();
      expect(runButton).toBeDisabled();
    });

    it('compileOutput.target が "ws" の場合、Run ボタンが有効', async () => {
      const store = createStore();
      store.set(flavorAtom, 'wasm');
      store.set(operationModeAtom, 'run');
      store.set(compileOutputAtom, { output: '   \n   \n', target: 'ws' });
      const { container } = await act(async () => renderWithStore(store));

      const runButton = container.querySelector(
        '.btn-run'
      ) as HTMLButtonElement;
      expect(runButton).toBeTruthy();
      expect(runButton).not.toBeDisabled();
    });
  });

  describe('Run タブ - Compile/Run ボタン', () => {
    it('Run タブに Compile/Run ボタンが表示される', async () => {
      const store = createStore();
      store.set(flavorAtom, 'wasm');
      store.set(operationModeAtom, 'run');
      const { container } = await act(async () => renderWithStore(store));

      const compileAndRunButton = container.querySelector(
        '.btn-compile-and-run'
      ) as HTMLButtonElement;
      expect(compileAndRunButton).toBeTruthy();
      expect(compileAndRunButton.textContent).toBe('Compile/Run');
    });

    it('実行中でない場合、Compile/Run ボタンが有効', async () => {
      const store = createStore();
      store.set(flavorAtom, 'wasm');
      store.set(operationModeAtom, 'run');
      const { container } = await act(async () => renderWithStore(store));

      const compileAndRunButton = container.querySelector(
        '.btn-compile-and-run'
      ) as HTMLButtonElement;
      expect(compileAndRunButton).not.toBeDisabled();
    });
  });

  describe('Compile タブ - CompileOutputPanel の Run ボタン', () => {
    it('Compile タブの CompileOutputPanel には Run ボタンが表示されない（ws ターゲットでも）', async () => {
      const store = createStore();
      store.set(flavorAtom, 'wasm');
      store.set(operationModeAtom, 'compile');
      // ws ターゲットのコンパイル結果がある場合でも CompileOutputPanel に Run ボタンは不要
      store.set(compileOutputAtom, { output: '   \n', target: 'ws' });
      const { container } = await act(async () => renderWithStore(store));

      // CompileOutputPanel 内の Run ボタン（btn-run-compiled）が存在しないこと
      expect(container.querySelector('.btn-run-compiled')).toBeNull();
    });
  });

  describe('タブクリックによるモード切り替え', () => {
    it('Run タブをクリックすると operationMode が "run" になる', async () => {
      const store = createStore();
      store.set(flavorAtom, 'wasm');
      store.set(operationModeAtom, 'compile');
      await act(async () => {
        renderWithStore(store);
      });

      const tabButtons = screen.getAllByRole('button');
      const runTabButton = tabButtons.find(
        (btn) => btn.textContent === 'Run' && btn.classList.contains('mode-tab')
      );
      expect(runTabButton).toBeTruthy();
      await act(async () => {
        fireEvent.click(runTabButton!);
      });

      expect(store.get(operationModeAtom)).toBe('run');
    });

    it('Compile タブをクリックすると operationMode が "compile" になる', async () => {
      const store = createStore();
      store.set(flavorAtom, 'wasm');
      store.set(operationModeAtom, 'run');
      await act(async () => {
        renderWithStore(store);
      });

      const tabButtons = screen.getAllByRole('button');
      const compileTabButton = tabButtons.find(
        (btn) =>
          btn.textContent === 'Compile' && btn.classList.contains('mode-tab')
      );
      expect(compileTabButton).toBeTruthy();
      await act(async () => {
        fireEvent.click(compileTabButton!);
      });

      expect(store.get(operationModeAtom)).toBe('compile');
    });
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
            components={fakeComponents}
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
  });
});
