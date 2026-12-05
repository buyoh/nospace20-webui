import { Request, Response } from 'express';
import { TestFileService } from '../Services/TestFileService';
import {
  InvalidTestRequestError,
  TestFileConflictError,
  TestFileNotFoundError,
  TestPathOutsideError,
} from '../Services/TestFileErrors';
import type {
  TestTreeResponse,
  TestCaseUpdateRequest,
  TestCaseUpdateResponse,
  TestCaseCreateRequest,
  TestCaseCreateResponse,
} from '../../interfaces/TestTypes';

/**
 * テスト管理APIのコントローラー
 */
export class TestController {
  constructor(private readonly service: TestFileService) {}

  /**
   * GET /api/tests
   * テストツリーを返す
   */
  async handleGetTree(req: Request, res: Response): Promise<void> {
    try {
      const tree = await this.service.getTree();
      const response: TestTreeResponse = { tree };
      res.status(200).json(response);
    } catch (error) {
      this.respondError(res, error, 'handleGetTree');
    }
  }

  /**
   * GET /api/tests/:path(*)
   * テストケースの詳細を返す
   */
  async handleGetTestCase(req: Request, res: Response): Promise<void> {
    try {
      const path = req.params[0]; // Express wildcard capture
      if (!path) {
        res.status(400).json({ error: 'Path is required' });
        return;
      }

      const testCase = await this.service.getTestCase(path);
      res.status(200).json(testCase);
    } catch (error) {
      this.respondError(res, error, 'handleGetTestCase');
    }
  }

  /**
   * PUT /api/tests/:path(*)
   * テストケースを更新する
   */
  async handleUpdateTestCase(req: Request, res: Response): Promise<void> {
    try {
      const path = req.params[0]; // Express wildcard capture
      if (!path) {
        res.status(400).json({ error: 'Path is required' });
        return;
      }

      const data: TestCaseUpdateRequest = req.body;
      if (!data.source) {
        res.status(400).json({ error: 'Source is required' });
        return;
      }

      await this.service.updateTestCase(path, data);
      const response: TestCaseUpdateResponse = { success: true };
      res.status(200).json(response);
    } catch (error) {
      this.respondError(res, error, 'handleUpdateTestCase');
    }
  }

  /**
   * POST /api/tests
   * 新しいテストケースを作成する
   */
  async handleCreateTestCase(req: Request, res: Response): Promise<void> {
    try {
      const data: TestCaseCreateRequest = req.body;
      if (!data.path || !data.source) {
        res.status(400).json({ error: 'Path and source are required' });
        return;
      }

      await this.service.createTestCase(data);
      const response: TestCaseCreateResponse = { success: true };
      res.status(201).json(response);
    } catch (error) {
      this.respondError(res, error, 'handleCreateTestCase');
    }
  }

  /**
   * サービスのエラーを HTTP レスポンスに変換する。想定外のエラーは記録して 500 を返す。
   *
   * BUG FIX: 以前はエラーメッセージの文字列（'not found' / 'traversal' / 'Invalid ' など）で
   * ステータスを判定していた。サービス側の文言を変えると判定が黙って壊れ、また fs の例外など
   * サービスの外から来たエラーの文言がたまたま一致すると、内部エラーなのに 400 / 404 として
   * 詳細を返していた。
   * 解決策として、TestFileService が投げるエラークラス（TestFileErrors）を instanceof で判定し、
   * それ以外は文言にかかわらず 500 にする。
   */
  private respondError(res: Response, error: unknown, context: string): void {
    if (error instanceof TestFileNotFoundError) {
      res.status(404).json({ error: error.message });
    } else if (error instanceof TestFileConflictError) {
      res.status(409).json({ error: error.message });
    } else if (error instanceof TestPathOutsideError) {
      res.status(400).json({ error: 'Invalid path' });
    } else if (error instanceof InvalidTestRequestError) {
      // 入力の形式エラー（型・パスの深さなど）。原因を呼び出し元に伝える
      res.status(400).json({ error: error.message });
    } else {
      console.error(`Error in ${context}:`, error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
}
