import { useCallback, useEffect, useRef } from 'react';
import type { Flavor } from '../stores/flavorAtom';
import type { CompileOutput, CompileStatus } from '../stores/compileOutputAtom';

/** useCompileAndRun の引数 */
export interface UseCompileAndRunParams {
  flavor: Flavor;
  compileStatus: CompileStatus;
  compileOutput: CompileOutput | null;
  /** 終了したコンパイルの回数。値が変わったら、待機しているコンパイルが終わったとみなす */
  compileCompletionCount: number;
  /** コンパイルを開始する。開始したら true */
  handleCompile: () => boolean;
  handleRunCompileOutput: (code: string, stdinData?: string) => void;
}

/**
 * Compile/Run: コンパイルが ws ターゲットで成功したら、続けてコンパイル結果を実行するフック。
 *
 * コンパイルの終了は compileCompletionCount の変化で検出する。待機の設定時に描画時点の回数を記録し、
 * それと異なる回数で描画されたら終了とみなす。WASM の compile() は完了通知まで同期的に行うため、
 * handleCompile() の中で回数が増えるが、記録するのは描画時点（増える前）の値なので検出できる。
 */
export function useCompileAndRun({
  flavor,
  compileStatus,
  compileOutput,
  compileCompletionCount,
  handleCompile,
  handleRunCompileOutput,
}: UseCompileAndRunParams): { compileAndRun: (batchInput: string) => void } {
  /**
   * コンパイル完了後に自動実行するための入力と、待機を始めた描画時点のコンパイル終了回数。
   * null は待機中でないことを示す
   */
  const pendingRef = useRef<{
    batchInput: string;
    completionCount: number;
  } | null>(null);

  const compileAndRun = useCallback(
    (batchInput: string) => {
      // BUG FIX: 以前は handleCompile() の前に待機を設定しており、コンパイルが開始されなかった
      // （backend 未準備・実行中）場合に待機が残っていた。解決策として、開始された場合のみ待機する。
      if (handleCompile()) {
        pendingRef.current = {
          batchInput,
          completionCount: compileCompletionCount,
        };
      }
    },
    [handleCompile, compileCompletionCount]
  );

  useEffect(() => {
    const pending = pendingRef.current;
    // BUG FIX: 以前はコンパイルの終了を compileStatus / compileOutput の変化で検出していた。
    // 同期的に完了するコンパイルが続けて失敗すると、描画上は error → error で変化せず effect が動かないため、
    // 待機が残り、後で Compile だけを押したときに自動実行されていた。
    // 解決策として、終了したコンパイルの回数（出来事）で検出する。
    if (pending === null || compileCompletionCount === pending.completionCount)
      return;
    // BUG FIX: 以前は ws ターゲットで成功した場合とエラーの場合だけ待機をクリアしており、
    // ws 以外のターゲットで成功すると待機が残り、後で Compile だけを押したときに自動実行されていた。
    // 解決策として、コンパイルが終わったら結果を問わず待機を破棄する。
    pendingRef.current = null;
    if (compileStatus === 'success' && compileOutput?.target === 'ws') {
      handleRunCompileOutput(compileOutput.output, pending.batchInput);
    }
  }, [
    compileCompletionCount,
    compileStatus,
    compileOutput,
    handleRunCompileOutput,
  ]);

  // flavor が変わると backend が作り直されるため、旧 backend のコンパイルを待っていた自動実行を破棄する
  // （残ると、次の ws コンパイル成功時に意図しない自動実行が起きる）
  useEffect(() => {
    pendingRef.current = null;
  }, [flavor]);

  return { compileAndRun };
}
