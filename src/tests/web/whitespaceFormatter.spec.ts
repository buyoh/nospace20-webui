import { formatWhitespaceVisible } from '../../web/libs/whitespaceFormatter';

describe('formatWhitespaceVisible', () => {
  it('スペース・タブ・改行を SP / TB / LF に変換し、改行は維持する', () => {
    expect(formatWhitespaceVisible('  \t\n \t \n')).toBe(
      'SPSPTBLF\nSPTBSPLF\n'
    );
  });

  it('対象外の文字はそのまま通過させる（ex-ws 等）', () => {
    expect(formatWhitespaceVisible('abc\n')).toBe('abcLF\n');
  });
});
