import { describe, expect, it } from 'vitest';
import type { ClassNote, NoteFields } from '../../src/domain/entities';
import { copyNoteFields, editedSearchStatus, sameNoteContent, validateLocalDate, validateNoteFields } from '../../src/domain/note-rules';

const fields: NoteFields = { rawNote: '  自製測試線索。  ', keywords: ['示例'], rawInput: '@示例｜測試' };

describe('課堂筆記純規則', () => {
  it('接受單一片段、典籍名稱或關鍵字，草稿可空白', () => {
    expect(() => validateNoteFields('citation', { rawNote: '', keywords: [], fragmentStart: '何期自性' }, true)).not.toThrow();
    expect(() => validateNoteFields('citation', { rawNote: '', keywords: [], sourceHint: '示例典籍' }, true)).not.toThrow();
    expect(() => validateNoteFields('citation', { rawNote: '', keywords: ['測試'] }, true)).not.toThrow();
    expect(() => validateNoteFields('citation', { rawNote: '', keywords: [] }, false)).not.toThrow();
  });

  it('拒絕空白正式筆記、純空白線索及超長正文', () => {
    expect(() => validateNoteFields('citation', { rawNote: '  \n', keywords: [' '] }, true)).toThrow();
    expect(() => validateNoteFields('general', { rawNote: '', keywords: ['測試'] }, true)).toThrow();
    expect(() => validateNoteFields('teaching', { rawNote: '字'.repeat(20_001), keywords: [] }, false)).toThrow();
  });

  it('原始文字、空白、標點與解析內容皆完整保留', () => {
    const copy = copyNoteFields(fields);
    expect(copy).toMatchObject(fields);
    copy.keywords.push('另一個字');
    expect(fields.keywords).toEqual(['示例']);
  });

  it('內容修訂影響查找狀態，單純位置改變可維持已核對狀態', () => {
    const previous: ClassNote = {
      id: 'note', courseId: 'course', lessonId: 'lesson', nodeId: 'node',
      ...fields, createdAt: '', updatedAt: '', deletedAt: null,
      revision: 3, contentRevision: 2, noteType: 'citation', searchStatus: 'Confirmed',
      syncStatus: 'Local', originalVersionId: 'original', latestVersionId: 'latest', clientMutationId: 'mutation',
    };
    expect(sameNoteContent(previous, 'citation', fields)).toBe(true);
    expect(sameNoteContent(previous, 'citation', { ...fields, rawInput: '有修訂' })).toBe(false);
    expect(editedSearchStatus(previous, 'citation', false)).toBe('Confirmed');
    expect(editedSearchStatus(previous, 'citation', true)).toBe('Review');
    expect(editedSearchStatus(previous, 'general', true)).toBe('NA');
  });

  it('課次日期不接受不存在的日期', () => {
    expect(() => validateLocalDate('2028-02-29')).not.toThrow();
    expect(() => validateLocalDate('2026-02-29')).toThrow();
    expect(() => validateLocalDate('2026-13-01')).toThrow();
  });
});
