import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { Notebook } from '../../src/application/notebook';
import type { WriteDraftInput } from '../../src/application/local-repository';
import { DharmaNoteDatabase, schemaV1 } from '../../src/infrastructure/db/database';
import { DexieLocalRepository } from '../../src/infrastructure/db/dexie-local-repository';

const connections: Dexie[] = [];

function database(name = 'DharmaNote-test-' + crypto.randomUUID()) {
  const db = new DharmaNoteDatabase(name);
  connections.push(db);
  return db;
}

function notebook(db: DharmaNoteDatabase) {
  return new Notebook(new DexieLocalRepository(db));
}

async function setup() {
  const db = database();
  const app = notebook(db);
  await app.open();
  const course = await app.createCourse({ title: '自製示範課程' });
  const lesson = await app.createLesson({ courseId: course.id, title: '示範課次', localDate: '2026-12-23' });
  const input: WriteDraftInput = {
    id: crypto.randomUUID(), clientMutationId: crypto.randomUUID(), courseId: course.id,
    lessonId: lesson.id, nodeId: null, editingNoteId: null, baseNoteRevision: null,
    expectedDraftRevision: null, noteType: 'citation',
    fields: { rawNote: '', keywords: [], fragmentStart: '自製測試線索', rawInput: '｜ 自製測試線索 ｜' },
  };
  return { db, app, course, lesson, input };
}

function saveInput(draft: { id: string; clientMutationId: string; revision: number }) {
  return { draftId: draft.id, clientMutationId: draft.clientMutationId, expectedDraftRevision: draft.revision };
}

afterEach(() => {
  for (const db of connections.splice(0)) db.close();
});

describe('Dexie v1 資料契約', () => {
  it('建立完整 P0 stores，並於同一交易建立唯一課程根節點及課次', async () => {
    const { db, course, lesson, app } = await setup();
    expect(db.verno).toBe(1);
    expect(db.tables.map((table) => table.name).sort()).toEqual(Object.keys(schemaV1).sort());
    if (!course.rootNodeId) throw new Error('測試缺少根節點');
    expect(await app.getNode(course.rootNodeId)).toMatchObject({
      courseId: course.id, nodeType: 'root', parentId: null, sourceKind: 'manual',
    });
    expect(await app.getLesson(lesson.id)).toMatchObject({ activeNodeId: null, localDate: '2026-12-23' });
    expect(await db.mindMapNodes.where('courseId').equals(course.id).count()).toBe(1);
  });

  it('根節點建立失敗時課程一起回滾', async () => {
    const db = database();
    const app = notebook(db);
    await app.open();
    db.mindMapNodes.hook('creating', () => { throw new Error('fixture fault'); });
    await expect(app.createCourse({ title: '自製示範' })).rejects.toMatchObject({ code: 'DATABASE_ERROR' });
    expect(await db.courses.count()).toBe(0);
    expect(await db.mindMapNodes.count()).toBe(0);
  });

  it('拒絕跨課程課次及節點、已封存課程，沒有孤兒草稿', async () => {
    const { app, db, input, course } = await setup();
    const other = await app.createCourse({ title: '另一自製示範' });
    const lesson = await app.createLesson({ courseId: other.id, title: '示範', localDate: '2026-12-24' });

    await expect(app.createLesson({ courseId: other.id, title: '示範', localDate: '2026-12-24', activeNodeId: course.rootNodeId }))
      .rejects.toMatchObject({ code: 'INVALID_REFERENCE' });
    await expect(app.writeDraft({ ...input, lessonId: lesson.id })).rejects.toMatchObject({ code: 'INVALID_REFERENCE' });
    await expect(app.writeDraft({ ...input, nodeId: other.rootNodeId })).rejects.toMatchObject({ code: 'INVALID_REFERENCE' });
    await db.courses.update(course.id, { status: 'archived' });
    await expect(app.writeDraft(input)).rejects.toMatchObject({ code: 'INVALID_REFERENCE' });
    expect(await db.drafts.count()).toBe(0);
  });

  it('草稿在資料庫關閉重開後恢復，僅保存最新已提交草稿版本', async () => {
    const { app, db, input } = await setup();
    const first = await app.writeDraft(input);
    const second = await app.writeDraft({
      ...input, expectedDraftRevision: first.revision, fields: { ...input.fields, rawNote: '自製第二次輸入' },
    });
    await expect(app.writeDraft({ ...input, expectedDraftRevision: first.revision })).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    app.close();
    const reopened = notebook(database(db.name));
    await reopened.open();
    expect(await reopened.getDraft(input.id)).toEqual(second);
    expect(await reopened.listDrafts(input.lessonId)).toHaveLength(1);
    const saved = await reopened.saveDraft(saveInput(second));
    expect(saved.note).toMatchObject({ nodeId: null, searchStatus: 'Pending', revision: 1, contentRevision: 1, rawNote: '自製第二次輸入' });
    expect(saved.version.snapshot.rawInput).toBe(input.fields.rawInput);
    expect(await reopened.getDraft(second.id)).toBeUndefined();
    expect(await reopened.listNotes(input.lessonId)).toHaveLength(1);
  });

  it('正式保存拒絕空白草稿，原草稿可繼續編輯', async () => {
    const { app, input, db } = await setup();
    const draft = await app.writeDraft({ ...input, fields: { rawNote: ' ', keywords: [] } });
    await expect(app.saveDraft(saveInput(draft))).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.getDraft(draft.id)).toEqual(draft);
    expect(await db.classNotes.count()).toBe(0);
    expect(await db.noteVersions.count()).toBe(0);
  });

  it('版本寫入故障回滾筆記並保留草稿；配額錯誤可重試', async () => {
    const { app, db, input } = await setup();
    const draft = await app.writeDraft(input);
    const fault = () => { throw new DOMException('fixture quota failure', 'QuotaExceededError'); };
    db.noteVersions.hook('creating', fault);
    await expect(app.saveDraft(saveInput(draft))).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });
    expect(await db.classNotes.count()).toBe(0);
    expect(await db.noteVersions.count()).toBe(0);
    expect(await app.getDraft(draft.id)).toEqual(draft);
    db.noteVersions.hook('creating').unsubscribe(fault);
    const saved = await app.saveDraft(saveInput(draft));
    expect(saved.replayed).toBe(false);
    expect(await app.getDraft(draft.id)).toBeUndefined();
  });

  it('交易最後清除草稿時失敗，已寫入的筆記與版本亦一併回滾', async () => {
    const { app, db, input } = await setup();
    const draft = await app.writeDraft(input);
    const fault = () => { throw new Error('fixture draft cleanup failure'); };
    db.drafts.hook('deleting', fault);
    await expect(app.saveDraft(saveInput(draft))).rejects.toMatchObject({ code: 'DATABASE_ERROR' });
    expect(await db.classNotes.count()).toBe(0);
    expect(await db.noteVersions.count()).toBe(0);
    expect(await app.getDraft(draft.id)).toEqual(draft);
    db.drafts.hook('deleting').unsubscribe(fault);
    await expect(app.saveDraft(saveInput(draft))).resolves.toMatchObject({ replayed: false });
  });

  it('多連線同時保存、重試及延遲草稿寫入不造成重複或覆蓋', async () => {
    const { app, db, input } = await setup();
    const other = notebook(database(db.name));
    await other.open();
    const draft = await app.writeDraft(input);
    const operation = saveInput(draft);
    const results = await Promise.all([app.saveDraft(operation), other.saveDraft(operation)]);
    expect(results.map((value) => value.replayed).sort()).toEqual([false, true]);
    expect(results[0]?.note.id).toBe(results[1]?.note.id);
    expect(await db.classNotes.count()).toBe(1);
    expect(await db.noteVersions.count()).toBe(1);
    await expect(other.writeDraft({ ...input, expectedDraftRevision: draft.revision })).rejects.toMatchObject({ code: 'MUTATION_CONFLICT' });
    await expect(other.writeDraft({ ...input, clientMutationId: crypto.randomUUID() })).rejects.toMatchObject({ code: 'MUTATION_CONFLICT' });
    await expect(app.saveDraft({ ...operation, expectedDraftRevision: 2 })).rejects.toMatchObject({ code: 'MUTATION_CONFLICT' });
  });

  it('編輯交易失敗時既有原文、版本與編輯草稿完整保留', async () => {
    const { app, db, input } = await setup();
    const original = await app.saveDraft(saveInput(await app.writeDraft(input)));
    const editDraft = await app.writeDraft({
      ...input, id: crypto.randomUUID(), clientMutationId: crypto.randomUUID(),
      editingNoteId: original.note.id, baseNoteRevision: original.note.revision,
      fields: { ...input.fields, rawNote: '自製編輯文字' },
    });
    const fault = () => { throw new Error('fixture edit failure'); };
    db.noteVersions.hook('creating', fault);
    await expect(app.saveDraft(saveInput(editDraft))).rejects.toMatchObject({ code: 'DATABASE_ERROR' });
    expect(await app.getNote(original.note.id)).toEqual(original.note);
    expect(await app.listVersions(original.note.id)).toEqual([original.version]);
    expect(await app.getDraft(editDraft.id)).toEqual(editDraft);
    db.noteVersions.hook('creating').unsubscribe(fault);
    const edited = await app.saveDraft(saveInput(editDraft));
    expect(edited.note.rawNote).toBe('自製編輯文字');
    expect(edited.note.originalVersionId).toBe(original.version.id);
  });

  it.each(['teaching', 'question', 'reflection', 'general'] as const)('保存 %s 筆記時狀態為 NA', async (noteType) => {
    const { app, input } = await setup();
    const draft = await app.writeDraft({
      ...input, noteType, fields: { rawNote: '自製測試筆記', keywords: [] },
    });
    const saved = await app.saveDraft(saveInput(draft));
    expect(saved.note).toMatchObject({ rawNote: '自製測試筆記', noteType, searchStatus: 'NA', syncStatus: 'Local' });
  });

  it('編輯新增歷史版本；單純移動節點不改內容 revision，原始速記永久保留', async () => {
    const { app, course, input } = await setup();
    const created = await app.saveDraft(saveInput(await app.writeDraft(input)));
    const edit: WriteDraftInput = {
      ...input, id: crypto.randomUUID(), clientMutationId: crypto.randomUUID(),
      editingNoteId: created.note.id, baseNoteRevision: created.note.revision,
      fields: { ...input.fields, fragmentStart: '修訂測試線索' },
    };
    const saved = await app.saveDraft(saveInput(await app.writeDraft(edit)));
    const move: WriteDraftInput = {
      ...edit, id: crypto.randomUUID(), clientMutationId: crypto.randomUUID(),
      baseNoteRevision: saved.note.revision, nodeId: course.rootNodeId,
    };
    const moved = await app.saveDraft(saveInput(await app.writeDraft(move)));
    const versions = await app.listVersions(created.note.id);
    expect(versions.map((version) => version.reason)).toEqual(['created', 'edited', 'moved']);
    expect(versions[0]?.snapshot.fragmentStart).toBe(input.fields.fragmentStart);
    expect(versions[0]?.snapshot.rawInput).toBe(input.fields.rawInput);
    expect(moved.note).toMatchObject({
      revision: 3, contentRevision: 2, originalVersionId: created.version.id, latestVersionId: moved.version.id,
      nodeId: course.rootNodeId,
    });
    expect(moved.version.snapshot.nodeId).toBe(course.rootNodeId);
    const replay = await app.saveDraft(saveInput({ id: edit.id, clientMutationId: edit.clientMutationId, revision: 1 }));
    expect(replay).toMatchObject({ replayed: true, version: { id: saved.version.id }, note: { revision: 3 } });
    expect(await app.listVersions(created.note.id)).toHaveLength(3);
  });

  it('兩份草稿編輯同一筆資料，舊基準草稿仍可保存文字，但正式提交遭拒且保留草稿', async () => {
    const { app, db, input } = await setup();
    const created = await app.saveDraft(saveInput(await app.writeDraft(input)));
    const base: WriteDraftInput = {
      ...input, editingNoteId: created.note.id, baseNoteRevision: created.note.revision,
    };
    const other = notebook(database(db.name));
    await other.open();
    const left = await app.writeDraft({ ...base, id: crypto.randomUUID(), clientMutationId: crypto.randomUUID() });
    const rightInput = { ...base, id: crypto.randomUUID(), clientMutationId: crypto.randomUUID() };
    const right = await other.writeDraft(rightInput);
    const winner = await app.saveDraft(saveInput(left));
    const stale = await other.writeDraft({
      ...rightInput, expectedDraftRevision: right.revision, fields: { ...right.fields, rawNote: '保留另一視窗未提交文字' },
    });
    await expect(other.saveDraft(saveInput(stale))).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    expect(await other.getDraft(right.id)).toEqual(stale);
    expect(await app.getNote(created.note.id)).toEqual(winner.note);
    expect(await app.listVersions(created.note.id)).toHaveLength(2);
  });

  it('移除選填線索時最新版本不殘留舊欄位，但原始資料仍在歷史', async () => {
    const { app, input } = await setup();
    const created = await app.saveDraft(saveInput(await app.writeDraft(input)));
    const draft = await app.writeDraft({
      ...input, id: crypto.randomUUID(), clientMutationId: crypto.randomUUID(),
      editingNoteId: created.note.id, baseNoteRevision: created.note.revision,
      fields: { rawNote: '自製修訂內容', keywords: [] },
    });
    const edited = await app.saveDraft(saveInput(draft));
    expect(edited.note).not.toHaveProperty('fragmentStart');
    expect(edited.note).not.toHaveProperty('rawInput');
    expect((await app.listVersions(created.note.id))[0]?.snapshot).toMatchObject({
      fragmentStart: input.fields.fragmentStart, rawInput: input.fields.rawInput,
    });
  });

  it('模擬下一版 migration 拋錯，v1 筆記、版本與草稿保留', async () => {
    const { app, db, input } = await setup();
    const saved = await app.saveDraft(saveInput(await app.writeDraft(input)));
    const pending = await app.writeDraft({ ...input, id: crypto.randomUUID(), clientMutationId: crypto.randomUUID() });
    app.close();

    const brokenUpgrade = new Dexie(db.name);
    connections.push(brokenUpgrade);
    brokenUpgrade.version(1).stores(schemaV1);
    brokenUpgrade.version(2).stores({ ...schemaV1, classNotes: schemaV1.classNotes + ',revision' }).upgrade(async (transaction) => {
      await transaction.table('classNotes').update(saved.note.id, { rawNote: '無法提交的測試變更' });
      throw new Error('fixture migration failure');
    });
    await expect(brokenUpgrade.open()).rejects.toThrow();
    brokenUpgrade.close();

    const reopenedDb = database(db.name);
    const reopened = notebook(reopenedDb);
    await reopened.open();
    expect(reopenedDb.verno).toBe(1);
    expect(await reopened.getNote(saved.note.id)).toEqual(saved.note);
    expect(await reopened.listVersions(saved.note.id)).toEqual([saved.version]);
    expect(await reopened.getDraft(pending.id)).toEqual(pending);
  });
});
