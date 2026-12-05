import React from 'react';
import type { ExecutionOptions as ExecutionOptionsValue } from '../../../interfaces/NospaceTypes';
import { CollapsibleSection } from '../common/CollapsibleSection';
import { Select } from '../common/Select';
import { TextInput } from '../common/TextInput';
import { Checkbox } from '../common/Checkbox';
import {
  MAX_MEMORY_CELLS,
  clampMaxMemoryCells,
} from '../../libs/executionLimits';
import './styles/ExecutionOptions.scss';

/** ExecutionOptions に表示する項目（常に表示する項目は含まない） */
export interface ExecutionOptionsVisibility {
  /** Input Mode */
  inputMode: boolean;
  /** Step Budget / Max Total Steps */
  stepLimits: boolean;
}

/** ExecutionOptions の Props */
export interface ExecutionOptionsProps {
  /** 現在の設定値 */
  options: ExecutionOptionsValue;
  /** 設定値の変更を通知する */
  onChange: (next: ExecutionOptionsValue) => void;
  /** 表示する項目。backend の対応機能と、呼び出し元のタブで効果があるかから、コンテナが決める */
  visibility: ExecutionOptionsVisibility;
}

/**
 * 実行オプション設定コンポーネント。
 * visibility で指定された項目と、両 flavor 共通の項目を表示する。
 */
export const ExecutionOptions: React.FC<ExecutionOptionsProps> = ({
  options,
  onChange: setOptions,
  visibility,
}) => {
  return (
    <CollapsibleSection title="Execution Options" className="execution-options">
      {/* Debug trace — 両 flavor で利用可能 */}
      <div className="option-group">
        <Checkbox
          label="Debug trace (--debug)"
          checked={options.debug}
          onChange={(e) => setOptions({ ...options, debug: e.target.checked })}
        />
      </div>

      {/* Strict heap — 両 flavor で利用可能 */}
      <div className="option-group">
        <Checkbox
          label="Strict heap (--strict-heap)"
          checked={options.strictHeap}
          onChange={(e) =>
            setOptions({ ...options, strictHeap: e.target.checked })
          }
        />
      </div>

      {/* Randomize heap — 両 flavor で利用可能（strict heap が優先される） */}
      <div className="option-group">
        <Checkbox
          label="Randomize heap (--randomize-heap)"
          checked={options.randomizeHeap}
          onChange={(e) =>
            setOptions({ ...options, randomizeHeap: e.target.checked })
          }
        />
      </div>

      {/* Max Memory Cells — 両 flavor で利用可能（0 は無制限） */}
      <div className="option-group">
        <label>
          <span>Max Memory Cells (0 = unlimited):</span>
          <TextInput
            type="number"
            min={0}
            max={MAX_MEMORY_CELLS}
            value={options.maxMemoryCells}
            onChange={(e) => {
              // BUG FIX: 入力を空にすると Number('') === 0 となり、意図せず「無制限」になっていた。
              // 解決策として、空・非数の入力は無視し、許容範囲に収めた値だけを反映する。
              if (e.target.value.trim() === '') return;
              const value = Number(e.target.value);
              if (!Number.isFinite(value)) return;
              setOptions({
                ...options,
                maxMemoryCells: clampMaxMemoryCells(value),
              });
            }}
          />
        </label>
      </div>

      {/* Input Mode — 対話入力に対応し、かつ入力モードに効果がある場合のみ */}
      {visibility.inputMode && (
        <div className="option-group">
          <label>
            <span>Input Mode:</span>
            <Select
              value={options.inputMode}
              onChange={(e) =>
                setOptions({
                  ...options,
                  inputMode: e.target.value as 'batch' | 'interactive',
                })
              }
            >
              <option value="batch">Batch</option>
              <option value="interactive">Interactive</option>
            </Select>
          </label>
        </div>
      )}

      {/* Step Budget — ステップ数の制限に対応する backend のみ */}
      {visibility.stepLimits && (
        <div className="option-group">
          <label>
            <span>Step Budget:</span>
            <TextInput
              type="number"
              min={100}
              max={1000000}
              value={options.stepBudget}
              onChange={(e) =>
                setOptions({ ...options, stepBudget: Number(e.target.value) })
              }
            />
          </label>
        </div>
      )}

      {/* Max Total Steps — ステップ数の制限に対応する backend のみ */}
      {visibility.stepLimits && (
        <div className="option-group">
          <label>
            <span>Max Total Steps:</span>
            <TextInput
              type="number"
              min={1000}
              max={10000000000}
              value={options.maxTotalSteps}
              onChange={(e) =>
                setOptions({
                  ...options,
                  maxTotalSteps: Number(e.target.value),
                })
              }
            />
          </label>
        </div>
      )}
    </CollapsibleSection>
  );
};
