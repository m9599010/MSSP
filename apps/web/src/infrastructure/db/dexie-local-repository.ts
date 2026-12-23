import type {
  BookmarkNodeInput, CollapseNodeInput, CourseOverview, CreateCourseInput, CreateLessonInput, CreateNodeInput,
  DeletionInput, LocalRepository, MoveNodeInput, MoveNoteInput, RenameNodeInput, RevisionInput, SelectLessonNodeInput,
  SaveDraftInput, SaveDraftResult, StatusInput, UpdateCourseInput, UpdateLessonInput, WriteDraftInput,
} from '../../application/local-repository';
import type { BaseEntity, ClassNote, Course, Draft, Lesson, MindMapNode, NoteVersion } from '../../domain/entities';
import { DataError } from '../../domain/data-errors';
import {
  copyNoteFields, editedSearchStatus, sameNoteContent, snapshotNote,
  validateLocalDate, validateNoteFields, validateTitle, validateUuid,
} from '../../domain/note-rules';
import { DharmaNoteDatabase } from './database';
import { buildOutline, type OutlineIndex, planNodeMove, requireOutlineNode } from '../../domain/outline';
import {
  DEFAULT_COMMON_SCRIPTURES, MAX_SCRIPTURE_SHORTCUTS, normalizeScriptureName, readScriptureNames,
  type ScripturePreferences, uniqueScriptureNames,
} from '../../domain/scripture-preferences';

function now(): string {
  return new Date().toISOString();
}

function newEntity(timestamp: string): BaseEntity {
  return { id: crypto.randomUUID(), createdAt: timestamp, updatedAt: timestamp, revision: 1, deletedAt: null };
}

function checkRevision(entity: BaseEntity | undefined, input: RevisionInput): asserts entity is BaseEntity {
  if (!entity) throw new DataError('NOT_FOUND', '找不到指定資料。');
  if (entity.revision !== input.expectedRevision) {
    throw new DataError('REVISION_CONFLICT', '資料已在其他視窗變更，請重新讀取。');
  }
}

function touch<T extends BaseEntity>(entity: T, timestamp = now()): T {
  return { ...entity, updatedAt: timestamp, revision: entity.revision + 1 };
}

function translateError(error: unknown): DataError {
  if (error instanceof DataError) return error;
  const name = error instanceof Error ? error.name : '';
  if (name === 'QuotaExceededError') {
    return new DataError('QUOTA_EXCEEDED', '儲存空間不足，請保留尚未儲存的文字並重試。', { cause: error });
  }
  if (name === 'VersionError' || name === 'DatabaseClosedError' || name === 'BlockedError') {
    return new DataError('DATABASE_BLOCKED', '資料庫可能正在更新或已關閉，請關閉其他視窗後重試。', { cause: error });
  }
  if (name === 'ConstraintError') {
    return new DataError('MUTATION_CONFLICT', '資料識別碼或操作已存在，請重新讀取資料。', { cause: error });
  }
  return new DataError('DATABASE_ERROR', '本機資料操作失敗，請重試。', { cause: error });
}

async function run<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw translateError(error);
  }
}

export class DexieLocalRepository implements LocalRepository {
  constructor(private readonly db = new DharmaNoteDatabase()) {}

  async open(): Promise<void> {
    await run(() => this.db.open());
  }

  async checkStorage(): Promise<void> {
    await run(() => this.db.transaction('rw', this.db.appSettings, async () => {
      const key = 'health-check:' + crypto.randomUUID();
      await this.db.appSettings.add({ key, value: true, updatedAt: now() });
      if ((await this.db.appSettings.get(key))?.value !== true) throw new Error('DB health check failed');
      await this.db.appSettings.delete(key);
    }));
  }

  close(): void {
    this.db.close();
  }

  async createCourse(input: CreateCourseInput): Promise<Course> {
    validateTitle(input.title);
    return run(() => this.db.transaction('rw', this.db.courses, this.db.mindMapNodes, async () => {
      const timestamp = now();
      const course: Course = {
        ...newEntity(timestamp), title: input.title, description: input.description,
        status: 'active', rootNodeId: null, language: 'zh-TW', sourceKind: input.sourceKind ?? 'manual',
      };
      const root: MindMapNode = {
        ...newEntity(timestamp), courseId: course.id, parentId: null,
        title: course.title, nodeType: 'root', sectionId: null, order: 0,
        collapsed: false, bookmarked: false, sourceKind: course.sourceKind ?? 'manual',
      };
      course.rootNodeId = root.id;
      await this.db.courses.add(course);
      await this.db.mindMapNodes.add(root);
      return course;
    }));
  }

  async createLesson(input: CreateLessonInput): Promise<Lesson> {
    validateTitle(input.title);
    validateLocalDate(input.localDate);
    return run(() => this.db.transaction('rw', this.db.courses, this.db.lessons, this.db.mindMapNodes, async () => {
      await this.requireCourse(input.courseId);
      const activeNodeId = input.activeNodeId ?? null;
      await this.requireNode(input.courseId, activeNodeId);
      const existing = await this.db.lessons.where('courseId').equals(input.courseId).toArray();
      const order = existing.reduce((maximum, lesson) => Math.max(maximum, lesson.order), -1) + 1;
      const lesson: Lesson = {
        ...newEntity(now()), courseId: input.courseId, title: input.title,
        localDate: input.localDate, order, activeNodeId, status: 'active', summary: input.summary,
      };
      await this.db.lessons.add(lesson);
      return lesson;
    }));
  }

  async listCourses(): Promise<CourseOverview[]> {
    return run(() => this.db.transaction(
      'r', [this.db.courses, this.db.lessons, this.db.mindMapNodes, this.db.classNotes, this.db.drafts, this.db.appSettings],
      async () => {
        const courses = await this.db.courses.toArray();
        const summaries = await Promise.all(courses.map((course) => this.summarizeCourse(course)));
        return summaries.sort((a, b) => (b.lastUsedAt ?? '').localeCompare(a.lastUsedAt ?? '') ||
          b.course.createdAt.localeCompare(a.course.createdAt) || a.course.id.localeCompare(b.course.id));
      },
    ));
  }

  async getCourseOverview(id: string): Promise<CourseOverview | undefined> {
    return run(() => this.db.transaction(
      'r', [this.db.courses, this.db.lessons, this.db.mindMapNodes, this.db.classNotes, this.db.drafts, this.db.appSettings],
      async () => {
        const course = await this.db.courses.get(id);
        return course ? this.summarizeCourse(course) : undefined;
      },
    ));
  }

  private async summarizeCourse(course: Course): Promise<CourseOverview> {
    const [lessons, nodes, notes, drafts, recent] = await Promise.all([
      this.db.lessons.where('courseId').equals(course.id).toArray(),
      this.db.mindMapNodes.where('courseId').equals(course.id).toArray(),
      this.db.classNotes.where('courseId').equals(course.id).toArray(),
      this.db.drafts.where('courseId').equals(course.id).toArray(),
      this.db.appSettings.get('recent-course:' + course.id),
    ]);
    const visibleNotes = notes.filter((note) => note.deletedAt === null);
    const summaries = await Promise.all(lessons.map(async (lesson) => {
      const lessonNotes = visibleNotes.filter((note) => note.lessonId === lesson.id);
      const recency = await this.db.appSettings.get('recent-lesson:' + lesson.id);
      return {
        lesson, noteCount: lessonNotes.length,
        unclassifiedCount: lessonNotes.filter((note) => note.nodeId === null).length,
        draftCount: drafts.filter((draft) => draft.lessonId === lesson.id).length,
        lastUsedAt: recency?.updatedAt,
      };
    }));
    summaries.sort((a, b) => b.lesson.localDate.localeCompare(a.lesson.localDate) ||
      b.lesson.order - a.lesson.order || a.lesson.id.localeCompare(b.lesson.id));
    return {
      course, lessons: summaries, noteCount: visibleNotes.length,
      unclassifiedCount: summaries.filter(({ lesson }) => lesson.deletedAt === null)
        .reduce((sum, item) => sum + item.unclassifiedCount, 0),
      draftCount: drafts.length,
      childNodeCount: nodes.filter((node) => node.deletedAt === null && node.nodeType !== 'root').length,
      lastUsedAt: recent?.updatedAt,
    };
  }

  listNodes(courseId: string) {
    return run(() => this.db.mindMapNodes.where('courseId').equals(courseId)
      .filter((node) => node.deletedAt === null).sortBy('order'));
  }

  private async requireOutline(courseId: string): Promise<{ course: Course; tree: OutlineIndex }> {
    const course = await this.requireCourse(courseId);
    const nodes = await this.db.mindMapNodes.where('courseId').equals(courseId)
      .filter((node) => node.deletedAt === null).toArray();
    return { course, tree: buildOutline(nodes, course.rootNodeId, courseId) };
  }

  async createNode(input: CreateNodeInput): Promise<MindMapNode> {
    validateTitle(input.title);
    return run(() => this.db.transaction('rw', this.db.courses, this.db.mindMapNodes, async () => {
      const { course, tree } = await this.requireOutline(input.courseId);
      const parent = requireOutlineNode(tree, input.parentId);
      const siblings = tree.children.get(parent.id) ?? [];
      const order = siblings.reduce((max, node) => Math.max(max, node.order), -1) + 1;
      const node: MindMapNode = {
        ...newEntity(now()), courseId: course.id, parentId: parent.id, title: input.title,
        nodeType: 'outline', sectionId: null, order, collapsed: false, bookmarked: false,
        sourceKind: course.sourceKind === 'demo' ? 'demo' : 'manual',
      };
      await this.db.mindMapNodes.add(node);
      return node;
    }));
  }

  private async changeNode(input: RevisionInput, change: (node: MindMapNode) => MindMapNode): Promise<MindMapNode> {
    return run(() => this.db.transaction('rw', this.db.courses, this.db.mindMapNodes, async () => {
      const node = await this.db.mindMapNodes.get(input.id);
      checkRevision(node, input);
      const { tree } = await this.requireOutline(node.courseId);
      const activeNode = requireOutlineNode(tree, node.id);
      const updated = touch(change(activeNode));
      await this.db.mindMapNodes.put(updated);
      return updated;
    }));
  }

  async renameNode(input: RenameNodeInput): Promise<MindMapNode> {
    validateTitle(input.title);
    return this.changeNode(input, (node) => {
      if (node.nodeType === 'root') throw new DataError('VALIDATION', '根節點名稱請從編輯課程變更。');
      return { ...node, title: input.title };
    });
  }

  setNodeCollapsed(input: CollapseNodeInput): Promise<MindMapNode> {
    return this.changeNode(input, (node) => ({ ...node, collapsed: input.collapsed }));
  }

  setNodeBookmarked(input: BookmarkNodeInput): Promise<MindMapNode> {
    return this.changeNode(input, (node) => ({ ...node, bookmarked: input.bookmarked }));
  }

  async moveNode(input: MoveNodeInput): Promise<MindMapNode> {
    return run(() => this.db.transaction('rw', this.db.courses, this.db.mindMapNodes, async () => {
      const node = await this.db.mindMapNodes.get(input.id);
      checkRevision(node, input);
      const { tree } = await this.requireOutline(node.courseId);
      const positions = planNodeMove(tree, node.id, input.parentId, input.beforeNodeId);
      const timestamp = now();
      const updated = positions.map(({ id, parentId, order }) =>
        touch({ ...requireOutlineNode(tree, id), parentId, order }, timestamp));
      if (updated.length > 0) await this.db.mindMapNodes.bulkPut(updated);
      return updated.find((entry) => entry.id === node.id) ?? node;
    }));
  }

  async selectLessonNode(input: SelectLessonNodeInput): Promise<Lesson> {
    return run(() => this.db.transaction('rw', this.db.courses, this.db.lessons, this.db.mindMapNodes, this.db.appSettings, async () => {
      const lesson = await this.db.lessons.get(input.id);
      checkRevision(lesson, input);
      await this.requireContext(lesson.courseId, lesson.id, input.nodeId);
      const { tree } = await this.requireOutline(lesson.courseId);
      if (input.nodeId !== null) requireOutlineNode(tree, input.nodeId);
      const updated = lesson.activeNodeId === input.nodeId ? lesson : touch({ ...lesson, activeNodeId: input.nodeId });
      if (updated !== lesson) await this.db.lessons.put(updated);
      await this.db.appSettings.put({ key: 'currentContext', value: {
        courseId: lesson.courseId, lessonId: lesson.id, nodeId: input.nodeId,
      }, updatedAt: now() });
      return updated;
    }));
  }

  async moveNote(input: MoveNoteInput): Promise<SaveDraftResult> {
    validateUuid(input.clientMutationId);
    return run(() => this.db.transaction(
      'rw', [this.db.courses, this.db.lessons, this.db.mindMapNodes, this.db.classNotes, this.db.noteVersions],
      async () => {
        const receipt = await this.db.noteVersions.where('clientMutationId').equals(input.clientMutationId).first();
        if (receipt) {
          if (receipt.noteId !== input.id || receipt.reason !== 'moved' || receipt.draftId !== undefined ||
              receipt.revision !== input.expectedRevision + 1 || receipt.snapshot.nodeId !== input.nodeId) {
            throw new DataError('MUTATION_CONFLICT', '此操作識別碼已用於其他筆記或版本。');
          }
          const note = await this.db.classNotes.get(receipt.noteId);
          if (!note) throw new DataError('INVALID_REFERENCE', '保存紀錄缺少對應筆記。');
          return { note, version: receipt, replayed: true };
        }
        const previous = await this.db.classNotes.get(input.id);
        checkRevision(previous, input);
        if (previous.deletedAt !== null) throw new DataError('INVALID_REFERENCE', '已移除的筆記無法歸位。');
        await this.requireContext(previous.courseId, previous.lessonId, input.nodeId);
        const { tree } = await this.requireOutline(previous.courseId);
        if (input.nodeId !== null) requireOutlineNode(tree, input.nodeId);
        if (previous.nodeId === input.nodeId) throw new DataError('VALIDATION', '筆記已位於所選節點。');
        const original = await this.db.noteVersions.get(previous.originalVersionId);
        const latest = await this.db.noteVersions.get(previous.latestVersionId);
        if (!original || !latest || original.noteId !== previous.id || latest.noteId !== previous.id) {
          throw new DataError('INVALID_REFERENCE', '筆記歷史版本缺少必要資料，請先確認備份。');
        }
        const timestamp = now();
        const versionId = crypto.randomUUID();
        const note = touch({ ...previous, nodeId: input.nodeId, latestVersionId: versionId }, timestamp);
        const version: NoteVersion = {
          id: versionId, noteId: note.id, revision: note.revision, snapshot: snapshotNote(note),
          reason: 'moved', createdAt: timestamp, clientMutationId: input.clientMutationId,
        };
        await this.db.classNotes.put(note);
        await this.db.noteVersions.add(version);
        return { note, version, replayed: false };
      },
    ));
  }

  async updateCourse(input: UpdateCourseInput): Promise<Course> {
    validateTitle(input.title);
    return run(() => this.db.transaction('rw', this.db.courses, this.db.mindMapNodes, async () => {
      const course = await this.requireCourse(input.id);
      checkRevision(course, input);
      const root = course.rootNodeId ? await this.db.mindMapNodes.get(course.rootNodeId) : undefined;
      if (!root || root.courseId !== course.id || root.nodeType !== 'root' || root.deletedAt !== null) {
        throw new DataError('INVALID_REFERENCE', '課程缺少有效根節點。');
      }
      const updated = touch({ ...course, title: input.title, description: input.description });
      await this.db.courses.put(updated);
      if (root.title !== input.title) await this.db.mindMapNodes.put(touch({ ...root, title: input.title }));
      return updated;
    }));
  }

  async updateLesson(input: UpdateLessonInput): Promise<Lesson> {
    validateTitle(input.title);
    validateLocalDate(input.localDate);
    return run(() => this.db.transaction('rw', this.db.courses, this.db.lessons, this.db.mindMapNodes, this.db.appSettings, async () => {
      const lesson = await this.db.lessons.get(input.id);
      checkRevision(lesson, input);
      await this.requireContext(lesson.courseId, lesson.id, input.activeNodeId);
      const updated = touch({ ...lesson, title: input.title, localDate: input.localDate,
        activeNodeId: input.activeNodeId, summary: input.summary });
      await this.db.lessons.put(updated);
      const current = await this.db.appSettings.get('currentContext');
      if (current && typeof current.value === 'object' && current.value !== null && !Array.isArray(current.value) &&
          current.value.lessonId === lesson.id) {
        await this.db.appSettings.put({ key: 'currentContext', value: {
          courseId: lesson.courseId, lessonId: lesson.id, nodeId: updated.activeNodeId,
        }, updatedAt: now() });
      }
      return updated;
    }));
  }

  async setCourseStatus(input: StatusInput): Promise<Course> {
    return run(() => this.db.transaction('rw', this.db.courses, this.db.appSettings, async () => {
      const course = await this.db.courses.get(input.id);
      checkRevision(course, input);
      if (course.deletedAt !== null) throw new DataError('INVALID_REFERENCE', '請先還原已移除課程。');
      const updated = touch({ ...course, status: input.status });
      await this.db.courses.put(updated);
      if (input.status === 'archived') await this.clearCurrentContext(course.id);
      return updated;
    }));
  }

  async setLessonStatus(input: StatusInput): Promise<Lesson> {
    return run(() => this.db.transaction('rw', this.db.courses, this.db.lessons, this.db.appSettings, async () => {
      const lesson = await this.db.lessons.get(input.id);
      checkRevision(lesson, input);
      await this.requireCourse(lesson.courseId);
      if (lesson.deletedAt !== null) throw new DataError('INVALID_REFERENCE', '請先還原已移除課次。');
      const updated = touch({ ...lesson, status: input.status });
      await this.db.lessons.put(updated);
      if (input.status === 'archived') await this.clearCurrentContext(lesson.courseId, lesson.id);
      return updated;
    }));
  }

  async setCourseDeleted(input: DeletionInput): Promise<Course> {
    return run(() => this.db.transaction('rw', this.db.courses, this.db.appSettings, async () => {
      const course = await this.db.courses.get(input.id);
      checkRevision(course, input);
      const updated = touch({ ...course, deletedAt: input.deleted ? now() : null });
      await this.db.courses.put(updated);
      if (input.deleted) await this.clearCurrentContext(course.id);
      return updated;
    }));
  }

  async setLessonDeleted(input: DeletionInput): Promise<Lesson> {
    return run(() => this.db.transaction('rw', this.db.courses, this.db.lessons, this.db.appSettings, async () => {
      const lesson = await this.db.lessons.get(input.id);
      checkRevision(lesson, input);
      await this.requireCourse(lesson.courseId);
      const updated = touch({ ...lesson, deletedAt: input.deleted ? now() : null });
      await this.db.lessons.put(updated);
      if (input.deleted) await this.clearCurrentContext(lesson.courseId, lesson.id);
      return updated;
    }));
  }

  private async clearCurrentContext(courseId: string, lessonId?: string): Promise<void> {
    const current = await this.db.appSettings.get('currentContext');
    const value = current?.value;
    if (value && typeof value === 'object' && !Array.isArray(value) &&
        value.courseId === courseId && (lessonId === undefined || value.lessonId === lessonId)) {
      await this.db.appSettings.delete('currentContext');
    }
  }

  async recordVisit(courseId: string, lessonId?: string): Promise<void> {
    return run(() => this.db.transaction('rw', this.db.courses, this.db.lessons, this.db.mindMapNodes, this.db.appSettings, async () => {
      await this.requireCourse(courseId);
      const timestamp = now();
      let nodeId: string | null = null;
      if (lessonId !== undefined) {
        const lesson = await this.db.lessons.get(lessonId);
        await this.requireContext(courseId, lessonId, null);
        const node = lesson?.activeNodeId ? await this.db.mindMapNodes.get(lesson.activeNodeId) : undefined;
        nodeId = node && node.courseId === courseId && node.deletedAt === null ? node.id : null;
        await this.db.appSettings.put({ key: 'recent-lesson:' + lessonId, value: timestamp, updatedAt: timestamp });
      }
      await this.db.appSettings.put({ key: 'recent-course:' + courseId, value: timestamp, updatedAt: timestamp });
      await this.db.appSettings.put({ key: 'currentContext', value: {
        courseId, lessonId: lessonId ?? null, nodeId,
      }, updatedAt: timestamp });
    }));
  }

  getCourse(id: string) { return run(() => this.db.courses.get(id)); }
  getLesson(id: string) { return run(() => this.db.lessons.get(id)); }
  getNode(id: string) { return run(() => this.db.mindMapNodes.get(id)); }
  getDraft(id: string) { return run(() => this.db.drafts.get(id)); }
  getNote(id: string) { return run(() => this.db.classNotes.get(id)); }

  listDrafts(lessonId: string) {
    return run(() => this.db.drafts.where('lessonId').equals(lessonId).sortBy('updatedAt'));
  }

  listNotes(lessonId: string) {
    return run(() => this.db.classNotes.where('lessonId').equals(lessonId)
      .filter((note) => note.deletedAt === null).sortBy('createdAt'));
  }

  listDeletedNotes(lessonId: string) {
    return run(() => this.db.classNotes.where('lessonId').equals(lessonId)
      .filter((note) => note.deletedAt !== null).sortBy('createdAt'));
  }

  async setNoteDeleted(input: DeletionInput): Promise<ClassNote> {
    return run(() => this.db.transaction(
      'rw', [this.db.courses, this.db.lessons, this.db.mindMapNodes, this.db.classNotes, this.db.noteVersions],
      async () => {
        const note = await this.db.classNotes.get(input.id);
        checkRevision(note, input);
        await this.requireContext(note.courseId, note.lessonId, input.deleted ? null : note.nodeId);
        if ((note.deletedAt !== null) === input.deleted) return note;
        const timestamp = now();
        if (input.deleted) {
          const removed = touch({ ...note, deletedAt: timestamp }, timestamp);
          await this.db.classNotes.put(removed);
          return removed;
        }
        const original = await this.db.noteVersions.get(note.originalVersionId);
        const latest = await this.db.noteVersions.get(note.latestVersionId);
        if (!original || !latest || original.noteId !== note.id || latest.noteId !== note.id) {
          throw new DataError('INVALID_REFERENCE', '筆記歷史版本缺少必要資料，請先確認備份。');
        }
        const versionId = crypto.randomUUID();
        const restored = touch({ ...note, deletedAt: null, latestVersionId: versionId }, timestamp);
        await this.db.classNotes.put(restored);
        await this.db.noteVersions.add({
          id: versionId, noteId: note.id, revision: restored.revision, snapshot: snapshotNote(restored),
          reason: 'restored', createdAt: timestamp, clientMutationId: crypto.randomUUID(),
        });
        return restored;
      },
    ));
  }

  async getScripturePreferences(): Promise<ScripturePreferences> {
    return run(() => this.db.transaction('r', [this.db.appSettings, this.db.scriptures, this.db.scriptureAliases], async () => {
      const [common, recent, keepSource, scriptures, aliases] = await Promise.all([
        this.db.appSettings.get('commonScriptureNames'), this.db.appSettings.get('recentScriptureNames'),
        this.db.appSettings.get('keepCitationSource'), this.db.scriptures.toArray(), this.db.scriptureAliases.toArray(),
      ]);
      const activeIds = new Set(scriptures.filter((entry) => entry.deletedAt === null).map((entry) => entry.id));
      return {
        common: readScriptureNames(common?.value, DEFAULT_COMMON_SCRIPTURES),
        recent: readScriptureNames(recent?.value),
        keepSource: keepSource?.value === true,
        aliases: uniqueScriptureNames(aliases.filter((alias) => alias.deletedAt === null && activeIds.has(alias.scriptureId)).map((alias) => alias.alias)),
      };
    }));
  }

  private async rememberScriptureAlias(name: string, timestamp: string): Promise<void> {
    const title = name.trim();
    const normalizedAlias = normalizeScriptureName(title);
    if (!normalizedAlias) return;
    const aliases = await this.db.scriptureAliases.where('normalizedAlias').equals(normalizedAlias).toArray();
    for (const alias of aliases) {
      const scripture = await this.db.scriptures.get(alias.scriptureId);
      if (alias.deletedAt === null && scripture?.deletedAt === null) return;
    }
    const scripture = { ...newEntity(timestamp), title, catalogSource: '手動輸入名稱（待查）' };
    await this.db.scriptures.add(scripture);
    await this.db.scriptureAliases.add({ ...newEntity(timestamp), scriptureId: scripture.id, alias: title, normalizedAlias });
  }

  async setCommonScripture(name: string, enabled: boolean): Promise<void> {
    const title = name.trim();
    if (!title) throw new DataError('VALIDATION', '請輸入典籍名稱。');
    return run(() => this.db.transaction('rw', [this.db.appSettings, this.db.scriptures, this.db.scriptureAliases], async () => {
      const setting = await this.db.appSettings.get('commonScriptureNames');
      const current = readScriptureNames(setting?.value, DEFAULT_COMMON_SCRIPTURES);
      const names = enabled ? uniqueScriptureNames([...current, title]) :
        current.filter((entry) => normalizeScriptureName(entry) !== normalizeScriptureName(title));
      if (names.length > MAX_SCRIPTURE_SHORTCUTS) throw new DataError('VALIDATION', '常用典籍最多可設定 8 個。');
      const timestamp = now();
      if (enabled) await this.rememberScriptureAlias(title, timestamp);
      await this.db.appSettings.put({ key: 'commonScriptureNames', value: names, updatedAt: timestamp });
    }));
  }

  async setKeepCitationSource(enabled: boolean): Promise<void> {
    await run(() => this.db.appSettings.put({ key: 'keepCitationSource', value: enabled, updatedAt: now() }));
  }

  private async rememberRecentScripture(name: string, timestamp: string): Promise<void> {
    if (name.trim() === '') return;
    await this.rememberScriptureAlias(name, timestamp);
    const current = await this.db.appSettings.get('recentScriptureNames');
    const names = uniqueScriptureNames([name, ...readScriptureNames(current?.value)]).slice(0, MAX_SCRIPTURE_SHORTCUTS);
    await this.db.appSettings.put({ key: 'recentScriptureNames', value: names, updatedAt: timestamp });
  }

  listVersions(noteId: string) {
    return run(() => this.db.noteVersions.where('noteId').equals(noteId).sortBy('revision'));
  }

  private async requireCourse(courseId: string): Promise<Course> {
    const course = await this.db.courses.get(courseId);
    if (!course || course.deletedAt !== null || course.status !== 'active') {
      throw new DataError('INVALID_REFERENCE', '課程不存在、已刪除或已封存。');
    }
    return course;
  }

  private async requireNode(courseId: string, nodeId: string | null): Promise<void> {
    if (nodeId === null) return;
    const node = await this.db.mindMapNodes.get(nodeId);
    if (!node || node.courseId !== courseId || node.deletedAt !== null) {
      throw new DataError('INVALID_REFERENCE', '節點不存在、已刪除或不屬於同一課程。');
    }
  }

  private async requireContext(courseId: string, lessonId: string, nodeId: string | null): Promise<void> {
    await this.requireCourse(courseId);
    const lesson = await this.db.lessons.get(lessonId);
    if (!lesson || lesson.courseId !== courseId || lesson.deletedAt !== null || lesson.status === 'archived') {
      throw new DataError('INVALID_REFERENCE', '課次不存在、已刪除、已封存或不屬於同一課程。');
    }
    await this.requireNode(courseId, nodeId);
  }

  private async requireEditBase(input: Pick<Draft, 'editingNoteId' | 'baseNoteRevision' | 'courseId' | 'lessonId'>, requireCurrent: boolean): Promise<ClassNote | undefined> {
    if (input.editingNoteId === null) {
      if (input.baseNoteRevision !== null) throw new DataError('VALIDATION', '新增筆記不能指定編輯基準版本。');
      return undefined;
    }
    const note = await this.db.classNotes.get(input.editingNoteId);
    if (!note || note.deletedAt !== null || note.courseId !== input.courseId || note.lessonId !== input.lessonId) {
      throw new DataError('INVALID_REFERENCE', '原筆記不存在、已刪除或不屬於目前課次。');
    }
    if (input.baseNoteRevision === null || !Number.isInteger(input.baseNoteRevision) || input.baseNoteRevision < 1 || input.baseNoteRevision > note.revision) {
      throw new DataError('VALIDATION', '編輯基準版本無效。');
    }
    if (requireCurrent && note.revision !== input.baseNoteRevision) {
      throw new DataError('REVISION_CONFLICT', '筆記已在其他操作中變更，草稿需重新核對。');
    }
    return note;
  }

  async writeDraft(input: WriteDraftInput): Promise<Draft> {
    validateUuid(input.id);
    validateUuid(input.clientMutationId);
    validateNoteFields(input.noteType, input.fields, false);
    const request = { ...input, fields: copyNoteFields(input.fields) };
    return run(() => this.db.transaction(
      'rw', [this.db.courses, this.db.lessons, this.db.mindMapNodes, this.db.classNotes, this.db.drafts, this.db.noteVersions],
      async () => {
        await this.requireContext(request.courseId, request.lessonId, request.nodeId);
        const consumed = await this.db.noteVersions.where('clientMutationId').equals(request.clientMutationId).first();
        const consumedDraft = await this.db.noteVersions.where('draftId').equals(request.id).first();
        if (consumed || consumedDraft) {
          throw new DataError('MUTATION_CONFLICT', '此操作已保存，請重新建立草稿。');
        }
        const existing = await this.db.drafts.get(request.id);
        if ((existing?.revision ?? null) !== request.expectedDraftRevision) {
          throw new DataError('REVISION_CONFLICT', '草稿版本已變更，請重新讀取。');
        }
        if (existing && (
          existing.clientMutationId !== request.clientMutationId || existing.courseId !== request.courseId ||
          existing.lessonId !== request.lessonId || existing.editingNoteId !== request.editingNoteId ||
          existing.baseNoteRevision !== request.baseNoteRevision
        )) {
          throw new DataError('MUTATION_CONFLICT', '草稿操作及其原始編輯基準不可變更。');
        }
        // A stale edit remains recoverable as a draft. Only publishing it requires a current base.
        await this.requireEditBase(request, false);
        const draft: Draft = {
          id: request.id, clientMutationId: request.clientMutationId, courseId: request.courseId,
          lessonId: request.lessonId, nodeId: request.nodeId, editingNoteId: request.editingNoteId,
          baseNoteRevision: request.baseNoteRevision, noteType: request.noteType, entryMode: request.entryMode,
          fields: request.fields, updatedAt: now(), revision: (existing?.revision ?? 0) + 1,
        };
        await this.db.drafts.put(draft);
        return draft;
      },
    ));
  }

  async saveDraft(input: SaveDraftInput): Promise<SaveDraftResult> {
    validateUuid(input.draftId);
    validateUuid(input.clientMutationId);
    return run(() => this.db.transaction(
      'rw', [this.db.courses, this.db.lessons, this.db.mindMapNodes, this.db.classNotes, this.db.noteVersions, this.db.drafts, this.db.appSettings, this.db.scriptures, this.db.scriptureAliases],
      async () => {
        const receipt = await this.db.noteVersions.where('clientMutationId').equals(input.clientMutationId).first();
        if (receipt) {
          if (receipt.draftId !== input.draftId || receipt.draftRevision !== input.expectedDraftRevision) {
            throw new DataError('MUTATION_CONFLICT', '此保存識別碼已用於另一份草稿或版本。');
          }
          const note = await this.db.classNotes.get(receipt.noteId);
          if (!note) throw new DataError('INVALID_REFERENCE', '保存紀錄缺少對應筆記。');
          return { note, version: receipt, replayed: true };
        }

        const draft = await this.db.drafts.get(input.draftId);
        if (!draft) throw new DataError('NOT_FOUND', '找不到尚未保存的草稿。');
        if (draft.clientMutationId !== input.clientMutationId) {
          throw new DataError('MUTATION_CONFLICT', '保存操作不屬於這份草稿。');
        }
        if (draft.revision !== input.expectedDraftRevision) {
          throw new DataError('REVISION_CONFLICT', '草稿已有較新版本，請重新讀取再保存。');
        }
        validateNoteFields(draft.noteType, draft.fields, true);
        await this.requireContext(draft.courseId, draft.lessonId, draft.nodeId);
        const previous = await this.requireEditBase(draft, true);
        if (previous) {
          const original = await this.db.noteVersions.get(previous.originalVersionId);
          const latest = await this.db.noteVersions.get(previous.latestVersionId);
          if (!original || !latest || original.noteId !== previous.id || latest.noteId !== previous.id) {
            throw new DataError('INVALID_REFERENCE', '筆記歷史版本缺少必要資料，請先確認備份。');
          }
        }
        const timestamp = now();
        const versionId = crypto.randomUUID();
        const changed = previous ? !sameNoteContent(previous, draft.noteType, draft.fields) : true;
        const { id, createdAt, deletedAt } = previous ?? newEntity(timestamp);
        const note: ClassNote = {
          id, createdAt, deletedAt,
          ...copyNoteFields(draft.fields),
          courseId: draft.courseId, lessonId: draft.lessonId, nodeId: draft.nodeId,
          noteType: draft.noteType,
          searchStatus: previous ? editedSearchStatus(previous, draft.noteType, changed) : draft.noteType === 'citation' ? 'Pending' : 'NA',
          syncStatus: 'Local',
          updatedAt: timestamp, revision: (previous?.revision ?? 0) + 1,
          contentRevision: (previous?.contentRevision ?? 0) + (changed ? 1 : 0),
          originalVersionId: previous?.originalVersionId ?? versionId,
          latestVersionId: versionId,
          clientMutationId: previous?.clientMutationId ?? draft.clientMutationId,
        };
        const version: NoteVersion = {
          id: versionId, noteId: note.id, revision: note.revision, snapshot: snapshotNote(note),
          reason: previous ? (!changed && previous.nodeId !== draft.nodeId ? 'moved' : 'edited') : 'created',
          createdAt: timestamp, clientMutationId: draft.clientMutationId,
          draftId: draft.id, draftRevision: draft.revision,
        };
        if (previous) await this.db.classNotes.put(note);
        else await this.db.classNotes.add(note);
        await this.db.noteVersions.add(version);
        if (note.noteType === 'citation' && note.sourceHint) await this.rememberRecentScripture(note.sourceHint, timestamp);
        await this.db.drafts.delete(draft.id);
        return { note, version, replayed: false };
      },
    ));
  }
}
