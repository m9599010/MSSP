import { expect, test } from '@playwright/test';

test('瀏覽器實際 IndexedDB 可跨頁面重啟保存草稿、筆記與原始版本', async ({ page }) => {
  const url = 'http://localhost:4174';
  await page.goto(url);
  await page.waitForFunction(() => typeof window.createTestNotebook === 'function');
  const databaseName = await page.evaluate(() => 'DharmaNote-e2e-' + crypto.randomUUID());
  const setup = await page.evaluate(async (name) => {
    const app = window.createTestNotebook(name);
    await app.open();
    const course = await app.createCourse({ title: '自製瀏覽器測試課程' });
    const lesson = await app.createLesson({ courseId: course.id, title: '示範課次', localDate: '2026-12-23' });
    const draft = await app.writeDraft({
      id: crypto.randomUUID(), clientMutationId: crypto.randomUUID(), courseId: course.id,
      lessonId: lesson.id, nodeId: null, editingNoteId: null, baseNoteRevision: null,
      expectedDraftRevision: null, noteType: 'citation',
      fields: { rawNote: '', keywords: [], fragmentStart: '自製測試線索', rawInput: '｜自製測試線索｜' },
    });
    app.close();
    return { draft, name };
  }, databaseName);

  await page.reload();
  await page.waitForFunction(() => typeof window.createTestNotebook === 'function');
  const saved = await page.evaluate(async ({ name, draft }) => {
    const app = window.createTestNotebook(name);
    await app.open();
    const recovered = await app.getDraft(draft.id);
    const result = await app.saveDraft({ draftId: draft.id, clientMutationId: draft.clientMutationId, expectedDraftRevision: draft.revision });
    app.close();
    return { recovered, result };
  }, setup);
  expect(saved.recovered).toEqual(setup.draft);
  expect(saved.result.note.searchStatus).toBe('Pending');

  await page.reload();
  await page.waitForFunction(() => typeof window.createTestNotebook === 'function');
  const restored = await page.evaluate(async ({ name, noteId, draftId }) => {
    const app = window.createTestNotebook(name);
    await app.open();
    const note = await app.getNote(noteId);
    const versions = await app.listVersions(noteId);
    const draft = await app.getDraft(draftId);
    app.close();
    return { note, versions, draft };
  }, { name: databaseName, noteId: saved.result.note.id, draftId: setup.draft.id });
  expect(restored.note).toEqual(saved.result.note);
  expect(restored.versions).toEqual([saved.result.version]);
  expect(restored.draft).toBeUndefined();
});
