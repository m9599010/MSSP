import type { NoteFields } from './entities';
import { copyNoteFields } from './note-rules';

type ParsedFields = Pick<NoteFields, 'sourceHint' | 'fragmentStart' | 'fragmentEnd' | 'rawNote'>;

/** Only explicit @name｜... syntax is parsed. The original line is always stored separately. */
export function parseQuickEntry(input: string): { structured: boolean; fields: Partial<ParsedFields> } {
  const marker = /^\s*[@＠]/u.exec(input);
  const separators = Array.from(input.matchAll(/[｜|]/gu));
  if (!marker || separators.length === 0) return { structured: false, fields: { rawNote: input } };

  const first = separators[0]?.index ?? input.length;
  const second = separators[1]?.index ?? input.length;
  const third = separators[2]?.index ?? input.length;
  const fields: Partial<ParsedFields> = {
    sourceHint: input.slice(marker[0].length, first).trim(),
    fragmentStart: input.slice(first + 1, second),
  };
  if (separators.length >= 2) fields.fragmentEnd = input.slice(second + 1, third);
  if (separators.length >= 3) fields.rawNote = input.slice(third + 1);
  return { structured: true, fields };
}

/** Remove values owned by the previous quick parse, while retaining independently edited detail. */
export function applyQuickEntry(previous: NoteFields, input: string): NoteFields {
  const next = copyNoteFields(previous);
  const old = parseQuickEntry(previous.rawInput ?? previous.rawNote).fields;
  for (const key of ['sourceHint', 'fragmentStart', 'fragmentEnd', 'rawNote'] as const) {
    const value = old[key];
    if (value !== undefined && next[key] === value) {
      if (key === 'rawNote') next.rawNote = '';
      else delete next[key];
    }
  }
  const parsed = parseQuickEntry(input);
  // A separate detailed memo is not overwritten by changing an existing quick line.
  if (!parsed.structured && previous.rawInput !== undefined && next.rawNote !== '') {
    return { ...next, rawInput: input };
  }
  return { ...next, ...parsed.fields, rawInput: input };
}

export function draftText(fields: NoteFields): string {
  return [
    fields.sourceHint === undefined ? '' : '典籍：' + fields.sourceHint,
    fields.fragmentStart === undefined ? '' : '前文：' + fields.fragmentStart,
    fields.fragmentEnd === undefined ? '' : '後文：' + fields.fragmentEnd,
    '正文／片段：' + fields.rawNote,
    fields.rawInput === undefined ? '' : '原始簡記：' + fields.rawInput,
    fields.keywords.length ? '關鍵字：' + fields.keywords.join('、') : '',
  ].filter(Boolean).join('\n');
}
