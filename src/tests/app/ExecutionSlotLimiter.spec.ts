import { ExecutionSlotLimiter } from '../../app/Services/ExecutionSlotLimiter';

describe('ExecutionSlotLimiter', () => {
  it('解放関数を複数回呼んでも二重に解放されない', () => {
    const limiter = new ExecutionSlotLimiter(1);
    const release = limiter.tryAcquire()!;

    release();
    release();

    expect(limiter.tryAcquire()).not.toBeNull();
    expect(limiter.tryAcquire()).toBeNull();
  });
});
