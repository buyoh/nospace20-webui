// Unit test for WasmExecutionBackend - compile error message handling

import type {
  OutputEntry,
  CompileOptions,
  RunOptions,
} from '../../interfaces/NospaceTypes';
import type { Nospace20Loader } from '../../web/services/WasmExecutionBackend';

// Fake nospace20 module used by WasmExecutionBackend via dependency injection
let fakeCompileResult: any;
let fakeCompileShouldThrow: any;
let fakeVMConstructorShouldThrow: any;
let fakeVMStepResult: any; // step() の返り値
let fakeVMTotalSteps = 0; // total_steps() の返り値
let lastVMStepArg: number | undefined; // step() に渡された引数
let lastCompileArgs: any[] = []; // compile() に渡された引数
let lastVMConstructorArgs: any[] = []; // WasmWhitespaceVM constructor に渡された引数

let fakeTracedData: any = {}; // WhitespaceVM の get_traced() 返り値
let lastFromWhitespaceArgs: any[] = []; // WasmWhitespaceVM.fromWhitespace に渡された引数

/** フェイク Nospace20Loader (jest.mock() を使わない DI 実装) */
const fakeLoader: Nospace20Loader = {
  initNospace20Wasm: async () => {},
  getNospace20: () => ({
    compile: (...args: any[]) => {
      lastCompileArgs = args;
      if (fakeCompileShouldThrow !== undefined) {
        throw fakeCompileShouldThrow;
      }
      return fakeCompileResult;
    },
    WasmWhitespaceVM: class {
      static fromWhitespace(...args: any[]) {
        lastFromWhitespaceArgs = args;
        return new (this as any)();
      }
      constructor(...args: any[]) {
        lastVMConstructorArgs = args;
        if (fakeVMConstructorShouldThrow !== undefined) {
          throw fakeVMConstructorShouldThrow;
        }
      }
      step(budget: number) {
        lastVMStepArg = budget;
        return fakeVMStepResult ?? { status: 'complete' };
      }
      total_steps() {
        return fakeVMTotalSteps;
      }
      flush_stdout() {
        return '';
      }
      get_traced() {
        return fakeTracedData;
      }
      free() {}
    },
  }),
};

import { WasmExecutionBackend } from '../../web/services/WasmExecutionBackend';
import { DEFAULT_COMPILE_OPTION_CHOICES } from '../../web/services/backendCapabilities';

// crypto.randomUUID polyfill for test
if (!globalThis.crypto?.randomUUID) {
  Object.defineProperty(globalThis, 'crypto', {
    value: { randomUUID: () => 'test-uuid' },
  });
}

describe('WasmExecutionBackend', () => {
  let backend: WasmExecutionBackend;
  let outputEntries: OutputEntry[];

  beforeEach(async () => {
    fakeCompileResult = undefined;
    fakeCompileShouldThrow = undefined;
    fakeVMConstructorShouldThrow = undefined;
    fakeVMStepResult = undefined;
    fakeVMTotalSteps = 0;
    lastVMStepArg = undefined;
    lastCompileArgs = [];
    lastVMConstructorArgs = [];
    lastFromWhitespaceArgs = [];
    fakeTracedData = {};
    outputEntries = [];

    backend = new WasmExecutionBackend(fakeLoader);
    await backend.init();
    backend.onOutput((entry) => outputEntries.push(entry));
    backend.onStatusChange(() => {});
  });

  afterEach(() => {
    backend.dispose();
  });

  /** compile の非同期コールバックを待つ */
  const flushAsync = () => new Promise<void>((r) => setTimeout(r, 10));

  describe('compile - result handling', () => {
    const options: CompileOptions = {
      language: 'standard',
      target: 'ws',
      stdExtensions: [],
    };

    it('should output successful compile result to stdout', async () => {
      fakeCompileResult = { success: true, output: 'compiled output' };
      backend.compile('code', options);
      await flushAsync();

      const stdoutEntry = outputEntries.find((e) => e.type === 'stdout');
      expect(stdoutEntry).toBeDefined();
      // ws ターゲットは Whitespace 命令文字として '\n' を含むため、末尾改行を付加しない
      expect(stdoutEntry!.data).toBe('compiled output');
    });

    it('should NOT append trailing newline for ws target', async () => {
      fakeCompileResult = { success: true, output: '  \t\n' };
      backend.compile('code', {
        language: 'standard',
        target: 'ws',
        stdExtensions: [],
      });
      await flushAsync();

      const stdoutEntry = outputEntries.find((e) => e.type === 'stdout');
      expect(stdoutEntry).toBeDefined();
      // ws ターゲット: 余分な '\n' を付加しない（Whitespace の命令バイナリを破壊しないため）
      expect(stdoutEntry!.data).toBe('  \t\n');
    });

    it('should NOT append trailing newline for ex-ws target', async () => {
      fakeCompileResult = { success: true, output: '  \t\n' };
      backend.compile('code', {
        language: 'standard',
        target: 'ex-ws',
        stdExtensions: [],
      });
      await flushAsync();

      const stdoutEntry = outputEntries.find((e) => e.type === 'stdout');
      expect(stdoutEntry).toBeDefined();
      // ex-ws ターゲット: Whitespace と同様に空白文字が命令のため末尾改行を付加しない
      expect(stdoutEntry!.data).toBe('  \t\n');
    });

    it('should NOT append trailing newline for mnemonic target', async () => {
      fakeCompileResult = { success: true, output: 'push 1\nend' };
      backend.compile('code', {
        language: 'standard',
        target: 'mnemonic',
        stdExtensions: [],
      });
      await flushAsync();

      const stdoutEntry = outputEntries.find((e) => e.type === 'stdout');
      expect(stdoutEntry).toBeDefined();
      // mnemonic: コンパイル出力をそのまま返す（末尾改行を付加しない）
      expect(stdoutEntry!.data).toBe('push 1\nend');
    });

    it('should NOT append trailing newline for json target', async () => {
      fakeCompileResult = { success: true, output: '{"ops":[]}' };
      backend.compile('code', {
        language: 'standard',
        target: 'json',
        stdExtensions: [],
      });
      await flushAsync();

      const stdoutEntry = outputEntries.find((e) => e.type === 'stdout');
      expect(stdoutEntry).toBeDefined();
      // json: コンパイル出力をそのまま返す（末尾改行を付加しない）
      expect(stdoutEntry!.data).toBe('{"ops":[]}');
    });

    it('should output single error to stderr', async () => {
      fakeCompileResult = {
        success: false,
        errors: [{ message: 'parse error at line 1' }],
      };
      backend.compile('code', options);
      await flushAsync();

      const stderrEntry = outputEntries.find((e) => e.type === 'stderr');
      expect(stderrEntry).toBeDefined();
      expect(stderrEntry!.data).toBe('parse error at line 1\n');
    });

    it('should format error with line and column info', async () => {
      fakeCompileResult = {
        success: false,
        errors: [{ message: 'syntax error', line: 5, column: 3 }],
      };
      backend.compile('code', options);
      await flushAsync();

      const stderrEntry = outputEntries.find((e) => e.type === 'stderr');
      expect(stderrEntry).toBeDefined();
      expect(stderrEntry!.data).toContain('syntax error');
      expect(stderrEntry!.data).toContain(':5:3');
    });

    it('should join multiple errors with newline', async () => {
      fakeCompileResult = {
        success: false,
        errors: [{ message: 'error one' }, { message: 'error two', line: 10 }],
      };
      backend.compile('code', options);
      await flushAsync();

      const stderrEntry = outputEntries.find((e) => e.type === 'stderr');
      expect(stderrEntry).toBeDefined();
      expect(stderrEntry!.data).toContain('error one');
      expect(stderrEntry!.data).toContain('error two:10');
    });
  });

  describe('compile - exception handling', () => {
    const options: CompileOptions = {
      language: 'standard',
      target: 'ws',
      stdExtensions: [],
    };

    it('should handle Error instance', async () => {
      fakeCompileShouldThrow = new Error('init failed');
      backend.compile('code', options);
      await flushAsync();

      const stderrEntry = outputEntries.find((e) => e.type === 'stderr');
      expect(stderrEntry).toBeDefined();
      expect(stderrEntry!.data).toBe('init failed\n');
    });

    it('should handle string exception', async () => {
      fakeCompileShouldThrow = 'string error';
      backend.compile('code', options);
      await flushAsync();

      const stderrEntry = outputEntries.find((e) => e.type === 'stderr');
      expect(stderrEntry).toBeDefined();
      expect(stderrEntry!.data).toBe('string error\n');
    });

    it('should stringify object exception instead of [object Object]', async () => {
      fakeCompileShouldThrow = { code: 42, detail: 'wasm panic' };
      backend.compile('code', options);
      await flushAsync();

      const stderrEntry = outputEntries.find((e) => e.type === 'stderr');
      expect(stderrEntry).toBeDefined();
      expect(stderrEntry!.data).not.toContain('[object Object]');
      expect(stderrEntry!.data).toContain('wasm panic');
    });

    it('should format ResultErr object exception', async () => {
      fakeCompileShouldThrow = {
        success: false,
        errors: [{ message: 'undefined function: sdf__puti' }],
      };
      backend.compile('code', options);
      await flushAsync();

      const stderrEntry = outputEntries.find((e) => e.type === 'stderr');
      expect(stderrEntry).toBeDefined();
      expect(stderrEntry!.data).toBe('undefined function: sdf__puti\n');
    });

    it('should format ResultErr with location in exception', async () => {
      fakeCompileShouldThrow = {
        success: false,
        errors: [{ message: 'parse error', line: 3, column: 7 }],
      };
      backend.compile('code', options);
      await flushAsync();

      const stderrEntry = outputEntries.find((e) => e.type === 'stderr');
      expect(stderrEntry).toBeDefined();
      expect(stderrEntry!.data).toBe('parse error:3:7\n');
    });
  });

  describe('compile - onCompileErrors callback', () => {
    const options: CompileOptions = {
      language: 'standard',
      target: 'ws',
      stdExtensions: [],
    };
    let compileErrors: any[];

    beforeEach(() => {
      compileErrors = [];
      backend.onCompileErrors((errors) => {
        compileErrors = errors;
      });
    });

    it('コンパイル成功時は onCompileErrors コールバックが呼ばれない', async () => {
      fakeCompileResult = { success: true, output: 'ok' };
      backend.compile('code', options);
      await flushAsync();

      expect(compileErrors).toEqual([]);
    });

    it('コンパイルエラー時に onCompileErrors コールバックにエラー配列が渡される', async () => {
      fakeCompileResult = {
        success: false,
        errors: [{ message: 'syntax error', line: 5, column: 3 }],
      };
      backend.compile('code', options);
      await flushAsync();

      expect(compileErrors).toEqual([
        { message: 'syntax error', line: 5, column: 3 },
      ]);
    });

    it('ResultErr 例外スロー時に onCompileErrors コールバックが呼ばれる', async () => {
      fakeCompileShouldThrow = {
        success: false,
        errors: [{ message: 'undefined function: foo', line: 2 }],
      };
      backend.compile('code', options);
      await flushAsync();

      expect(compileErrors).toEqual([
        { message: 'undefined function: foo', line: 2 },
      ]);
    });

    it('ResultErr 以外の例外スロー時は onCompileErrors コールバックが呼ばれない', async () => {
      fakeCompileShouldThrow = new Error('wasm crash');
      backend.compile('code', options);
      await flushAsync();

      expect(compileErrors).toEqual([]);
    });
  });

  describe('run - compile error handling', () => {
    const options: RunOptions = {
      language: 'standard',
      debug: false,
      inputMode: 'batch',
    };
    let compileErrors: any[];

    beforeEach(() => {
      compileErrors = [];
      backend.onCompileErrors((errors) => {
        compileErrors = errors;
      });
    });

    it('VM コンストラクタが ResultErr をスローした場合、onCompileErrors コールバックにエラー配列が渡される', async () => {
      fakeVMConstructorShouldThrow = {
        success: false,
        errors: [
          { message: 'compile error during execution', line: 3, column: 1 },
        ],
      };
      backend.run('code', options);
      await flushAsync();

      expect(compileErrors).toEqual([
        { message: 'compile error during execution', line: 3, column: 1 },
      ]);
    });

    it('VM コンストラクタが ResultErr をスローした場合、エラーメッセージが stderr に出力される', async () => {
      fakeVMConstructorShouldThrow = {
        success: false,
        errors: [{ message: 'syntax error in run', line: 5 }],
      };
      backend.run('code', options);
      await flushAsync();

      const stderrEntry = outputEntries.find((e) => e.type === 'stderr');
      expect(stderrEntry).toBeDefined();
      expect(stderrEntry!.data).toContain('syntax error in run');
    });

    it('VM コンストラクタが ResultErr 以外の例外をスローした場合、onCompileErrors コールバックが呼ばれない', async () => {
      fakeVMConstructorShouldThrow = new Error('vm init failed');
      backend.run('code', options);
      await flushAsync();

      expect(compileErrors).toEqual([]);
    });
  });

  describe('run - stepBudget / maxTotalSteps', () => {
    it('RunOptions の stepBudget が vm.step() に渡される', async () => {
      // step が即 complete を返すよう設定済み (fakeVMStepResult = undefined → complete)
      const options: RunOptions = {
        language: 'standard',
        debug: false,
        inputMode: 'batch',
        stepBudget: 500,
      };
      backend.run('code', options);
      await flushAsync();

      expect(lastVMStepArg).toBe(500);
    });

    it('stepBudget を省略するとデフォルト値 10000 が使われる', async () => {
      const options: RunOptions = {
        language: 'standard',
        debug: false,
        inputMode: 'batch',
        // stepBudget を省略
      };
      backend.run('code', options);
      await flushAsync();

      expect(lastVMStepArg).toBe(10000);
    });

    it('total_steps が maxTotalSteps に到達した場合に killed ステータスで停止する', async () => {
      // step は pending を返し続け、total_steps が maxTotalSteps を超えるよう設定
      fakeVMStepResult = { status: 'pending' };
      fakeVMTotalSteps = 2000; // maxTotalSteps (1000) を超えている

      const statuses: string[] = [];
      backend.onStatusChange((status) => statuses.push(status));

      const options: RunOptions = {
        language: 'standard',
        debug: false,
        inputMode: 'batch',
        maxTotalSteps: 1000,
      };
      backend.run('code', options);
      await flushAsync();

      expect(statuses).toContain('killed');
    });

    it('maxTotalSteps を省略するとデフォルト値 100_000_000 が上限として使われる', async () => {
      // total_steps が 99_999_999 < 100_000_000 の場合は killed しない
      fakeVMStepResult = { status: 'complete' };
      fakeVMTotalSteps = 99_999_999;

      const statuses: string[] = [];
      backend.onStatusChange((status) => statuses.push(status));

      const options: RunOptions = {
        language: 'standard',
        debug: false,
        inputMode: 'batch',
        // maxTotalSteps を省略
      };
      backend.run('code', options);
      await flushAsync();

      // step が complete を返すので finished になる（killed にはならない）
      expect(statuses).toContain('finished');
      expect(statuses).not.toContain('killed');
    });
  });

  describe('compile - stdExtensions', () => {
    it('stdExtensions が nospace20.compile() に渡される', async () => {
      fakeCompileResult = { success: true, output: 'ok' };
      const options: CompileOptions = {
        language: 'standard',
        target: 'ws',
        stdExtensions: ['debug', 'alloc'],
      };
      backend.compile('code', options);
      await flushAsync();

      // compile(code, target, language, stdExtensions)
      expect(lastCompileArgs[3]).toEqual(['debug', 'alloc']);
    });

    it('stdExtensions が空配列の場合は null が渡される', async () => {
      fakeCompileResult = { success: true, output: 'ok' };
      const options: CompileOptions = {
        language: 'standard',
        target: 'ws',
        stdExtensions: [],
      };
      backend.compile('code', options);
      await flushAsync();

      expect(lastCompileArgs[3]).toBeNull();
    });
  });

  describe('run - stdExtensions', () => {
    it('stdExtensions が WasmWhitespaceVM コンストラクタに渡される', async () => {
      const options: RunOptions = {
        language: 'standard',
        debug: false,
        inputMode: 'batch',
        stdExtensions: ['debug'],
      };
      backend.run('code', options, '');
      await flushAsync();

      // WasmWhitespaceVM(code, stdin, interactive, stdExtensions)
      expect(lastVMConstructorArgs[3]).toEqual(['debug']);
    });

    it('stdExtensions が未指定の場合は null が渡される', async () => {
      const options: RunOptions = {
        language: 'standard',
        debug: false,
        inputMode: 'batch',
      };
      backend.run('code', options, '');
      await flushAsync();

      // stdExtensions はundefined → null が渡される
      expect(lastVMConstructorArgs[3]).toBeNull();
    });

    it('stdExtensions が空配列の場合は null が渡される', async () => {
      const options: RunOptions = {
        language: 'standard',
        debug: false,
        inputMode: 'batch',
        stdExtensions: [],
      };
      backend.run('code', options, '');
      await flushAsync();

      expect(lastVMConstructorArgs[3]).toBeNull();
    });
  });

  describe('compile - optPasses', () => {
    it('optPasses が nospace20.compile() に渡される', async () => {
      fakeCompileResult = { success: true, output: 'ok' };
      const options: CompileOptions = {
        language: 'standard',
        target: 'ws',
        stdExtensions: [],
        optPasses: ['all', 'constant-folding'],
      };
      backend.compile('code', options);
      await flushAsync();

      // compile(code, target, language, stdExtensions, optPasses)
      expect(lastCompileArgs[4]).toEqual(['all', 'constant-folding']);
    });

    it('optPasses が空配列の場合は null が渡される', async () => {
      fakeCompileResult = { success: true, output: 'ok' };
      const options: CompileOptions = {
        language: 'standard',
        target: 'ws',
        stdExtensions: [],
        optPasses: [],
      };
      backend.compile('code', options);
      await flushAsync();

      expect(lastCompileArgs[4]).toBeNull();
    });
  });

  describe('run - VM の構築引数', () => {
    const baseOptions: RunOptions = {
      language: 'standard',
      debug: false,
      inputMode: 'batch',
    };

    it('BUG: 廃止された WasmNospaceVM を使わず、nospace ソースは WasmWhitespaceVM のコンストラクタで構築する', async () => {
      // 原因: nospace20 v4 で WasmNospaceVM（直接実行型インタプリタ）が削除された。
      // 解決策: ソースの実行は WasmWhitespaceVM（コンパイル込み）に一本化する。
      backend.run('nospace code', baseOptions, 'stdin data');
      await flushAsync();

      expect(lastVMConstructorArgs[0]).toBe('nospace code');
      expect(lastVMConstructorArgs[1]).toBe('stdin data');
      expect(lastFromWhitespaceArgs).toEqual([]);
    });

    it('language が ws の場合は fromWhitespace で構築する', async () => {
      backend.run('ws code', { ...baseOptions, language: 'ws' }, 'in');
      await flushAsync();

      expect(lastFromWhitespaceArgs[0]).toBe('ws code');
      expect(lastFromWhitespaceArgs[1]).toBe('in');
      expect(lastVMConstructorArgs).toEqual([]);
    });

    it('実行オプションが fromWhitespace の引数に渡される', async () => {
      backend.run('ws code', {
        ...baseOptions,
        language: 'ws',
        stdExtensions: ['debug'],
        maxMemoryCells: 1000,
        strictHeap: true,
        randomizeHeap: false,
      });
      await flushAsync();

      // fromWhitespace(source, stdin, std_extensions, max_memory_cells, strict_heap, randomize_heap)
      expect(lastFromWhitespaceArgs.slice(2)).toEqual([
        ['debug'],
        1000,
        true,
        false,
      ]);
    });

    it('実行オプションがコンストラクタの引数に渡される', async () => {
      backend.run('code', {
        ...baseOptions,
        stdExtensions: ['alloc'],
        optPasses: ['all'],
        maxMemoryCells: 0,
        strictHeap: false,
        randomizeHeap: true,
      });
      await flushAsync();

      // new(source, stdin, interactive, std_extensions, opt_passes, max_memory_cells, strict_heap, randomize_heap)
      expect(lastVMConstructorArgs.slice(2)).toEqual([
        null,
        ['alloc'],
        ['all'],
        0,
        false,
        true,
      ]);
    });

    it('未指定のオプションは null を渡し、WASM の既定値に任せる', async () => {
      backend.run('code', baseOptions);
      await flushAsync();

      expect(lastVMConstructorArgs.slice(2)).toEqual([
        null,
        null,
        null,
        null,
        null,
        null,
      ]);
    });

    it('maxMemoryCells は許容範囲（0〜4294967295 の整数）に収めて渡す', async () => {
      // 原因: 範囲外の値は WASM のコンストラクタがエラーにする。UI の number 入力は範囲を強制しない。
      backend.run('code', { ...baseOptions, maxMemoryCells: -5 });
      await flushAsync();
      expect(lastVMConstructorArgs[5]).toBe(0);

      backend.run('code', { ...baseOptions, maxMemoryCells: 2 ** 40 });
      await flushAsync();
      expect(lastVMConstructorArgs[5]).toBe(4_294_967_295);
    });
  });

  describe('run - debug trace output', () => {
    describe('WasmWhitespaceVM', () => {
      const baseOptions: RunOptions = {
        language: 'standard',
        debug: true,
        inputMode: 'batch',
      };

      it('debug: true かつ traced が空でない場合、[Trace] JSON が stderr に出力される', async () => {
        fakeTracedData = { foo: 3, bar: 1 };
        backend.run('code', baseOptions);
        await flushAsync();

        const traceEntry = outputEntries
          .filter((e) => e.type === 'stderr')
          .find((e) => e.data.startsWith('[Trace]'));
        expect(traceEntry).toBeDefined();
        expect(traceEntry!.data).toBe('[Trace] {"foo":3,"bar":1}\n');
      });

      it('debug: true かつ traced が空 ({}) の場合、trace は出力されない', async () => {
        fakeTracedData = {};
        backend.run('code', baseOptions);
        await flushAsync();

        const traceEntry = outputEntries
          .filter((e) => e.type === 'stderr')
          .find((e) => e.data.startsWith('[Trace]'));
        expect(traceEntry).toBeUndefined();
      });

      it('debug: false の場合、traced が空でなくても trace は出力されない', async () => {
        fakeTracedData = { foo: 3 };
        const options: RunOptions = { ...baseOptions, debug: false };
        backend.run('code', options);
        await flushAsync();

        const traceEntry = outputEntries
          .filter((e) => e.type === 'stderr')
          .find((e) => e.data.startsWith('[Trace]'));
        expect(traceEntry).toBeUndefined();
      });
    });
  });

  describe('getCompileOptionChoices', () => {
    /** getOptions() だけを持つ loader を作る */
    function loaderWithOptions(getOptions: () => any): Nospace20Loader {
      return {
        initNospace20Wasm: async () => {},
        getNospace20: () => ({ getOptions }),
      };
    }

    it('注入された loader の getOptions() の値から選択肢を返す（未知の言語・ターゲットは除く）', async () => {
      const b = new WasmExecutionBackend(
        loaderWithOptions(() => ({
          languageStds: ['standard', 'min', 'unknown-std'],
          compileTargets: ['ws', 'ex-ws', 'unknown-target'],
          stdExtensions: ['alloc'],
          optPasses: ['all', 'dead-code'],
        }))
      );
      await b.init();

      expect(b.getCompileOptionChoices()).toEqual({
        languages: ['standard', 'min'],
        targets: ['ws', 'ex-ws'],
        stdExtensions: ['alloc'],
        optPasses: ['all', 'dead-code'],
      });
    });

    it('getOptions() が例外を投げた場合は既定の選択肢を返す', async () => {
      const b = new WasmExecutionBackend(
        loaderWithOptions(() => {
          throw new Error('not available');
        })
      );
      await b.init();

      expect(b.getCompileOptionChoices()).toEqual(
        DEFAULT_COMPILE_OPTION_CHOICES.wasm
      );
    });
  });
});
