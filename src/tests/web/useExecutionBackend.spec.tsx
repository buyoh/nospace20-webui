import React from 'react';
import { renderHook, act, waitFor } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import {
  useExecutionBackend,
  type BackendFactory,
} from '../../web/hooks/useExecutionBackend';
import {
  executionStatusAtom,
  currentSessionIdAtom,
  outputEntriesAtom,
  exitCodeAtom,
  backendStateAtom,
  backendCompileChoicesAtom,
  compileOptionChoicesAtom,
} from '../../web/stores/executionAtom';
import { flavorAtom } from '../../web/stores/flavorAtom';
import {
  DEFAULT_COMPILE_OPTION_CHOICES,
  type CompileOptionChoices,
} from '../../web/services/backendCapabilities';
import {
  compileOutputAtom,
  compileStatusAtom,
} from '../../web/stores/compileOutputAtom';
import { compileErrorsAtom } from '../../web/stores/compileErrorsAtom';
import type {
  ConnectionState,
  ExecutionBackend,
} from '../../web/services/ExecutionBackend';
import type {
  OutputEntry,
  ExecutionStatus,
} from '../../interfaces/NospaceTypes';
import type { Flavor } from '../../web/stores/flavorAtom';

/** テスト用の Fake ExecutionBackend (jest.fn() を使わない手動実装) */
class FakeExecutionBackend implements ExecutionBackend {
  readonly flavor: Flavor = 'wasm';

  isReadyValue = false;
  initCalled = false;
  disposeCalled = false;

  outputCallback: ((entry: OutputEntry) => void) | null = null;
  statusCallback:
    | ((
        status: ExecutionStatus,
        sessionId: string,
        exitCode?: number | null
      ) => void)
    | null = null;
  compileErrorsCallback: ((errors: any[]) => void) | null = null;

  runCalls: Array<[string, any, string | undefined]> = [];
  compileCalls: Array<[string, any]> = [];
  sendStdinCalls: string[] = [];
  killCalls: number = 0;

  /** 設定すると init() はこの Promise の解決まで待つ（遅い初期化の再現用） */
  initGate: Promise<void> | null = null;
  /** 設定すると init() はこのエラーで reject する */
  initError: Error | null = null;
  connectionCallback: ((state: ConnectionState) => void) | null = null;

  async init(): Promise<void> {
    this.initCalled = true;
    if (this.initGate) await this.initGate;
    if (this.initError) throw this.initError;
    this.isReadyValue = true;
  }

  onConnectionChange(callback: (state: ConnectionState) => void): void {
    this.connectionCallback = callback;
  }

  isReady(): boolean {
    return this.isReadyValue;
  }

  run(code: string, options: any, stdinData?: string): void {
    this.runCalls.push([code, options, stdinData]);
  }

  compile(code: string, options: any): void {
    this.compileCalls.push([code, options]);
  }

  sendStdin(data: string): void {
    this.sendStdinCalls.push(data);
  }

  kill(): void {
    this.killCalls++;
  }

  dispose(): void {
    this.disposeCalled = true;
    this.isReadyValue = false;
  }

  onOutput(callback: (entry: OutputEntry) => void): void {
    this.outputCallback = callback;
  }

  onStatusChange(
    callback: (
      status: ExecutionStatus,
      sessionId: string,
      exitCode?: number | null
    ) => void
  ): void {
    this.statusCallback = callback;
  }

  onCompileErrors(callback: (errors: any[]) => void): void {
    this.compileErrorsCallback = callback;
  }

  /** テストヘルパー: output コールバックをトリガー */
  triggerOutput(entry: OutputEntry): void {
    this.outputCallback?.(entry);
  }

  /** テストヘルパー: status コールバックをトリガー */
  triggerStatusChange(
    status: ExecutionStatus,
    sessionId: string,
    exitCode?: number | null
  ): void {
    this.statusCallback?.(status, sessionId, exitCode);
  }

  /** テストヘルパー: compileErrors コールバックをトリガー */
  triggerCompileErrors(errors: any[]): void {
    this.compileErrorsCallback?.(errors);
  }
}

/** コンパイルオプションの選択肢を提供する Fake backend */
class FakeBackendWithChoices extends FakeExecutionBackend {
  constructor(private readonly choices: CompileOptionChoices) {
    super();
  }

  getCompileOptionChoices(): CompileOptionChoices {
    return this.choices;
  }
}

function createTestWrapper() {
  const store = createStore();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <Provider store={store}>{children}</Provider>
  );
  return { store, wrapper };
}

describe('useExecutionBackend', () => {
  let fakeBackend: FakeExecutionBackend;
  let backendFactory: BackendFactory;

  beforeEach(() => {
    fakeBackend = new FakeExecutionBackend();
    backendFactory = async (_flavor: Flavor) => fakeBackend;
  });

  afterEach(() => {
    jest.clearAllTimers();
  });

  // ─── 初期化 ───────────────────────────────────────────────────────

  it('マウント後にバックエンドを生成・初期化する', async () => {
    const { wrapper } = createTestWrapper();

    renderHook(() => useExecutionBackend('wasm', backendFactory), { wrapper });

    await waitFor(() => {
      expect(fakeBackend.initCalled).toBe(true);
    });
  });

  it('バックエンド準備完了後 backendRef が設定される', async () => {
    const { wrapper } = createTestWrapper();

    const { result } = renderHook(
      () => useExecutionBackend('wasm', backendFactory),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current.backendRef.current).toBe(fakeBackend);
    });
  });

  // ─── onOutput ────────────────────────────────────────────────────

  it('stdout イベントが outputEntriesAtom に追加される', async () => {
    const { store, wrapper } = createTestWrapper();

    renderHook(() => useExecutionBackend('wasm', backendFactory), { wrapper });
    await waitFor(() => expect(fakeBackend.initCalled).toBe(true));

    act(() => {
      fakeBackend.triggerOutput({ type: 'stdout', data: 'hello' });
    });

    expect(store.get(outputEntriesAtom)).toEqual([
      { type: 'stdout', data: 'hello' },
    ]);
  });

  it('stderr イベントが outputEntriesAtom に追加される', async () => {
    const { store, wrapper } = createTestWrapper();

    renderHook(() => useExecutionBackend('wasm', backendFactory), { wrapper });
    await waitFor(() => expect(fakeBackend.initCalled).toBe(true));

    act(() => {
      fakeBackend.triggerOutput({ type: 'stderr', data: 'error msg' });
    });

    expect(store.get(outputEntriesAtom)).toEqual([
      { type: 'stderr', data: 'error msg' },
    ]);
  });

  it('コンパイル中は stdout が compileOutputAtom にルーティングされる', async () => {
    const { store, wrapper } = createTestWrapper();

    const { result } = renderHook(
      () => useExecutionBackend('wasm', backendFactory),
      { wrapper }
    );
    await waitFor(() => expect(fakeBackend.initCalled).toBe(true));

    // handleCompile 相当
    act(() => {
      result.current.compileSession.begin('ws');
    });

    act(() => {
      fakeBackend.triggerOutput({
        type: 'stdout',
        data: 'compiled\n',
        timestamp: 0,
      });
    });

    expect(store.get(outputEntriesAtom)).toEqual([]);
    expect(store.get(compileOutputAtom)).toMatchObject({
      output: 'compiled\n',
      target: 'ws',
    });
  });

  // ─── onStatusChange ──────────────────────────────────────────────

  it('status イベントが executionStatusAtom に反映される', async () => {
    const { store, wrapper } = createTestWrapper();

    renderHook(() => useExecutionBackend('wasm', backendFactory), { wrapper });
    await waitFor(() => expect(fakeBackend.initCalled).toBe(true));

    act(() => {
      fakeBackend.triggerStatusChange('running', 'sess-1');
    });

    expect(store.get(executionStatusAtom)).toBe('running');
    expect(store.get(currentSessionIdAtom)).toBe('sess-1');
  });

  it('exitCode が exitCodeAtom に反映される', async () => {
    const { store, wrapper } = createTestWrapper();

    renderHook(() => useExecutionBackend('wasm', backendFactory), { wrapper });
    await waitFor(() => expect(fakeBackend.initCalled).toBe(true));

    act(() => {
      fakeBackend.triggerStatusChange('idle', 'sess-2', 42);
    });

    expect(store.get(exitCodeAtom)).toBe(42);
  });

  it('compiling → idle 遷移でエラーなしなら compileStatus が success になる', async () => {
    const { store, wrapper } = createTestWrapper();

    const { result } = renderHook(
      () => useExecutionBackend('wasm', backendFactory),
      { wrapper }
    );
    await waitFor(() => expect(fakeBackend.initCalled).toBe(true));

    act(() => {
      // handleCompile 相当の操作
      result.current.compileSession.begin('ws');
    });

    act(() => {
      fakeBackend.triggerStatusChange('idle', 'sess-3');
    });

    expect(store.get(compileStatusAtom)).toBe('success');
  });

  it('compiling → idle 遷移でエラーありなら compileStatus が error になる', async () => {
    const { store, wrapper } = createTestWrapper();

    const { result } = renderHook(
      () => useExecutionBackend('wasm', backendFactory),
      { wrapper }
    );
    await waitFor(() => expect(fakeBackend.initCalled).toBe(true));

    act(() => {
      result.current.compileSession.begin('ws');
      fakeBackend.triggerCompileErrors([{ line: 1, message: 'e' }]);
    });

    act(() => {
      fakeBackend.triggerStatusChange('idle', 'sess-4');
    });

    expect(store.get(compileStatusAtom)).toBe('error');
  });

  // ─── onCompileErrors ─────────────────────────────────────────────

  it('compileErrors イベントが compileErrorsAtom に反映される', async () => {
    const { store, wrapper } = createTestWrapper();

    const { result } = renderHook(
      () => useExecutionBackend('wasm', backendFactory),
      { wrapper }
    );
    await waitFor(() => expect(fakeBackend.initCalled).toBe(true));

    const errors = [{ line: 1, message: 'syntax error' }];
    act(() => {
      result.current.compileSession.begin('ws');
      fakeBackend.triggerCompileErrors(errors);
    });

    expect(store.get(compileErrorsAtom)).toEqual(errors);
    // 構造化エラーが記録され、コンパイルの終了時に error になる
    act(() => {
      fakeBackend.triggerStatusChange('finished', 's');
    });
    expect(store.get(compileStatusAtom)).toBe('error');
  });

  // ─── アンマウント ────────────────────────────────────────────────

  it('アンマウント時にバックエンドを dispose する', async () => {
    const { wrapper } = createTestWrapper();

    const { unmount } = renderHook(
      () => useExecutionBackend('wasm', backendFactory),
      { wrapper }
    );
    await waitFor(() => expect(fakeBackend.initCalled).toBe(true));

    act(() => {
      unmount();
    });

    expect(fakeBackend.disposeCalled).toBe(true);
  });

  // ─── Flavor 変更 ──────────────────────────────────────────────────

  it('Flavor が変更されると古いバックエンドを dispose して新しいバックエンドを生成する', async () => {
    const { wrapper } = createTestWrapper();

    const secondBackend = new FakeExecutionBackend();
    let callCount = 0;
    const multiFactory: BackendFactory = async (_flavor: Flavor) => {
      callCount++;
      return callCount === 1 ? fakeBackend : secondBackend;
    };

    const { rerender, result } = renderHook(
      ({ flavor }: { flavor: Flavor }) =>
        useExecutionBackend(flavor, multiFactory),
      { wrapper, initialProps: { flavor: 'wasm' as Flavor } }
    );
    await waitFor(() => expect(fakeBackend.initCalled).toBe(true));

    act(() => {
      rerender({ flavor: 'websocket' });
    });

    await waitFor(() => expect(secondBackend.initCalled).toBe(true));

    expect(fakeBackend.disposeCalled).toBe(true);
    expect(result.current.backendRef.current).toBe(secondBackend);
  });

  // ─── 初期化の競合・失敗・状態 ───────────────────────────────────────

  describe('backendState と初期化の競合', () => {
    /** 手動で解決できる Promise */
    function deferred() {
      let resolve!: () => void;
      const promise = new Promise<void>((r) => (resolve = r));
      return { promise, resolve };
    }

    it('初期化中は initializing、完了後は ready になる', async () => {
      const { store, wrapper } = createTestWrapper();
      const gate = deferred();
      fakeBackend.initGate = gate.promise;

      renderHook(() => useExecutionBackend('wasm', backendFactory), {
        wrapper,
      });
      await waitFor(() => expect(fakeBackend.initCalled).toBe(true));
      expect(store.get(backendStateAtom)).toEqual({ kind: 'initializing' });

      await act(async () => gate.resolve());

      await waitFor(() =>
        expect(store.get(backendStateAtom)).toEqual({ kind: 'ready' })
      );
    });

    it('BUG: 遅い init が flavor 切り替え後に完了しても、古い backend は採用されず dispose される', async () => {
      const { wrapper } = createTestWrapper();
      const gate = deferred();
      const slowBackend = new FakeExecutionBackend();
      slowBackend.initGate = gate.promise;
      const fastBackend = new FakeExecutionBackend();
      const factory: BackendFactory = async (flavor) =>
        flavor === 'websocket' ? slowBackend : fastBackend;

      const { rerender, result } = renderHook(
        ({ flavor }: { flavor: Flavor }) =>
          useExecutionBackend(flavor, factory),
        { wrapper, initialProps: { flavor: 'websocket' as Flavor } }
      );
      await waitFor(() => expect(slowBackend.initCalled).toBe(true));

      // websocket の接続完了前に wasm へ戻す
      rerender({ flavor: 'wasm' });
      await waitFor(() =>
        expect(result.current.backendRef.current).toBe(fastBackend)
      );

      // 遅い init が後から完了する
      await act(async () => gate.resolve());

      expect(result.current.backendRef.current).toBe(fastBackend);
      expect(slowBackend.disposeCalled).toBe(true);
      expect(fastBackend.disposeCalled).toBe(false);
    });

    it('BUG: init 中にアンマウントされた場合、init 完了後も backendRef に残らず dispose される', async () => {
      const { wrapper } = createTestWrapper();
      const gate = deferred();
      fakeBackend.initGate = gate.promise;

      const { unmount, result } = renderHook(
        () => useExecutionBackend('wasm', backendFactory),
        { wrapper }
      );
      await waitFor(() => expect(fakeBackend.initCalled).toBe(true));
      unmount();
      await act(async () => gate.resolve());

      expect(result.current.backendRef.current).toBeNull();
      expect(fakeBackend.disposeCalled).toBe(true);
    });

    it('factory が reject しても未処理にならず、backendState が error になる', async () => {
      const { store, wrapper } = createTestWrapper();
      const factory: BackendFactory = async () => {
        throw new Error('chunk load failed');
      };

      renderHook(() => useExecutionBackend('wasm', factory), { wrapper });

      await waitFor(() =>
        expect(store.get(backendStateAtom)).toEqual({
          kind: 'error',
          message: 'chunk load failed',
        })
      );
    });

    it('init が reject したら backend を採用せず error になり、retry で再初期化して ready になる', async () => {
      const { store, wrapper } = createTestWrapper();
      const failing = new FakeExecutionBackend();
      failing.initError = new Error('WASM fetch failed');
      const recovered = new FakeExecutionBackend();
      let calls = 0;
      const factory: BackendFactory = async () =>
        ++calls === 1 ? failing : recovered;

      const { result } = renderHook(
        () => useExecutionBackend('wasm', factory),
        { wrapper }
      );
      await waitFor(() =>
        expect(store.get(backendStateAtom)).toEqual({
          kind: 'error',
          message: 'WASM fetch failed',
        })
      );
      expect(result.current.backendRef.current).toBeNull();
      expect(failing.disposeCalled).toBe(true);

      act(() => result.current.retry());

      await waitFor(() =>
        expect(store.get(backendStateAtom)).toEqual({ kind: 'ready' })
      );
      expect(result.current.backendRef.current).toBe(recovered);
    });

    it('init 失敗で dispose された backend が後からコールバックを呼んでも atom は変化しない', async () => {
      const { store, wrapper } = createTestWrapper();
      fakeBackend.initError = new Error('boom');

      renderHook(() => useExecutionBackend('wasm', backendFactory), {
        wrapper,
      });
      await waitFor(() =>
        expect(store.get(backendStateAtom).kind).toBe('error')
      );

      act(() => {
        fakeBackend.triggerStatusChange('running', 'late');
        fakeBackend.triggerOutput({
          type: 'stdout',
          data: 'late',
          timestamp: 0,
        });
      });

      expect(store.get(executionStatusAtom)).toBe('idle');
      expect(store.get(outputEntriesAtom)).toEqual([]);
    });

    it('flavor 切り替えで実行状態・コンパイル状態・コンパイルの追跡がリセットされる', async () => {
      const { store, wrapper } = createTestWrapper();
      const second = new FakeExecutionBackend();
      let calls = 0;
      const factory: BackendFactory = async () =>
        ++calls === 1 ? fakeBackend : second;
      const { result, rerender } = renderHook(
        ({ flavor }: { flavor: Flavor }) =>
          useExecutionBackend(flavor, factory),
        { wrapper, initialProps: { flavor: 'websocket' as Flavor } }
      );
      await waitFor(() =>
        expect(result.current.backendRef.current).toBe(fakeBackend)
      );
      // websocket でコンパイル中
      result.current.compileSession.begin('ws');
      act(() => fakeBackend.triggerStatusChange('compiling', 's'));
      expect(store.get(executionStatusAtom)).toBe('compiling');

      rerender({ flavor: 'wasm' });

      await waitFor(() =>
        expect(result.current.backendRef.current).toBe(second)
      );
      expect(store.get(executionStatusAtom)).toBe('idle');
      expect(store.get(compileStatusAtom)).toBeNull();
      expect(result.current.compileSession.target).toBeNull();
      // 新しい backend の終了通知でコンパイル結果が確定しない
      act(() => second.triggerStatusChange('finished', 's2'));
      expect(store.get(compileStatusAtom)).toBeNull();
    });

    it('接続状態の変化が backendState に反映される', async () => {
      const { store, wrapper } = createTestWrapper();
      renderHook(() => useExecutionBackend('websocket', backendFactory), {
        wrapper,
      });
      await waitFor(() =>
        expect(store.get(backendStateAtom)).toEqual({ kind: 'ready' })
      );

      act(() => fakeBackend.connectionCallback?.('reconnecting'));
      expect(store.get(backendStateAtom)).toEqual({ kind: 'disconnected' });

      act(() => fakeBackend.connectionCallback?.('connected'));
      expect(store.get(backendStateAtom)).toEqual({ kind: 'ready' });

      act(() => fakeBackend.connectionCallback?.('lost'));
      expect(store.get(backendStateAtom).kind).toBe('error');
    });
  });

  describe('コンパイル結果と出力上限', () => {
    it('BUG: 構造化エラーがなくても compiling → error で終わったら compileStatus は error になる', async () => {
      const { store, wrapper } = createTestWrapper();
      const { result } = renderHook(
        () => useExecutionBackend('websocket', backendFactory),
        { wrapper }
      );
      await waitFor(() =>
        expect(result.current.backendRef.current).toBe(fakeBackend)
      );
      result.current.compileSession.begin('ws');
      act(() => fakeBackend.triggerStatusChange('compiling', 's'));

      // 切断・サーバエラーなど（構造化エラーなし）
      act(() => fakeBackend.triggerStatusChange('error', 's', null));

      expect(store.get(compileStatusAtom)).toBe('error');
    });

    it('出力は同種エントリが連結され、上限を超えると古い出力が捨てられる', async () => {
      const { store, wrapper } = createTestWrapper();
      const { result } = renderHook(
        () => useExecutionBackend('wasm', backendFactory, { maxChars: 10 }),
        { wrapper }
      );
      await waitFor(() =>
        expect(result.current.backendRef.current).toBe(fakeBackend)
      );

      act(() => {
        for (let i = 0; i < 5; i++) {
          fakeBackend.triggerOutput({
            type: 'stdout',
            data: '0123456789',
            timestamp: i,
          });
        }
      });

      const entries = store.get(outputEntriesAtom);
      expect(entries[0].data).toContain('omitted');
      const body = entries
        .slice(1)
        .map((e) => e.data)
        .join('');
      // 上限以内に収まり、最新の出力が残る
      expect(body.length).toBeLessThanOrEqual(10);
      expect('0123456789'.endsWith(body.slice(-1))).toBe(true);
    });
  });

  // ─── コンパイルオプションの選択肢 ───────────────────────────────────

  describe('コンパイルオプションの選択肢（回帰）', () => {
    // 以前は CompileOptions がマウント時に一度だけ選択肢を求めており、WASM の初期化前に
    // マウントされるとフォールバックの選択肢のまま固定されていた
    const fetched: CompileOptionChoices = {
      languages: ['standard', 'min', 'ws'],
      targets: ['ws', 'mnemonic', 'ex-ws', 'json'],
      stdExtensions: ['debug', 'alloc'],
      optPasses: ['all'],
    };

    it('init 完了後に backend の選択肢が compileOptionChoicesAtom に反映される', async () => {
      const { store, wrapper } = createTestWrapper();
      store.set(flavorAtom, 'wasm');
      const backend = new FakeBackendWithChoices(fetched);

      expect(store.get(compileOptionChoicesAtom)).toEqual(
        DEFAULT_COMPILE_OPTION_CHOICES.wasm
      );
      renderHook(() => useExecutionBackend('wasm', async () => backend), {
        wrapper,
      });

      await waitFor(() =>
        expect(store.get(compileOptionChoicesAtom)).toEqual(fetched)
      );
    });

    it('flavor を切り替えると、選択肢を持たない backend では既定値に戻る', async () => {
      const { store, wrapper } = createTestWrapper();
      store.set(flavorAtom, 'wasm');
      const first = new FakeBackendWithChoices(fetched);
      const second = new FakeExecutionBackend();
      const factory: BackendFactory = async (flavor) =>
        flavor === 'wasm' ? first : second;

      const { rerender, result } = renderHook(
        ({ flavor }: { flavor: Flavor }) =>
          useExecutionBackend(flavor, factory),
        { wrapper, initialProps: { flavor: 'wasm' as Flavor } }
      );
      await waitFor(() =>
        expect(store.get(compileOptionChoicesAtom)).toEqual(fetched)
      );

      act(() => {
        store.set(flavorAtom, 'websocket');
        rerender({ flavor: 'websocket' });
      });
      await waitFor(() =>
        expect(result.current.backendRef.current).toBe(second)
      );

      expect(store.get(backendCompileChoicesAtom)).toBeNull();
      expect(store.get(compileOptionChoicesAtom)).toEqual(
        DEFAULT_COMPILE_OPTION_CHOICES.websocket
      );
    });

    it('取得元と異なる flavor では、取得した選択肢を使わない', () => {
      const { store } = createTestWrapper();
      store.set(flavorAtom, 'websocket');
      store.set(backendCompileChoicesAtom, {
        flavor: 'wasm',
        choices: fetched,
      });

      expect(store.get(compileOptionChoicesAtom)).toEqual(
        DEFAULT_COMPILE_OPTION_CHOICES.websocket
      );
    });

    it('初期化に失敗すると選択肢をクリアする', async () => {
      const { store, wrapper } = createTestWrapper();
      store.set(flavorAtom, 'wasm');
      store.set(backendCompileChoicesAtom, {
        flavor: 'wasm',
        choices: fetched,
      });
      fakeBackend.initError = new Error('load failed');

      renderHook(() => useExecutionBackend('wasm', backendFactory), {
        wrapper,
      });

      await waitFor(() =>
        expect(store.get(backendStateAtom).kind).toBe('error')
      );
      expect(store.get(backendCompileChoicesAtom)).toBeNull();
    });
  });

  describe('appendOutput（回帰）', () => {
    // 以前は対話入力のエコーと開始失敗のメッセージが、注入された上限ではなく既定の上限で追加されていた
    it('注入された出力の上限を適用して追加する', async () => {
      const { store, wrapper } = createTestWrapper();
      const { result } = renderHook(
        () => useExecutionBackend('wasm', backendFactory, { maxChars: 10 }),
        { wrapper }
      );
      await waitFor(() =>
        expect(result.current.backendRef.current).toBe(fakeBackend)
      );

      act(() => {
        for (let i = 0; i < 5; i++) {
          result.current.appendOutput({
            type: 'stdin-echo',
            data: '0123456789',
            timestamp: i,
          });
        }
      });

      const entries = store.get(outputEntriesAtom);
      expect(entries[0].data).toContain('omitted');
      const body = entries
        .slice(1)
        .map((e) => e.data)
        .join('');
      expect(body.length).toBeLessThanOrEqual(10);
    });
  });
});
