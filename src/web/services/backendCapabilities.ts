// backend の静的な情報（対応機能・コンパイルオプションの既定の選択肢）。
// backend 本体は動的 import でツリーシェイクしているため、UI から参照する情報だけを
// 重い依存を持たないこのモジュールに置く。

import {
  CLI_COMPILE_TARGETS,
  LANGUAGE_SUBSETS,
  type CompileTarget,
  type LanguageSubset,
} from '../../interfaces/NospaceTypes';
import type { Flavor } from '../stores/flavorAtom';

/** backend が対応する機能 */
export interface ExecutionBackendCapabilities {
  /** 対話的な標準入力に対応する */
  supportsInteractiveStdin: boolean;
  /** コンパイルに対応する */
  supportsCompile: boolean;
  /** 実行時の言語サブセットの選択に対応する */
  supportsLanguageSubsetForRun: boolean;
  /** stepBudget / maxTotalSteps による実行制限に対応する */
  supportsStepLimits: boolean;
  /** サーバとの接続を必要とする */
  requiresServer: boolean;
}

/** コンパイルオプションの選択肢 */
export interface CompileOptionChoices {
  languages: readonly LanguageSubset[];
  targets: readonly CompileTarget[];
  stdExtensions: readonly string[];
  optPasses: readonly string[];
}

/** flavor ごとの backend の対応機能 */
export const BACKEND_CAPABILITIES: Record<
  Flavor,
  ExecutionBackendCapabilities
> = {
  websocket: {
    supportsInteractiveStdin: true,
    supportsCompile: true,
    supportsLanguageSubsetForRun: true,
    supportsStepLimits: false,
    requiresServer: true,
  },
  wasm: {
    supportsInteractiveStdin: false,
    supportsCompile: true,
    supportsLanguageSubsetForRun: false,
    supportsStepLimits: true,
    requiresServer: false,
  },
};

/**
 * backend から選択肢を取得できるまで（初期化前・取得失敗・取得手段のない backend）に使う選択肢。
 * - websocket: サーバの CLI が受け付ける値。optPasses は CLI に渡されない
 *   （src/app/Services/NospaceCliArgs.ts）ため、選択肢を出さない
 * - wasm: WASM の getOptions() が使えないときのフォールバック
 */
export const DEFAULT_COMPILE_OPTION_CHOICES: Record<
  Flavor,
  CompileOptionChoices
> = {
  websocket: {
    languages: LANGUAGE_SUBSETS,
    targets: CLI_COMPILE_TARGETS,
    stdExtensions: ['debug', 'alloc'],
    optPasses: [],
  },
  wasm: {
    languages: ['standard'],
    targets: ['ws', 'mnemonic'],
    stdExtensions: ['debug', 'alloc'],
    optPasses: [
      'all',
      'condition-opt',
      'geti-opt',
      'constant-folding',
      'dead-code',
    ],
  },
};
