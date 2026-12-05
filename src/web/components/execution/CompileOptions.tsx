import React from 'react';
import type {
  CompileOptions as CompileOptionsValue,
  LanguageSubset,
  CompileTarget,
} from '../../../interfaces/NospaceTypes';
import type { CompileOptionChoices } from '../../services/backendCapabilities';
import { resolveCompileOptions } from '../../libs/compileOptionResolver';
import { CollapsibleSection } from '../common/CollapsibleSection';
import { Select } from '../common/Select';
import { Checkbox } from '../common/Checkbox';
import './styles/CompileOptions.scss';

/** CompileOptions の Props */
export interface CompileOptionsProps {
  /** 現在の設定値（atom の値。選択肢にない値を含みうる） */
  options: CompileOptionsValue;
  /** 設定値の変更を通知する */
  onChange: (next: CompileOptionsValue) => void;
  /** 表示する選択肢（現在の backend が受け付ける値） */
  choices: CompileOptionChoices;
}

/** 値からラベルへのマッピング。未知の値はそのまま表示する */
const LANGUAGE_LABELS: Record<string, string> = {
  standard: 'Standard',
  min: 'Minimal',
  ws: 'Whitespace',
};

const TARGET_LABELS: Record<string, string> = {
  ws: 'Whitespace',
  mnemonic: 'Mnemonic',
  'ex-ws': 'Extended Whitespace',
  json: 'JSON',
};

const STD_EXTENSION_LABELS: Record<string, string> = {
  debug: 'Debug',
  alloc: 'Alloc',
};

const OPT_PASS_LABELS: Record<string, string> = {
  all: 'All',
  'condition-opt': 'Condition Opt',
  'geti-opt': 'GetI Opt',
  'constant-folding': 'Constant Folding',
  'dead-code': 'Dead Code',
};

/**
 * コンパイルオプション設定コンポーネント（両 flavor で使用）。
 * 選択肢は backend から得たものを props で受け取る。選択中の値が選択肢にない場合は、
 * resolveCompileOptions の実効値を表示する（onChange は利用者が操作したときだけ呼ぶ）。
 */
export const CompileOptions: React.FC<CompileOptionsProps> = ({
  options,
  onChange: setOptions,
  choices,
}) => {
  // 表示には実効値を使う。onChange には常に生の options（atom の値）を基に組み立てた値を渡す。
  // 実効値を基にすると、操作のたびに選択肢にない値（websocket での optPasses など）が保存時に消える
  const resolved = resolveCompileOptions(options, choices);

  /** チェックボックスの ON/OFF で stdExtensions 配列を更新するハンドラ */
  const handleStdExtensionChange = (ext: string, checked: boolean) => {
    const next = checked
      ? [...options.stdExtensions, ext]
      : options.stdExtensions.filter((e) => e !== ext);
    setOptions({ ...options, stdExtensions: next });
  };

  /** チェックボックスの ON/OFF で optPasses 配列を更新するハンドラ */
  const handleOptPassChange = (pass: string, checked: boolean) => {
    const current = options.optPasses ?? [];
    const next = checked
      ? [...current, pass]
      : current.filter((p) => p !== pass);
    setOptions({ ...options, optPasses: next });
  };

  return (
    <CollapsibleSection title="Compile Options" className="compile-options">
      <div className="option-group">
        <label>
          <span>Language:</span>
          <Select
            value={resolved.language}
            onChange={(e) =>
              setOptions({
                ...options,
                language: e.target.value as LanguageSubset,
              })
            }
          >
            {choices.languages.map((value) => (
              <option key={value} value={value}>
                {LANGUAGE_LABELS[value] ?? value}
              </option>
            ))}
          </Select>
        </label>
      </div>

      <div className="option-group">
        <label>
          <span>Target:</span>
          <Select
            value={resolved.target}
            onChange={(e) =>
              setOptions({
                ...options,
                target: e.target.value as CompileTarget,
              })
            }
          >
            {choices.targets.map((value) => (
              <option key={value} value={value}>
                {TARGET_LABELS[value] ?? value}
              </option>
            ))}
          </Select>
        </label>
      </div>

      {choices.stdExtensions.length > 0 && (
        <div className="option-group">
          <span className="option-group-label">Std Extensions:</span>
          <div className="checkbox-group">
            {choices.stdExtensions.map((ext) => (
              <Checkbox
                key={ext}
                label={STD_EXTENSION_LABELS[ext] ?? ext}
                checked={resolved.stdExtensions.includes(ext)}
                onChange={(e) =>
                  handleStdExtensionChange(ext, e.target.checked)
                }
              />
            ))}
          </div>
        </div>
      )}

      {choices.optPasses.length > 0 && (
        <div className="option-group">
          <span className="option-group-label">Optimization:</span>
          <div className="checkbox-group">
            {choices.optPasses
              .filter((pass) => pass === 'all')
              .map((pass) => (
                <Checkbox
                  key={pass}
                  label={OPT_PASS_LABELS[pass] ?? pass}
                  checked={resolved.optPasses.includes(pass)}
                  onChange={(e) => handleOptPassChange(pass, e.target.checked)}
                />
              ))}
            {choices.optPasses.some((pass) => pass !== 'all') && (
              <CollapsibleSection
                title="More"
                defaultCollapsed={true}
                className="opt-pass-more"
              >
                {choices.optPasses
                  .filter((pass) => pass !== 'all')
                  .map((pass) => (
                    <Checkbox
                      key={pass}
                      label={OPT_PASS_LABELS[pass] ?? pass}
                      checked={resolved.optPasses.includes(pass)}
                      onChange={(e) =>
                        handleOptPassChange(pass, e.target.checked)
                      }
                    />
                  ))}
              </CollapsibleSection>
            )}
          </div>
        </div>
      )}
    </CollapsibleSection>
  );
};
