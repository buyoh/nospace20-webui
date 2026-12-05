import React from 'react';
import { TestCaseEditForm } from './TestCaseEditForm';
import { TestCaseCreateForm } from './TestCaseCreateForm';
import { TestEditorErrorBanner } from './TestEditorErrorBanner';
import './styles/TestEditorPanel.scss';

/** 編集中のテストケース */
export interface EditingTestCase {
  path: string;
  source: string;
  check: string | null;
}

/** 新規作成フォームの入力 */
export interface TestCaseCreateParams {
  category: string;
  fileName: string;
  source: string;
  check: string;
}

/** TestEditorPanel の Props */
export interface TestEditorPanelProps {
  testCase: EditingTestCase | null;
  isDirty: boolean;
  isSaving: boolean;
  isCreateMode: boolean;
  error: string | null;
  /** 新規作成時に選べるカテゴリ */
  categories: string[];
  onCheckChange: (check: string) => void;
  onSave: () => void;
  onCreate: (params: TestCaseCreateParams) => void;
  onCancelCreate: () => void;
  onDismissError: () => void;
}

/**
 * テストケース編集パネル。作成モードでは新規作成フォーム、それ以外では選択中のテストの編集フォームを表示する
 */
export const TestEditorPanel: React.FC<TestEditorPanelProps> = ({
  testCase,
  isDirty,
  isSaving,
  isCreateMode,
  error,
  categories,
  onCheckChange,
  onSave,
  onCreate,
  onCancelCreate,
  onDismissError,
}) => {
  const errorBanner = error ? (
    <TestEditorErrorBanner message={error} onDismiss={onDismissError} />
  ) : null;

  if (isCreateMode) {
    return (
      <>
        {errorBanner}
        <TestCaseCreateForm
          categories={categories}
          source={testCase?.source || ''}
          onSubmit={onCreate}
          onCancel={onCancelCreate}
          isSaving={isSaving}
        />
      </>
    );
  }

  if (!testCase) {
    return (
      <div className="test-editor-panel">
        {errorBanner}
        <div className="test-editor-empty">Select a test case to edit</div>
      </div>
    );
  }

  return (
    <>
      {errorBanner}
      <TestCaseEditForm
        key={testCase.path}
        testCase={testCase}
        isDirty={isDirty}
        isSaving={isSaving}
        onCheckChange={onCheckChange}
        onSave={onSave}
      />
    </>
  );
};
