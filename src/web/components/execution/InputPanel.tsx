import React, { useState } from 'react';
import type { InputMode } from '../../../interfaces/NospaceTypes';
import { Button } from '../common/Button';
import { TextInput } from '../common/TextInput';
import { Textarea } from '../common/Textarea';
import './styles/InputPanel.scss';

/** 入力パネル（バッチ/インタラクティブ入力）の Props */
export interface InputPanelProps {
  /** 表示する入力モード（backend の対応と実行の種類から、コンテナが決めた実効値） */
  inputMode: InputMode;
  isRunning: boolean;
  /** 対話入力を送信する（出力へのエコーは送信側が行う） */
  onSendStdin: (data: string) => void;
  batchInput?: string;
  onBatchInputChange?: (value: string) => void;
}

/** 実行への入力パネル。batch では実行前に渡す入力、interactive では実行中に 1 行ずつ送る入力を扱う */
export const InputPanel: React.FC<InputPanelProps> = ({
  inputMode,
  isRunning,
  onSendStdin,
  batchInput = '',
  onBatchInputChange,
}) => {
  const [interactiveInput, setInteractiveInput] = useState('');

  const handleInteractiveSend = () => {
    // ボタンの有効条件と一致させる
    if (!interactiveInput.trim() || !isRunning) return;
    onSendStdin(interactiveInput);
    setInteractiveInput('');
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleInteractiveSend();
    }
  };

  if (inputMode === 'interactive') {
    return (
      <div className="input-panel">
        <h3>Interactive Input</h3>
        <div className="interactive-input-group">
          <TextInput
            type="text"
            value={interactiveInput}
            onChange={(e) => setInteractiveInput(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Type input and press Enter..."
            disabled={!isRunning}
            className="interactive-input"
          />
          <Button
            variant="primary"
            onClick={handleInteractiveSend}
            disabled={!isRunning || !interactiveInput.trim()}
            className="btn-send"
          >
            Send
          </Button>
        </div>
      </div>
    );
  }

  // Batch mode
  return (
    <div className="input-panel">
      <h3>Batch Input</h3>
      <Textarea
        value={batchInput}
        onChange={(e) => onBatchInputChange?.(e.target.value)}
        placeholder="Enter all input data here (before running)..."
        className="batch-input"
      />
    </div>
  );
};
