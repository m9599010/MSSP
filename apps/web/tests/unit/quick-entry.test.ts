import { describe, expect, it } from 'vitest';
import { applyQuickEntry, draftText, parseQuickEntry } from '../../src/domain/quick-entry';
import { validateNoteFields } from '../../src/domain/note-rules';
import { readScriptureNames, uniqueScriptureNames } from '../../src/domain/scripture-preferences';

describe('簡記解析及可攜文字', () => {
  it('解析全半形分隔符，原始簡記與片段原字完整保留', () => {
    const input = ' @壇經｜ 何期自性 |能生萬法｜補充｜第二行\n ';
    const result = applyQuickEntry({ rawNote: '', keywords: [] }, input);
    expect(result).toEqual({
      rawInput: input, sourceHint: '壇經', fragmentStart: ' 何期自性 ', fragmentEnd: '能生萬法',
      rawNote: '補充｜第二行\n ', keywords: [],
    });
    expect(draftText(result)).toContain(input);
    expect(() => validateNoteFields('citation', result, true)).not.toThrow();
  });

  it('普通片段不用典籍也可保存，任意分隔符不自動冒充典籍', () => {
    expect(parseQuickEntry('片段｜重點')).toEqual({ structured: false, fields: { rawNote: '片段｜重點' } });
    const fields = applyQuickEntry({ rawNote: '', keywords: [] }, '自製片段');
    expect(fields).toMatchObject({ rawInput: '自製片段', rawNote: '自製片段' });
    expect(() => validateNoteFields('citation', fields, true)).not.toThrow();
  });

  it('清除過時解析欄位但保留獨立編輯的詳細欄位與關鍵字', () => {
    const parsed = applyQuickEntry({ rawNote: '', keywords: ['示例'] }, '@示例｜前文｜後文');
    const edited = { ...parsed, fragmentEnd: '人工修訂的後文', sourceHint: '自選典籍' };
    const plain = applyQuickEntry(edited, '新的任意片段');
    expect(plain).toEqual({
      rawInput: '新的任意片段', rawNote: '新的任意片段', sourceHint: '自選典籍',
      fragmentEnd: '人工修訂的後文', keywords: ['示例'],
    });
    expect(plain).not.toHaveProperty('fragmentStart');
  });

  it('來源、前文或後文各自可作為實質引文線索', () => {
    expect(() => validateNoteFields('citation', { rawNote: '', sourceHint: '心經', keywords: [] }, true)).not.toThrow();
    expect(() => validateNoteFields('citation', { rawNote: '', fragmentStart: '示例', keywords: [] }, true)).not.toThrow();
    expect(() => validateNoteFields('citation', { rawNote: '', fragmentEnd: '示例', keywords: [] }, true)).not.toThrow();
    expect(() => validateNoteFields('citation', applyQuickEntry({ rawNote: '', keywords: [] }, '@｜｜'), true)).toThrow();
  });

  it('詳細重點與原始簡記可各自修訂，編輯簡記不丟失獨立重點', () => {
    const parsed = applyQuickEntry({ rawNote: '', keywords: [] }, '@示例｜前文｜後文');
    const detailed = { ...parsed, rawNote: '獨立詳細重點' };
    const next = applyQuickEntry(detailed, '後續簡記');
    expect(next.rawNote).toBe('獨立詳細重點');
    expect(next.rawInput).toBe('後續簡記');
  });

  it('典籍名稱正規化去重，明確清空常用設定保留空清單', () => {
    expect(uniqueScriptureNames([' ＡＢＣ ', 'abc', '心經', '', ' 心經'])).toEqual(['ＡＢＣ', '心經']);
    expect(readScriptureNames([], ['心經'])).toEqual([]);
    expect(readScriptureNames(undefined, ['心經'])).toEqual(['心經']);
    expect(readScriptureNames(Array.from({ length: 12 }, (_, i) => '自製' + i))).toHaveLength(8);
  });
});
