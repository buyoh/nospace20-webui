import {
  CLI_COMPILE_TARGETS,
  type CompileOptions,
  type CompileTarget,
  type RunOptions,
} from '../../interfaces/NospaceTypes';

/** CLI（nospace20）がコンパイルターゲットとして受け付けるか */
export function isCliCompileTarget(target: CompileTarget): boolean {
  return CLI_COMPILE_TARGETS.includes(target);
}

/** whitespace20 の実行用の引数（ソースファイルのパスは含まない） */
export function buildRunArgs(options: RunOptions): string[] {
  const args: string[] = [];

  if (options.debug) {
    args.push('--debug');
  }
  if (options.strictHeap) {
    args.push('--strict-heap');
  }
  if (options.randomizeHeap) {
    args.push('--randomize-heap');
  }
  if (options.maxMemoryCells !== undefined) {
    args.push('--max-memory-cells', String(options.maxMemoryCells));
  }

  // whitespace20 が受け付ける --std-ext は debug のみ（alloc はコンパイル時の拡張）。
  // コンパイラと VM で揃えないと __assert / __trace が黙って無効になる。
  if (options.stdExtensions?.includes('debug')) {
    args.push('--std-ext', 'debug');
  }

  return args;
}

/**
 * nospace20 のコンパイル用の引数（ソースファイルのパスは含まない）。
 *
 * optPasses は渡さない（CLI 側が未対応）。このため、クライアントはサーバ（websocket flavor）向けに
 * 最適化の選択肢を表示しない（src/web/services/backendCapabilities.ts）。
 */
export function buildCompileArgs(options: CompileOptions): string[] {
  const args: string[] = [];
  args.push('--std', options.language);
  args.push('--target', options.target);

  // BUG FIX: stdExtensions が CLI に渡されておらず、alloc 等の標準拡張を使うコードの
  // コンパイルが失敗していた。CLI は --std-ext <ext> を複数指定可能。
  for (const ext of options.stdExtensions ?? []) {
    args.push('--std-ext', ext);
  }

  return args;
}
