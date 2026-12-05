import { CompileSessionTracker } from '../../web/libs/compileSession';

describe('CompileSessionTracker', () => {
  it('開始前はターゲットを持たない', () => {
    const tracker = new CompileSessionTracker();
    expect(tracker.target).toBeNull();
  });

  it('begin でターゲットを持ち、compiling の間は結果を返さない', () => {
    const tracker = new CompileSessionTracker();
    tracker.begin('mnemonic');

    expect(tracker.target).toBe('mnemonic');
    expect(tracker.handleStatus('compiling')).toBeNull();
    expect(tracker.target).toBe('mnemonic');
  });

  it('構造化エラーなしで finished になると success で終了する', () => {
    const tracker = new CompileSessionTracker();
    tracker.begin('ws');

    expect(tracker.handleStatus('finished')).toBe('success');
    expect(tracker.target).toBeNull();
  });

  it('構造化エラーを受け取っていれば finished でも error になる', () => {
    const tracker = new CompileSessionTracker();
    tracker.begin('ws');
    tracker.recordErrors(2);

    expect(tracker.handleStatus('finished')).toBe('error');
  });

  it('エラー件数 0 の通知では失敗にしない', () => {
    const tracker = new CompileSessionTracker();
    tracker.begin('ws');
    tracker.recordErrors(0);

    expect(tracker.handleStatus('finished')).toBe('success');
  });

  it.each(['error', 'killed'] as const)(
    '構造化エラーがなくても %s で終わると error になる',
    (status) => {
      const tracker = new CompileSessionTracker();
      tracker.begin('ws');

      expect(tracker.handleStatus(status)).toBe('error');
    }
  );

  it('abort 後の status は無視する', () => {
    const tracker = new CompileSessionTracker();
    tracker.begin('ws');
    tracker.abort();

    expect(tracker.target).toBeNull();
    expect(tracker.handleStatus('finished')).toBeNull();
  });

  it('コンパイル中でなければ status を無視する（2 回目の終了通知も無視する）', () => {
    const tracker = new CompileSessionTracker();
    expect(tracker.handleStatus('running')).toBeNull();
    expect(tracker.handleStatus('finished')).toBeNull();

    tracker.begin('ws');
    expect(tracker.handleStatus('finished')).toBe('success');
    expect(tracker.handleStatus('error')).toBeNull();
  });

  it('コンパイル中でないときの recordErrors は次のコンパイルに影響しない', () => {
    // WASM は実行時のエラーも onCompileErrors で通知する
    const tracker = new CompileSessionTracker();
    tracker.recordErrors(1);
    tracker.begin('ws');

    expect(tracker.handleStatus('finished')).toBe('success');
  });

  it('前回のエラーは次の begin で持ち越さない', () => {
    const tracker = new CompileSessionTracker();
    tracker.begin('ws');
    tracker.recordErrors(1);
    expect(tracker.handleStatus('finished')).toBe('error');

    tracker.begin('ws');
    expect(tracker.handleStatus('finished')).toBe('success');
  });
});
