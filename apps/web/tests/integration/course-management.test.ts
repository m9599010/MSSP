import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { Notebook } from '../../src/application/notebook';
import { DraftSession } from '../../src/application/draft-session';
import { DharmaNoteDatabase } from '../../src/infrastructure/db/database';
import { DexieLocalRepository } from '../../src/infrastructure/db/dexie-local-repository';

const databases: DharmaNoteDatabase[] = [];

async function setup() {
  const db = new DharmaNoteDatabase('DharmaNote-course-test-' + crypto.randomUUID());
  databases.push(db);
  const app = new Notebook(new DexieLocalRepository(db));
  await app.open();
  const course = await app.createCourse({ title: '自製示範課程', sourceKind: 'demo' });
  const lesson = await app.createLesson({ courseId: course.id, title: '第一課', localDate: '2026-12-23' });
  return { app, db, course, lesson };
}

function operation(entity: { id: string; revision: number }) {
  return { id: entity.id, expectedRevision: entity.revision };
}

afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});

describe('課程、課次及未歸類管理', () => {
  it('示範來源標記傳到根節點，改名同步且保留根節點身份', async () => {
    const { app, course } = await setup();
    expect(course.sourceKind).toBe('demo');
    if (!course.rootNodeId) throw new Error('缺少測試根節點');
    expect(await app.getNode(course.rootNodeId)).toMatchObject({ sourceKind: 'demo' });
    const edited = await app.updateCourse({ ...operation(course), title: '自製新名稱', description: '自製摘要' });
    expect(edited.rootNodeId).toBe(course.rootNodeId);
    expect(await app.getNode(course.rootNodeId)).toMatchObject({ title: '自製新名稱' });
    await expect(app.updateCourse({ ...operation(course), title: '舊視窗修改' })).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    expect(await app.getCourse(course.id)).toEqual(edited);
  });

  it('課次可手動補登日期、指定同課程節點，並持久化最近使用及當前節點', async () => {
    const { app, db, course, lesson } = await setup();
    const updated = await app.updateLesson({
      ...operation(lesson), title: '補登課次', localDate: '2026-01-01', activeNodeId: course.rootNodeId,
      summary: '自製課次摘要',
    });
    expect(updated).toMatchObject({ activeNodeId: course.rootNodeId, localDate: '2026-01-01' });
    await app.recordVisit(course.id, lesson.id);
    expect(await db.appSettings.get('currentContext')).toMatchObject({ value: { courseId: course.id, lessonId: lesson.id, nodeId: course.rootNodeId } });
    expect((await app.getCourseOverview(course.id))?.lastUsedAt).toBeDefined();
    expect((await app.getCourseOverview(course.id))?.lessons[0]?.lastUsedAt).toBeDefined();
    const second = await app.createCourse({ title: '其他課程' });
    await expect(app.updateLesson({ ...operation(updated), title: '跨課程', localDate: '2026-01-02', activeNodeId: second.rootNodeId }))
      .rejects.toMatchObject({ code: 'INVALID_REFERENCE' });
    const cleared = await app.updateLesson({ ...operation(updated), title: '未歸類', localDate: '2026-01-02', activeNodeId: null });
    expect(cleared.activeNodeId).toBeNull();
    expect(await db.appSettings.get('currentContext')).toMatchObject({ value: { nodeId: null } });
  });

  it('未歸類由 null 節點讀取，保存真實筆記與草稿計數', async () => {
    const { app, course, lesson } = await setup();
    const draft = await app.writeDraft({
      id: crypto.randomUUID(), clientMutationId: crypto.randomUUID(), courseId: course.id, lessonId: lesson.id,
      nodeId: null, editingNoteId: null, baseNoteRevision: null, expectedDraftRevision: null,
      noteType: 'citation', fields: { rawNote: '自製測試線索', keywords: [] },
    });
    expect(await app.getCourseOverview(course.id)).toMatchObject({ draftCount: 1, unclassifiedCount: 0 });
    const result = await app.saveDraft({ draftId: draft.id, clientMutationId: draft.clientMutationId, expectedDraftRevision: draft.revision });
    expect(result.note).toMatchObject({ nodeId: null, searchStatus: 'Pending' });
    expect(await app.getCourseOverview(course.id)).toMatchObject({
      draftCount: 0, unclassifiedCount: 1, noteCount: 1, lessons: [{ unclassifiedCount: 1 }],
    });
  });

  it('課程與課次封存、軟刪、還原均保留原稿，且不可對封存課次新增草稿', async () => {
    const { app, db, course, lesson } = await setup();
    const input = {
      id: crypto.randomUUID(), clientMutationId: crypto.randomUUID(), courseId: course.id, lessonId: lesson.id,
      nodeId: null, editingNoteId: null, baseNoteRevision: null, expectedDraftRevision: null,
      noteType: 'general' as const, fields: { rawNote: '自製保留原稿', keywords: [] },
    };
    const draft = await app.writeDraft(input);
    const saved = await app.saveDraft({ draftId: draft.id, clientMutationId: draft.clientMutationId, expectedDraftRevision: draft.revision });
    await app.recordVisit(course.id, lesson.id);
    const archived = await app.setLessonStatus({ ...operation(lesson), status: 'archived' });
    expect(await db.appSettings.get('currentContext')).toBeUndefined();
    await expect(app.writeDraft({ ...input, id: crypto.randomUUID(), clientMutationId: crypto.randomUUID() })).rejects.toMatchObject({ code: 'INVALID_REFERENCE' });
    const removed = await app.setLessonDeleted({ ...operation(archived), deleted: true });
    expect(await app.getCourseOverview(course.id)).toMatchObject({ unclassifiedCount: 0, noteCount: 1 });
    const restored = await app.setLessonDeleted({ ...operation(removed), deleted: false });
    expect(restored.status).toBe('archived');
    await app.setLessonStatus({ ...operation(restored), status: 'active' });
    const archivedCourse = await app.setCourseStatus({ ...operation(course), status: 'archived' });
    await expect(app.createLesson({ courseId: course.id, title: '不可儲存', localDate: '2026-12-24' })).rejects.toMatchObject({ code: 'INVALID_REFERENCE' });
    const removedCourse = await app.setCourseDeleted({ ...operation(archivedCourse), deleted: true });
    const restoredCourse = await app.setCourseDeleted({ ...operation(removedCourse), deleted: false });
    expect(restoredCourse.status).toBe('archived');
    expect(await app.getNote(saved.note.id)).toEqual(saved.note);
    expect(await app.listVersions(saved.note.id)).toEqual([saved.version]);
    expect(await db.lessons.count()).toBe(1);
    expect(await db.mindMapNodes.count()).toBe(1);
  });

  it('根節點更新交易失敗時課程名稱維持原本資料', async () => {
    const { app, db, course } = await setup();
    const fault = () => { throw new Error('fixture rename failure'); };
    db.mindMapNodes.hook('updating', fault);
    await expect(app.updateCourse({ ...operation(course), title: '自製修改' })).rejects.toMatchObject({ code: 'DATABASE_ERROR' });
    expect(await app.getCourse(course.id)).toEqual(course);
    db.mindMapNodes.hook('updating').unsubscribe(fault);
  });

  it('快速多次草稿保存與正式提交依序執行，最後文字與版本完整', async () => {
    const { app, db, course, lesson } = await setup();
    const input = {
      id: crypto.randomUUID(), clientMutationId: crypto.randomUUID(), courseId: course.id, lessonId: lesson.id,
      nodeId: null, editingNoteId: null, baseNoteRevision: null, expectedDraftRevision: null,
      noteType: 'citation' as const, fields: { rawNote: '', keywords: [] },
    };
    const session = new DraftSession(app, input);
    session.update('citation', { rawNote: '第一版', keywords: [] });
    const firstWrite = session.flush();
    session.update('citation', { rawNote: '最終版', keywords: [] });
    const latestWrite = session.flush();
    const saved = await session.save();
    expect((await firstWrite).revision).toBe(1);
    expect((await latestWrite).revision).toBe(2);
    expect(session.dirty).toBe(false);
    expect(saved.note.rawNote).toBe('最終版');
    expect(await db.drafts.count()).toBe(0);
    await session.flush();
    expect(await db.drafts.count()).toBe(0);
    expect(await app.listVersions(saved.note.id)).toHaveLength(1);
  });

  it('目前節點已失效仍能開啟課次，最近使用 context 先回到未歸類', async () => {
    const { app, db, course, lesson } = await setup();
    await db.lessons.update(lesson.id, { activeNodeId: crypto.randomUUID() });
    await app.recordVisit(course.id, lesson.id);
    expect(await db.appSettings.get('currentContext')).toMatchObject({
      value: { courseId: course.id, lessonId: lesson.id, nodeId: null },
    });
    const second = await app.createCourse({ title: '未曾使用課程' });
    expect((await app.listCourses()).map(({ course }) => course.id)).toEqual([course.id, second.id]);
  });
});
