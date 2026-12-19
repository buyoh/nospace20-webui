import React, { useMemo } from 'react';
import type {
  CompileOutput,
  WhitespaceDisplayMode,
} from '../../stores/compileOutputAtom';
import {
  formatWhitespaceVisible,
  isWhitespaceTarget,
} from '../../libs/whitespaceFormatter';
import { CollapsibleSection } from '../common/CollapsibleSection';
import './styles/CompileOutputPanel.scss';

/** コンパイル中間出力パネルの Props */
interface CompileOutputPanelProps {
  compileOutput: CompileOutput | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  /** Whitespace 出力の表示モード */
  displayMode: WhitespaceDisplayMode;
  onDisplayModeChange: (mode: WhitespaceDisplayMode) => void;
}

/**
 * コンパイル中間出力パネル。
 * ws / ex-ws ターゲット時は可視文字表示モード切り替えを提供する。
 * 画面幅の都合上、折りたたみ可能。
 */
export const CompileOutputPanel: React.FC<CompileOutputPanelProps> = ({
  compileOutput,
  collapsed,
  onToggleCollapse,
  displayMode,
  onDisplayModeChange,
}) => {
  const showDisplayToggle =
    compileOutput !== null && isWhitespaceTarget(compileOutput.target);

  // 表示テキストを生成（可視モード時は SP/TB/LF に変換）
  const displayText = useMemo(() => {
    if (!compileOutput) return '';
    if (showDisplayToggle && displayMode === 'visible') {
      return formatWhitespaceVisible(compileOutput.output);
    }
    return compileOutput.output;
  }, [compileOutput, displayMode, showDisplayToggle]);

  return (
    <CollapsibleSection
      title="Compiled Output"
      className="compile-output-panel"
      collapsed={collapsed}
      onToggleCollapse={onToggleCollapse}
      headerActions={
        <>
          {showDisplayToggle && (
            <div className="display-mode-toggle">
              <button
                className={`btn-mode${displayMode === 'raw' ? ' active' : ''}`}
                onClick={() => onDisplayModeChange('raw')}
                title="通常表示（そのまま）"
              >
                Raw
              </button>
              <button
                className={`btn-mode${displayMode === 'visible' ? ' active' : ''}`}
                onClick={() => onDisplayModeChange('visible')}
                title="可視文字表示（SP/TB/LF）"
              >
                SP TB LF
              </button>
            </div>
          )}
        </>
      }
    >
      <div className="compile-output-content">
        {compileOutput ? (
          <textarea
            className="compile-output-textarea"
            readOnly
            value={displayText}
          />
        ) : (
          <div className="compile-output-empty">No compiled output yet</div>
        )}
      </div>
    </CollapsibleSection>
  );
};
