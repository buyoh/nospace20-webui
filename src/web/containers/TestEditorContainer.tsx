import React, { useEffect } from 'react';
import { useTestEditor } from '../hooks/useTestEditor';
import { useTestTree } from '../hooks/useTestTree';
import { useSelectedTestCaseLoader } from '../hooks/useSelectedTestCaseLoader';
import { TestListPanel } from '../components/test-editor/TestListPanel';
import {
  TestEditorPanel,
  type TestCaseCreateParams,
} from '../components/test-editor/TestEditorPanel';
import type { TestTreeNode } from '../../interfaces/TestTypes';
import './styles/TestEditorContainer.scss';

/** テストツリーからカテゴリ（ディレクトリのパス）の一覧を抽出する */
function extractCategories(nodes: TestTreeNode[], prefix = ''): string[] {
  const categories: string[] = [];
  for (const node of nodes) {
    if (node.type === 'directory') {
      const path = prefix ? `${prefix}/${node.name}` : node.name;
      categories.push(path);
      if (node.children) {
        categories.push(...extractCategories(node.children, path));
      }
    }
  }
  return categories;
}

/**
 * テスト編集モード全体を統括するコンテナ。
 * テストツリーと編集中のテストケースの状態（useTestTree / useTestEditor）を持ち、
 * 一覧・編集パネルに props で渡す。
 */
export const TestEditorContainer: React.FC = () => {
  const testTree = useTestTree();
  const editor = useTestEditor();
  const { loadTree, selectedPath } = testTree;

  // マウント時にテストツリーを読み込む
  useEffect(() => {
    void loadTree();
  }, []);

  useSelectedTestCaseLoader(
    selectedPath,
    editor.isCreateMode,
    editor.loadTestCase
  );

  const handleSave = async () => {
    // 失敗時は useTestEditor がエラーを表示用 atom に設定する
    if (await editor.save()) {
      // Reload tree to reflect hasCheck changes
      await loadTree();
    }
  };

  const handleCreate = async (params: TestCaseCreateParams) => {
    // 成功時は作成したテストが選択され、読み込まれる
    if (await editor.create(params)) {
      // Reload tree to reflect the new test
      await loadTree();
    }
  };

  return (
    <div className="test-editor-container">
      <div className="test-editor-list">
        <TestListPanel
          tree={testTree.tree}
          selectedPath={selectedPath}
          isLoading={testTree.isLoading}
          error={testTree.error}
          onSelect={testTree.selectTest}
          onCreateNew={editor.startCreate}
        />
      </div>
      <div className="test-editor-panel-wrapper">
        <TestEditorPanel
          testCase={editor.testCase}
          isDirty={editor.isDirty}
          isSaving={editor.isSaving}
          isCreateMode={editor.isCreateMode}
          error={editor.error}
          categories={
            editor.isCreateMode ? extractCategories(testTree.tree) : []
          }
          onCheckChange={editor.updateCheck}
          onSave={handleSave}
          onCreate={handleCreate}
          onCancelCreate={editor.cancelCreate}
          onDismissError={editor.clearError}
        />
      </div>
    </div>
  );
};
