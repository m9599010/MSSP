import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { Notebook } from '../../src/application/notebook';
import { DraftSession } from '../../src/application/draft-session';
import { DharmaNoteDatabase } from '../../src/infrastructure/db/database';
import { DexieLocalRepository } from '../../src/infrastructure/db/dexie-local-repository';
import { applyQuickEntry } from '../../src/domain/quick-entry';
import type { WriteDraftInput } from '../../src/application/local-repository';
import type { ClassNote, Draft, NoteFields } from '../../src/domain/entities';

const connections: DharmaNoteDatabase[] = [];
async function setup() {
  const db = new DharmaNoteDatabase('DharmaNote-classroom-' + crypto.randomUUID());
  connections.push(db);
  const app = new Notebook(new DexieLocalRepository(db));
  await app.open();
  const course = await app.createCourse({ title: '自製測試課程' });
  const lesson = await app.createLesson({ courseId: course.id, title: '測試課次', localDate: '2026-12-23', activeNodeId: course.rootNodeId });
  const request: WriteDraftInput = {
    id: crypto.randomUUID(), clientMutationId: crypto.randomUUID(), courseId: course.id, lessonId: lesson.id,
    nodeId: course.rootNodeId, editingNoteId: null, baseNoteRevision: null, expectedDraftRevision: null,
    noteType: 'citation', entryMode: 'simple', fields: { rawNote: '', keywords: [] },
  };
  return { app, db, request };
}
const commit = (draft: Draft) => ({ draftId: draft.id, clientMutationId: draft.clientMutationId, expectedDraftRevision: draft.revision });
const edit = (note: ClassNote) => ({ id: note.id, expectedRevision: note.revision });
afterEach(() => { for (const db of connections.splice(0)) db.close(); });

describe('課堂速記與典籍交易', () => {
  it('模式與完整欄位跨重開復原，正式保存附掛當前節點及原始版本', async () => {
    const { app, db, request } = await setup();
    const input = '@自製典籍｜前文示例｜後文示例';
    const fields = applyQuickEntry(request.fields, input);
    const session = new DraftSession(app, request);
    session.update('citation', fields, 'simple');
    const first = session.flush();
    session.update('citation', { ...fields, rawNote: '手動重點', keywords: ['測試'] }, 'detailed');
    const second = await session.flush();
    await first;
    expect(second).toMatchObject({ entryMode: 'detailed', revision: 2 });
    app.close();
    const reopenedDb = new DharmaNoteDatabase(db.name);
    connections.push(reopenedDb);
    const reopened = new Notebook(new DexieLocalRepository(reopenedDb));
    await reopened.open();
    const recovered = await reopened.getDraft(request.id);
    expect(recovered).toEqual(second);
    if (!recovered) throw new Error('缺少草稿');
    const saved = await reopened.saveDraft(commit(recovered));
    expect(saved.note).toMatchObject({
      nodeId: request.nodeId, sourceHint: '自製典籍', fragmentStart: '前文示例', fragmentEnd: '後文示例',
      rawInput: input, rawNote: '手動重點', keywords: ['測試'], revision: 1, searchStatus: 'Pending',
    });
    expect(saved.version.snapshot).toMatchObject({ rawInput: input, rawNote: '手動重點' });
    expect(await reopened.getScripturePreferences()).toMatchObject({ recent: ['自製典籍'], aliases: ['自製典籍'] });
    expect(await reopened.getDraft(request.id)).toBeUndefined();
  });

  it('常用捷徑、續用來源與別名設定可持久化，近期依正式保存順序去重', async () => {
    const { app, db, request } = await setup();
    await app.setCommonScripture('自製書名', true);
    await app.setCommonScripture(' 自製書名 ', true);
    expect((await app.getScripturePreferences()).common).toHaveLength(8);
    await expect(app.setCommonScripture('第九項', true)).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.setCommonScripture('心經', false);
    await app.setKeepCitationSource(true);
    for (const name of ['自製書名', '另一名稱', ' 自製書名 ']) {
      const draft = await app.writeDraft({ ...request, id: crypto.randomUUID(), clientMutationId: crypto.randomUUID(),
        fields: { rawNote: '片段', sourceHint: name, keywords: [] },
      });
      await app.saveDraft(commit(draft));
    }
    expect(await app.getScripturePreferences()).toMatchObject({
      recent: ['自製書名', '另一名稱'], keepSource: true, aliases: expect.arrayContaining(['自製書名', '另一名稱']),
    });
    expect(await db.scriptures.count()).toBe(2);
    expect(await db.scriptureAliases.count()).toBe(2);
    expect((await app.getScripturePreferences()).common).not.toContain('心經');
  });

  it('近期典籍與別名保存失敗時正式筆記、版本同交易回滾，草稿保留', async () => {
    const { app, db, request } = await setup();
    const draft = await app.writeDraft({ ...request, fields: { rawNote: '片段', sourceHint: '自製未提交名稱', keywords: [] } });
    const fault = () => { throw new DOMException('fixture quota failure', 'QuotaExceededError'); };
    db.appSettings.hook('creating', fault);
    await expect(app.saveDraft(commit(draft))).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });
    expect(await db.classNotes.count()).toBe(0);
    expect(await db.noteVersions.count()).toBe(0);
    expect(await db.scriptures.count()).toBe(0);
    expect(await app.getDraft(draft.id)).toEqual(draft);
    db.appSettings.hook('creating').unsubscribe(fault);
    await expect(app.saveDraft(commit(draft))).resolves.toMatchObject({ replayed: false });
    expect((await app.getScripturePreferences()).recent).toEqual(['自製未提交名稱']);
  });

  it('修訂草稿與正式版本留痕，軟刪及還原均保存原始速記與內容版本', async () => {
    const { app, request, db } = await setup();
    const fields = applyQuickEntry(request.fields, '@自製典籍｜初始前文｜初始後文');
    const first = await app.saveDraft(commit(await app.writeDraft({ ...request, fields })));
    const changed: NoteFields = { ...fields, fragmentStart: '修訂前文' };
    const revisionDraft = await app.writeDraft({
      ...request, id: crypto.randomUUID(), clientMutationId: crypto.randomUUID(),
      editingNoteId: first.note.id, baseNoteRevision: first.note.revision, entryMode: 'detailed', fields: changed,
    });
    const second = await app.saveDraft(commit(revisionDraft));
    expect(second.note).toMatchObject({ id: first.note.id, originalVersionId: first.version.id, contentRevision: 2, rawInput: fields.rawInput });
    expect((await app.listVersions(first.note.id))[0]?.snapshot.fragmentStart).toBe('初始前文');
    const removed = await app.setNoteDeleted({ ...edit(second.note), deleted: true });
    expect(await app.listNotes(request.lessonId)).toHaveLength(0);
    expect(await app.listDeletedNotes(request.lessonId)).toEqual([removed]);
    expect(await db.noteVersions.count()).toBe(2);
    const restored = await app.setNoteDeleted({ ...edit(removed), deleted: false });
    expect(restored).toMatchObject({ id: first.note.id, originalVersionId: first.version.id, contentRevision: 2, deletedAt: null });
    expect((await app.listVersions(first.note.id)).map((version) => version.reason)).toEqual(['created', 'edited', 'restored']);
    expect(await app.listDeletedNotes(request.lessonId)).toHaveLength(0);
    expect(await app.listNotes(request.lessonId)).toEqual([restored]);
  });
});
