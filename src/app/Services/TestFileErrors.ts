/**
 * テストファイル操作の失敗（利用者の入力・状態に起因し、500 にしないもの）の基底クラス。
 * Controller はこのクラス階層を instanceof で判定して HTTP ステータスを決める。
 */
export abstract class TestFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** 対象のテストケースが存在しない（404） */
export class TestFileNotFoundError extends TestFileError {}

/** 作成しようとしたテストケースが既に存在する（409） */
export class TestFileConflictError extends TestFileError {}

/**
 * パスがテストディレクトリの外を指す（絶対パス・`..`・シンボリックリンク経由）（400）。
 * 攻撃の手がかりを与えないよう、レスポンスには詳細を含めない
 */
export class TestPathOutsideError extends TestFileError {}

/** 入力の形式が不正（型・空のセグメント・深すぎるパスなど）（400）。メッセージをそのまま返す */
export class InvalidTestRequestError extends TestFileError {}
