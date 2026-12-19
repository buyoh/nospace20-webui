import { Express } from 'express';
import { TestFileService } from '../Services/TestFileService';
import { TestController } from '../Controllers/TestController';

/**
 * テスト管理APIのルートをExpressアプリにバインドする
 */
export function bindTestRoutes(app: Express, testDir: string): void {
  const service = new TestFileService(testDir);
  const controller = new TestController(service);

  // POST / PUT の本文は JSON のみ受け付ける
  app.use('/api/tests', (req, res, next) => {
    if (!req.headers['content-type']?.includes('application/json')) {
      if (req.method === 'POST' || req.method === 'PUT') {
        res
          .status(400)
          .json({ error: 'Content-Type must be application/json' });
        return;
      }
    }
    next();
  });

  app.get('/api/tests', (req, res) => controller.handleGetTree(req, res));

  app.get('/api/tests/*', (req, res) => controller.handleGetTestCase(req, res));

  app.put('/api/tests/*', (req, res) =>
    controller.handleUpdateTestCase(req, res)
  );

  app.post('/api/tests', (req, res) =>
    controller.handleCreateTestCase(req, res)
  );
}
