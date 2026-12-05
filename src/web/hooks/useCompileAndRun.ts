import { useCallback, useEffect, useRef } from 'react';
import type { Flavor } from '../stores/flavorAtom';
import type { CompileOutput, CompileStatus } from '../stores/compileOutputAtom';

/** useCompileAndRun の引数 */
export interface UseCompileAndRunParams {
  flavor: Flavor;
  compileStatus: CompileStatus;
  compileOutput: CompileOutput | null;
  /** コンパイルを開始する。開始したら true */
  handleCompile: () => boolean;
  handleRunCompileOutput: (code: string, stdinData?: string) => void;
}

/**
 * Compile/Run: コンパイルが ws ターゲットで成功したら、続けてコンパイル結果を実行するフック。
 *
 * 前提:
 * - WASM の compile() は完了通知まで同期的に行うため、handleCompile() の中で compileStatus が
 *   null → success と変わり、待機の設定はその後になる。React 18 はイベントハンドラ内の更新を
 *   まとめて描画するため、effect が動く時点では待機は設定済みである
 * - 前回も成功していた場合、compileStatus は描画上 success → success で変化しない。
 *   この場合 effect は compileOutput（毎回新しいオブジェクト）の変化で再実行される
 */
export function useCompileAndRun({
  flavor,
  compileStatus,
  compileOutput,
  handleCompile,
  handleRunCompileOutput,
}: UseCompileAndRunParams): { compileAndRun: (batchInput: string) => void } {
  /** コンパイル完了後に自動実行するための入力。null は待機中でないことを示す */
  const pendingRef = useRef<{ batchInput: string } | null>(null);

  const compileAndRun = useCallback(
    (batchInput: string) => {
      // BUG FIX: 以前は handleCompile() の前に待機を設定しており、コンパイルが開始されなかった
      // （backend 未準備・実行中）場合に待機が残っていた。解決策として、開始された場合のみ待機する。
      if (handleCompile()) pendingRef.current = { batchInput };
    },
    [handleCompile]
  );

  useEffect(() => {
    const pending = pendingRef.current;
    if (pending === null || compileStatus === null) return;
    // BUG FIX: 以前は ws ターゲットで成功した場合とエラーの場合だけ待機をクリアしており、
    // ws 以外のターゲットで成功すると待機が残り、後で Compile だけを押したときに自動実行されていた。
    // 解決策として、コンパイルが終わったら結果を問わず待機を破棄する。
    pendingRef.current = null;
    if (compileStatus === 'success' && compileOutput?.target === 'ws') {
      handleRunCompileOutput(compileOutput.output, pending.batchInput);
    }
  }, [compileStatus, compileOutput, handleRunCompileOutput]);

  // flavor が変わると backend が作り直されるため、旧 backend のコンパイルを待っていた自動実行を破棄する
  // （残ると、次の ws コンパイル成功時に意図しない自動実行が起きる）
  useEffect(() => {
    pendingRef.current = null;
  }, [flavor]);

  return { compileAndRun };
}
