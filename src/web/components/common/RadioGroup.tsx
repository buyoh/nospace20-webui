import React from 'react';
import './styles/RadioGroup.scss';

/** ラジオボタンの選択肢 */
interface RadioOption<T extends string> {
  value: T;
  label: string;
}

/** RadioGroup コンポーネントの Props */
interface RadioGroupProps<T extends string> {
  /** グループ名（HTML name 属性） */
  name: string;
  options: readonly RadioOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * 共通ラジオボタングループコンポーネント。
 * options 配列をもとに横並びのラジオボタン UI をレンダリングする。
 */
export const RadioGroup = <T extends string>({
  name,
  options,
  value,
  onChange,
  disabled,
  className,
}: RadioGroupProps<T>) => (
  <div className={`common-radio-group${className ? ` ${className}` : ''}`}>
    {options.map((opt) => (
      <label key={opt.value}>
        <input
          type="radio"
          name={name}
          value={opt.value}
          checked={value === opt.value}
          onChange={() => onChange(opt.value)}
          disabled={disabled}
        />
        {opt.label}
      </label>
    ))}
  </div>
);
