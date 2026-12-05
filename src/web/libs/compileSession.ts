import type {
  CompileTarget,
  ExecutionStatus,
} from '../../interfaces/NospaceTypes';

/** コンパイル結果 */
export type CompileResult = 'success' | 'error';

/**
 * 実行中のコンパイルセッションを追跡し、backend のイベントからコンパイルの完了と成否を判定する。
 * コンパイル中かどうか・出力先ターゲット・構造化エラーの有無を 1 か所で管理する。
 *
 * backend のイベントコールバック（effect 内のクロージャ）から同期的に読み書きするため、
 * React の state ではなくプレーンなクラスとし、useRef で保持する。
 */
export class CompileSessionTracker {
  private active: { target: CompileTarget; hadError: boolean } | null = null;

  /** コンパイルを開始する */
  begin(target: CompileTarget): void {
    this.active = { target, hadError: false };
  }

  /** コンパイル中ならそのターゲット、そうでなければ null（stdout の振り分けに使う） */
  get target(): CompileTarget | null {
    return this.active?.target ?? null;
  }

  /**
   * 構造化エラーを受け取ったことを記録する。コンパイル中でなければ無視する
   * （WASM は実行時のエラーも onCompileErrors で通知するため。WasmExecutionBackend の handleWasmError）
   */
  recordErrors(count: number): void {
    if (this.active && count > 0) {
      this.active.hadError = true;
    }
  }

  /**
   * status 通知を受け取る。コンパイル中に非 compiling の status を受け取ったら
   * セッションを終了し、結果を返す。それ以外は null を返す。
   * 構造化エラーがなくても error / killed（切断・サーバエラー等）で終わった場合は失敗とする
   */
  handleStatus(status: ExecutionStatus): CompileResult | null {
    if (this.active === null || status === 'compiling') return null;
    const failed =
      this.active.hadError || status === 'error' || status === 'killed';
    this.active = null;
    return failed ? 'error' : 'success';
  }

  /** 結果を出さずにセッションを破棄する（開始失敗・flavor 切替・コンパイル済みコードの実行開始時） */
  abort(): void {
    this.active = null;
  }
}
