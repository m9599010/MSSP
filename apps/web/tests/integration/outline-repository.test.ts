import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { Notebook } from '../../src/application/notebook';
import { buildOutline, outlineRows } from '../../src/domain/outline';
import { DharmaNoteDatabase } from '../../src/infrastructure/db/database';
import { DexieLocalRepository } from '../../src/infrastructure/db/dexie-local-repository';

const connections: DharmaNoteDatabase[] = [];
async function setup() {
  const db = new DharmaNoteDatabase('DharmaNote-outline-' + crypto.randomUUID());
  connections.push(db);
  const app = new Notebook(new DexieLocalRepository(db));
  await app.open();
  const course = await app.createCourse({ title: '自製測試課程', sourceKind: 'demo' });
  const lesson = await app.createLesson({ courseId: course.id, title: '自製課次', localDate: '2026-12-23' });
  if (!course.rootNodeId) throw new Error('缺少測試根節點');
  const rootId = course.rootNodeId;
  const a = await app.createNode({ courseId: course.id, parentId: rootId, title: '第一節' });
  const b = await app.createNode({ courseId: course.id, parentId: rootId, title: '第二節' });
  const child = await app.createNode({ courseId: course.id, parentId: a.id, title: '子節點' });
  return { app, db, course, lesson, rootId, a, b, child };
}
const edit = (node: { id: string; revision: number }) => ({ id: node.id, expectedRevision: node.revision });
afterEach(() => { for (const db of connections.splice(0)) db.close(); });

describe('科判與筆記歸位交易', () => {
  it('新增、改名、收合及書籤重開資料庫後維持原 ID 與狀態', async () => {
    const { app, db, course, a, rootId } = await setup();
    expect(a.sourceKind).toBe('demo');
    const renamed = await app.renameNode({ ...edit(a), title: '修訂第一節' });
    const collapsed = await app.setNodeCollapsed({ ...edit(renamed), collapsed: true });
    const marked = await app.setNodeBookmarked({ ...edit(collapsed), bookmarked: true });
    await expect(app.renameNode({ ...edit(a), title: '舊版本' })).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    const root = await app.getNode(rootId);
    if (!root) throw new Error('缺少根節點');
    await expect(app.renameNode({ ...edit(root), title: '不合法改名' })).rejects.toMatchObject({ code: 'VALIDATION' });
    app.close();
    const reopened = new DharmaNoteDatabase(db.name);
    connections.push(reopened);
    const other = new Notebook(new DexieLocalRepository(reopened));
    await other.open();
    expect(await other.getNode(a.id)).toEqual(marked);
    expect(outlineRows(buildOutline(await other.listNodes(course.id), rootId, course.id)).map(({ node }) => node.title))
      .toEqual(['自製測試課程', '修訂第一節', '第二節']);
  });
  it('同層排序、跨層移動、節點與子節點身份不變，拒絕 stale/cycle/跨課程', async () => {
    const { app, course, rootId, a, b, child } = await setup();
    const reordered = await app.moveNode({ ...edit(b), parentId: rootId, beforeNodeId: a.id });
    expect(reordered.order).toBe(0);
    const currentA = await app.getNode(a.id);
    if (!currentA) throw new Error('缺少節點');
    expect(currentA.order).toBe(1);
    await expect(app.moveNode({ ...edit(a), parentId: rootId, beforeNodeId: null })).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    await expect(app.moveNode({ ...edit(currentA), parentId: child.id, beforeNodeId: null })).rejects.toMatchObject({ code: 'INVALID_REFERENCE' });
    const other = await app.createCourse({ title: '另一課程' });
    if (!other.rootNodeId) throw new Error('缺少根節點');
    await expect(app.createNode({ courseId: course.id, parentId: other.rootNodeId, title: '跨課程' })).rejects.toMatchObject({ code: 'INVALID_REFERENCE' });
    await expect(app.moveNode({ ...edit(currentA), parentId: other.rootNodeId, beforeNodeId: null })).rejects.toMatchObject({ code: 'INVALID_REFERENCE' });
    const moved = await app.moveNode({ ...edit(currentA), parentId: reordered.id, beforeNodeId: null });
    expect(moved).toMatchObject({ id: a.id, parentId: b.id, order: 0 });
    expect(await app.getNode(child.id)).toEqual(child);
    expect(outlineRows(buildOutline(await app.listNodes(course.id), rootId, course.id)).map(({ node }) => node.id))
      .toEqual([rootId, b.id, a.id, child.id]);
  });
  it('排序交易中途失敗時所有兄弟順序與 revision 回滾', async () => {
    const { app, db, course, rootId, a, b } = await setup();
    const original = await app.listNodes(course.id);
    const fault = () => { throw new Error('fixture reorder failure'); };
    db.mindMapNodes.hook('updating', fault);
    await expect(app.moveNode({ ...edit(b), parentId: rootId, beforeNodeId: a.id })).rejects.toMatchObject({ code: 'DATABASE_ERROR' });
    expect(await app.listNodes(course.id)).toEqual(original);
    db.mindMapNodes.hook('updating').unsubscribe(fault);
  });
  it('課次選取持久化，跨課程拒絕且封存不得修改科判', async () => {
    const { app, db, course, lesson, child, a } = await setup();
    const selected = await app.selectLessonNode({ ...edit(lesson), nodeId: child.id });
    expect(selected.activeNodeId).toBe(child.id);
    expect(await db.appSettings.get('currentContext')).toMatchObject({ value: { courseId: course.id, lessonId: lesson.id, nodeId: child.id } });
    const other = await app.createCourse({ title: '其他課程' });
    await expect(app.selectLessonNode({ ...edit(selected), nodeId: other.rootNodeId })).rejects.toMatchObject({ code: 'INVALID_REFERENCE' });
    await app.setCourseStatus({ ...edit(course), status: 'archived' });
    await expect(app.setNodeCollapsed({ ...edit(a), collapsed: true })).rejects.toMatchObject({ code: 'INVALID_REFERENCE' });
  });
  it('歸位保留原文字、原始版本、內容 revision 及查找狀態，操作可重送且節點移動不改筆記', async () => {
    const { app, db, course, lesson, a, b } = await setup();
    const draft = await app.writeDraft({
      id: crypto.randomUUID(), clientMutationId: crypto.randomUUID(), courseId: course.id, lessonId: lesson.id,
      nodeId: null, editingNoteId: null, baseNoteRevision: null, expectedDraftRevision: null,
      noteType: 'citation', fields: { rawNote: '自製原始速記', rawInput: '｜自製線索｜', keywords: ['示例'] },
    });
    const saved = await app.saveDraft({ draftId: draft.id, clientMutationId: draft.clientMutationId, expectedDraftRevision: draft.revision });
    const other = await app.createCourse({ title: '其他課程' });
    await expect(app.moveNote({ ...edit(saved.note), nodeId: other.rootNodeId, clientMutationId: crypto.randomUUID() })).rejects.toMatchObject({ code: 'INVALID_REFERENCE' });
    const input = { ...edit(saved.note), nodeId: a.id, clientMutationId: crypto.randomUUID() };
    const results = await Promise.all([app.moveNote(input), app.moveNote(input)]);
    expect(results.map((value) => value.replayed).sort()).toEqual([false, true]);
    const moved = results[0];
    if (!moved) throw new Error('缺少歸位結果');
    expect(moved.note).toMatchObject({
      id: saved.note.id, nodeId: a.id, rawNote: saved.note.rawNote, rawInput: saved.note.rawInput,
      searchStatus: saved.note.searchStatus, contentRevision: saved.note.contentRevision, originalVersionId: saved.version.id,
    });
    expect(moved.version).toMatchObject({ reason: 'moved', snapshot: { nodeId: a.id } });
    expect(await app.listVersions(saved.note.id)).toEqual([saved.version, moved.version]);
    expect(await app.getCourseOverview(course.id)).toMatchObject({ unclassifiedCount: 0 });
    await app.moveNode({ ...edit(a), parentId: b.id, beforeNodeId: null });
    expect(await app.getNote(saved.note.id)).toEqual(moved.note);
    const returned = await app.moveNote({ ...edit(moved.note), nodeId: null, clientMutationId: crypto.randomUUID() });
    expect(returned.note.nodeId).toBeNull();
    expect(await db.noteVersions.count()).toBe(3);
    expect(await app.getCourseOverview(course.id)).toMatchObject({ unclassifiedCount: 1 });
  });
  it('版本寫入故障時筆記歸位回滾，既有筆記與版本完整', async () => {
    const { app, db, course, lesson, a } = await setup();
    const draft = await app.writeDraft({
      id: crypto.randomUUID(), clientMutationId: crypto.randomUUID(), courseId: course.id, lessonId: lesson.id,
      nodeId: null, editingNoteId: null, baseNoteRevision: null, expectedDraftRevision: null,
      noteType: 'general', fields: { rawNote: '自製測試', keywords: [] },
    });
    const saved = await app.saveDraft({ draftId: draft.id, clientMutationId: draft.clientMutationId, expectedDraftRevision: draft.revision });
    const fault = () => { throw new Error('fixture move failure'); };
    db.noteVersions.hook('creating', fault);
    const operation = { ...edit(saved.note), nodeId: a.id, clientMutationId: crypto.randomUUID() };
    await expect(app.moveNote(operation)).rejects.toMatchObject({ code: 'DATABASE_ERROR' });
    expect(await app.getNote(saved.note.id)).toEqual(saved.note);
    expect(await app.listVersions(saved.note.id)).toEqual([saved.version]);
    db.noteVersions.hook('creating').unsubscribe(fault);
    await expect(app.moveNote(operation)).resolves.toMatchObject({ replayed: false, note: { nodeId: a.id } });
  });
});
