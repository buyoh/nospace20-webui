import React from 'react';
import type { TestTreeNode as TestTreeNodeData } from '../../../interfaces/TestTypes';
import { TestTreeNode } from './TestTreeNode';
import { Button } from '../common/Button';
import './styles/TestListPanel.scss';

/** TestListPanel のプロパティ */
export interface TestListPanelProps {
  tree: TestTreeNodeData[];
  selectedPath: string | null;
  isLoading: boolean;
  error: string | null;
  onSelect: (path: string) => void;
  onCreateNew: () => void;
}

/**
 * テスト一覧パネル（テストツリーの表示と選択・新規作成の操作）
 */
export const TestListPanel: React.FC<TestListPanelProps> = ({
  tree,
  selectedPath,
  isLoading,
  error,
  onSelect,
  onCreateNew,
}) => {
  if (isLoading) {
    return (
      <div className="test-list-panel">
        <div className="test-list-loading">Loading...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="test-list-panel">
        <div className="test-list-error">Error: {error}</div>
      </div>
    );
  }

  return (
    <div className="test-list-panel">
      <div className="test-list-header">
        <Button variant="accent" className="btn-new-test" onClick={onCreateNew}>
          + New Test
        </Button>
      </div>
      <div className="test-list-tree">
        {tree.length === 0 ? (
          <div className="test-list-empty">No tests found</div>
        ) : (
          tree.map((node) => (
            <TestTreeNode
              key={node.path}
              node={node}
              selectedPath={selectedPath}
              onSelect={onSelect}
              depth={0}
            />
          ))
        )}
      </div>
    </div>
  );
};
