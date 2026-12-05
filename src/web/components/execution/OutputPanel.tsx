import React, { useRef, useEffect } from 'react';
import type { OutputEntry } from '../../../interfaces/NospaceTypes';
import { Button } from '../common/Button';
import './styles/OutputPanel.scss';

/** 出力パネル（stdout/stderr 表示）の Props */
export interface OutputPanelProps {
  /** 表示する出力 */
  entries: OutputEntry[];
  onClear: () => void;
}

/** 実行の出力（stdout / stderr / 入力のエコー / システムメッセージ）を表示するパネル */
export const OutputPanel: React.FC<OutputPanelProps> = ({
  entries,
  onClear,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new output arrives
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [entries]);

  return (
    <div className="output-panel">
      <div className="output-panel-header">
        <h3>Output</h3>
        <Button
          variant="outline"
          size="sm"
          onClick={onClear}
          className="btn-clear"
        >
          Clear
        </Button>
      </div>
      <div ref={containerRef} className="output-panel-content">
        {entries.length === 0 ? (
          <div className="output-empty">No output yet</div>
        ) : (
          entries.map((entry, index) => (
            <div key={index} className={`output-entry output-${entry.type}`}>
              {entry.data}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
