import React, { useRef, useEffect } from 'react';
import { useAtomValue } from 'jotai';
import { outputEntriesAtom } from '../../stores/executionAtom';
import { Button } from '../common/Button';
import './styles/OutputPanel.scss';

/** 出力パネル（stdout/stderr 表示）の Props */
export interface OutputPanelProps {
  onClear: () => void;
}

export const OutputPanel: React.FC<OutputPanelProps> = ({ onClear }) => {
  const outputEntries = useAtomValue(outputEntriesAtom);
  const containerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new output arrives
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [outputEntries]);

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
        {outputEntries.length === 0 ? (
          <div className="output-empty">No output yet</div>
        ) : (
          outputEntries.map((entry, index) => (
            <div key={index} className={`output-entry output-${entry.type}`}>
              {entry.data}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
