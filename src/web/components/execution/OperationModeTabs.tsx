import React from 'react';
import type { OperationMode } from '../../stores/testEditorAtom';
import './styles/OperationModeTabs.scss';

/** OperationModeTabs の Props */
export interface OperationModeTabsProps {
  /** 選択中のモード */
  mode: OperationMode;
  /** Test Editor タブを表示するか（websocket flavor のみ） */
  showTestEditor: boolean;
  onChange: (mode: OperationMode) => void;
}

/** タブの表示順とラベル */
const TABS: ReadonlyArray<{ mode: OperationMode; label: string }> = [
  { mode: 'compile', label: 'Compile' },
  { mode: 'run', label: 'Run' },
  { mode: 'test-editor', label: 'Test Editor' },
  { mode: 'sample', label: 'Sample' },
];

/** 実行パネルのモード切り替えタブ（状態を持たない） */
export const OperationModeTabs: React.FC<OperationModeTabsProps> = ({
  mode,
  showTestEditor,
  onChange,
}) => (
  <div className="operation-mode-tabs">
    {TABS.filter((tab) => tab.mode !== 'test-editor' || showTestEditor).map(
      (tab) => (
        <button
          key={tab.mode}
          className={`mode-tab ${mode === tab.mode ? 'active' : ''}`}
          onClick={() => onChange(tab.mode)}
        >
          {tab.label}
        </button>
      )
    )}
  </div>
);
