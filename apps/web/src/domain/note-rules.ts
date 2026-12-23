import type { ClassNote, NoteFields, NoteSnapshot, NoteType, SearchStatus } from './entities';
import { DataError } from './data-errors';

export const MAX_NOTE_LENGTH = 20_000;

export function validateNoteFields(type: NoteType, fields: NoteFields, requireContent: boolean): void {
  if (!['citation', 'teaching', 'question', 'reflection', 'general'].includes(type)) {
    throw new DataError('VALIDATION', '不支援的筆記類別。');
  }
  if (typeof fields.rawNote !== 'string' || !Array.isArray(fields.keywords) ||
      fields.keywords.some((keyword) => typeof keyword !== 'string')) {
    throw new DataError('VALIDATION', '筆記欄位格式不正確。');
  }
  const textFields = [fields.sourceHint, fields.fragmentStart, fields.fragmentEnd, fields.rawInput];
  if (textFields.some((value) => value !== undefined && typeof value !== 'string')) {
    throw new DataError('VALIDATION', '引文線索必須是文字。');
  }
  if ([fields.rawNote, fields.rawInput].some((value) => value !== undefined && value.length > MAX_NOTE_LENGTH)) {
    throw new DataError('VALIDATION', '筆記正文或原始簡記超過 20,000 字。');
  }

  if (!requireContent) return;
  const candidates = type === 'citation'
    ? [fields.sourceHint, fields.fragmentStart, fields.fragmentEnd, fields.rawInput?.replace(/[@＠｜|]/gu, ''), fields.rawNote, ...fields.keywords]
    : [fields.rawNote];
  if (!candidates.some((text) => text !== undefined && /[\p{L}\p{N}\p{S}]/u.test(text))) {
    throw new DataError('VALIDATION', type === 'citation' ? '請輸入至少一項實質引文線索。' : '請輸入筆記正文。');
  }
}

/** Copy fields individually, preserving the original input and excluding unrelated data. */
export function copyNoteFields(fields: NoteFields): NoteFields {
  const copy: NoteFields = {
    keywords: [...fields.keywords],
    rawNote: fields.rawNote,
  };
  for (const key of ['sourceHint', 'fragmentStart', 'fragmentEnd', 'rawInput'] as const) {
    const value = fields[key];
    if (value !== undefined) copy[key] = value;
  }
  return copy;
}

export function snapshotNote(note: ClassNote): NoteSnapshot {
  return {
    ...copyNoteFields(note),
    nodeId: note.nodeId,
    noteType: note.noteType,
    contentRevision: note.contentRevision,
  };
}

export function sameNoteContent(previous: ClassNote, type: NoteType, fields: NoteFields): boolean {
  return previous.noteType === type &&
    JSON.stringify(copyNoteFields(previous)) === JSON.stringify(copyNoteFields(fields));
}

export function editedSearchStatus(previous: ClassNote, type: NoteType, changed: boolean): SearchStatus {
  if (type !== 'citation') return 'NA';
  if (previous.noteType !== 'citation') return 'Pending';
  if (!changed) return previous.searchStatus;
  return previous.searchStatus === 'Confirmed' || previous.searchStatus === 'Review' ? 'Review' : 'Pending';
}

export function validateTitle(title: string): void {
  if (typeof title !== 'string' || title.trim().length === 0 || title.length > 200) {
    throw new DataError('VALIDATION', '標題須包含 1 至 200 個字元。');
  }
}

export function validateLocalDate(date: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new DataError('VALIDATION', '課次日期格式須為 YYYY-MM-DD。');
  }
  const parsed = new Date(date + 'T00:00:00.000Z');
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new DataError('VALIDATION', '課次日期無效。');
  }
}

export function validateUuid(id: string): void {
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new DataError('VALIDATION', '資料識別碼格式不正確。');
  }
}
