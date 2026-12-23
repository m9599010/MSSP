import type {
  CreateCourseInput, CreateLessonInput, LocalRepository, SaveDraftInput, SaveDraftResult, WriteDraftInput,
} from '../../application/local-repository';
import type { BaseEntity, ClassNote, Course, Draft, Lesson, MindMapNode, NoteVersion } from '../../domain/entities';
import { DataError } from '../../domain/data-errors';
import {
  copyNoteFields, editedSearchStatus, sameNoteContent, snapshotNote,
  validateLocalDate, validateNoteFields, validateTitle, validateUuid,
} from '../../domain/note-rules';
import { DharmaNoteDatabase } from './database';

function now(): string {
  return new Date().toISOString();
}

function newEntity(timestamp: string): BaseEntity {
  return { id: crypto.randomUUID(), createdAt: timestamp, updatedAt: timestamp, revision: 1, deletedAt: null };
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

  close(): void {
    this.db.close();
  }

  async createCourse(input: CreateCourseInput): Promise<Course> {
    validateTitle(input.title);
    return run(() => this.db.transaction('rw', this.db.courses, this.db.mindMapNodes, async () => {
      const timestamp = now();
      const course: Course = {
        ...newEntity(timestamp), title: input.title, description: input.description,
        status: 'active', rootNodeId: null, language: 'zh-TW',
      };
      const root: MindMapNode = {
        ...newEntity(timestamp), courseId: course.id, parentId: null,
        title: course.title, nodeType: 'root', sectionId: null, order: 0,
        collapsed: false, bookmarked: false, sourceKind: 'manual',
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
        localDate: input.localDate, order, activeNodeId,
      };
      await this.db.lessons.add(lesson);
      return lesson;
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
    if (!lesson || lesson.courseId !== courseId || lesson.deletedAt !== null) {
      throw new DataError('INVALID_REFERENCE', '課次不存在、已刪除或不屬於同一課程。');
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
          baseNoteRevision: request.baseNoteRevision, noteType: request.noteType,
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
      'rw', [this.db.courses, this.db.lessons, this.db.mindMapNodes, this.db.classNotes, this.db.noteVersions, this.db.drafts],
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
        await this.db.drafts.delete(draft.id);
        return { note, version, replayed: false };
      },
    ));
  }
}
