import { useEffect } from 'react';

/**
 * テストの選択が変わったら、そのテストケースを読み込むフック（作成モード中は読み込まない）。
 * 選択が素早く切り替わったとき、古い読み込みの結果が反映されないよう cleanup で中断する
 */
export function useSelectedTestCaseLoader(
  selectedPath: string | null,
  isCreateMode: boolean,
  loadTestCase: (path: string, signal: AbortSignal) => Promise<unknown>
): void {
  useEffect(() => {
    if (!selectedPath || isCreateMode) return;
    const controller = new AbortController();
    void loadTestCase(selectedPath, controller.signal);
    return () => controller.abort();
    // loadTestCase は描画のたびに作り直されるため、依存に含めない（選択の変化でのみ読み込む）
  }, [selectedPath, isCreateMode]);
}
