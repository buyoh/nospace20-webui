import type { CompileOptions } from '../../interfaces/NospaceTypes';
import type { CompileOptionChoices } from '../services/backendCapabilities';

/**
 * 選択肢に含まれない値を除いた実効値を求める。
 * language / target が選択肢にない場合は選択肢の先頭、stdExtensions / optPasses は選択肢にない値を除く。
 *
 * flavor の切り替えや WASM の初期化前には、atom の値（利用者が最後に選んだ値）が選択肢にないことがある。
 * atom を書き換えると利用者の設定が失われる（wasm → websocket → wasm の往復で optPasses が消えるなど）ため、
 * atom はそのままにし、表示と送信の両方でこの実効値を使う。
 */
export function resolveCompileOptions(
  options: CompileOptions,
  choices: CompileOptionChoices
): CompileOptions {
  return {
    language: choices.languages.includes(options.language)
      ? options.language
      : (choices.languages[0] ?? options.language),
    target: choices.targets.includes(options.target)
      ? options.target
      : (choices.targets[0] ?? options.target),
    stdExtensions: options.stdExtensions.filter((ext) =>
      choices.stdExtensions.includes(ext)
    ),
    optPasses: (options.optPasses ?? []).filter((pass) =>
      choices.optPasses.includes(pass)
    ),
  };
}
