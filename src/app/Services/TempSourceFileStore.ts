import { join } from 'path';

/** ファイルシステム操作の抽象 */
export interface FileSystem {
  existsSync(path: string): boolean;
  writeFileSync(path: string, data: string, encoding?: string): void;
  unlinkSync(path: string): void;
  mkdirSync(path: string, options?: { recursive: boolean }): void;
}

/** 一時ファイルを置く既定のディレクトリ */
export const DEFAULT_TEMP_DIR = './tmp';

/** 実行するソースコードを一時ファイルとして書き出し、後始末するストア */
export class TempSourceFileStore {
  constructor(
    private readonly fs: FileSystem,
    private readonly dir: string = DEFAULT_TEMP_DIR
  ) {}

  /**
   * ソースを書き出し、そのパスを返す。
   * @param ext ファイルの拡張子（`.ns` / `.ws`）
   * @throws 書き込みに失敗した場合
   */
  write(sessionId: string, code: string, ext: string): string {
    const path = join(this.dir, `nospace-${sessionId}${ext}`);
    if (!this.fs.existsSync(this.dir)) {
      this.fs.mkdirSync(this.dir, { recursive: true });
    }
    this.fs.writeFileSync(path, code, 'utf8');
    return path;
  }

  /** 一時ファイルを削除する。失敗はログに残して無視する（後始末で例外を投げない） */
  remove(path: string): void {
    try {
      if (this.fs.existsSync(path)) {
        this.fs.unlinkSync(path);
      }
    } catch (error) {
      console.error(`Failed to delete temp file ${path}:`, error);
    }
  }
}
