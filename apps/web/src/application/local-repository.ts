import type { ClassNote, Course, Draft, EntryMode, Lesson, MindMapNode, NoteFields, NoteType, NoteVersion, UUID } from '../domain/entities';
import type { ScripturePreferences } from '../domain/scripture-preferences';

export interface CreateCourseInput {
  title: string;
  description?: string;
  sourceKind?: 'manual' | 'demo';
}

export interface CreateLessonInput {
  courseId: UUID;
  title: string;
  localDate: string;
  activeNodeId?: UUID | null;
  summary?: string;
}

export interface RevisionInput {
  id: UUID;
  expectedRevision: number;
}

export interface UpdateCourseInput extends RevisionInput {
  title: string;
  description?: string;
}

export interface UpdateLessonInput extends RevisionInput {
  title: string;
  localDate: string;
  activeNodeId: UUID | null;
  summary?: string;
}

export interface StatusInput extends RevisionInput {
  status: 'active' | 'archived';
}

export interface DeletionInput extends RevisionInput {
  deleted: boolean;
}

export interface CreateNodeInput {
  courseId: UUID;
  parentId: UUID;
  title: string;
}

export interface RenameNodeInput extends RevisionInput {
  title: string;
}

export interface MoveNodeInput extends RevisionInput {
  parentId: UUID;
  beforeNodeId: UUID | null;
}

export interface CollapseNodeInput extends RevisionInput {
  collapsed: boolean;
}

export interface BookmarkNodeInput extends RevisionInput {
  bookmarked: boolean;
}

export interface SelectLessonNodeInput extends RevisionInput {
  nodeId: UUID | null;
}

export interface MoveNoteInput extends RevisionInput {
  nodeId: UUID | null;
  clientMutationId: UUID;
}

export interface LessonOverview {
  lesson: Lesson;
  noteCount: number;
  unclassifiedCount: number;
  draftCount: number;
  lastUsedAt?: string;
}

export interface CourseOverview {
  course: Course;
  lessons: LessonOverview[];
  noteCount: number;
  unclassifiedCount: number;
  draftCount: number;
  childNodeCount: number;
  lastUsedAt?: string;
}

export interface WriteDraftInput {
  id: UUID;
  clientMutationId: UUID;
  courseId: UUID;
  lessonId: UUID;
  nodeId: UUID | null;
  editingNoteId: UUID | null;
  baseNoteRevision: number | null;
  expectedDraftRevision: number | null;
  noteType: NoteType;
  entryMode?: EntryMode;
  fields: NoteFields;
}

export interface SaveDraftInput {
  draftId: UUID;
  clientMutationId: UUID;
  expectedDraftRevision: number;
}

export interface SaveDraftResult {
  note: ClassNote;
  version: NoteVersion;
  replayed: boolean;
}

export interface LocalRepository {
  open(): Promise<void>;
  checkStorage(): Promise<void>;
  close(): void;
  createCourse(input: CreateCourseInput): Promise<Course>;
  createLesson(input: CreateLessonInput): Promise<Lesson>;
  listCourses(): Promise<CourseOverview[]>;
  getCourseOverview(id: UUID): Promise<CourseOverview | undefined>;
  listNodes(courseId: UUID): Promise<MindMapNode[]>;
  createNode(input: CreateNodeInput): Promise<MindMapNode>;
  renameNode(input: RenameNodeInput): Promise<MindMapNode>;
  moveNode(input: MoveNodeInput): Promise<MindMapNode>;
  setNodeCollapsed(input: CollapseNodeInput): Promise<MindMapNode>;
  setNodeBookmarked(input: BookmarkNodeInput): Promise<MindMapNode>;
  selectLessonNode(input: SelectLessonNodeInput): Promise<Lesson>;
  moveNote(input: MoveNoteInput): Promise<SaveDraftResult>;
  updateCourse(input: UpdateCourseInput): Promise<Course>;
  updateLesson(input: UpdateLessonInput): Promise<Lesson>;
  setCourseStatus(input: StatusInput): Promise<Course>;
  setLessonStatus(input: StatusInput): Promise<Lesson>;
  setCourseDeleted(input: DeletionInput): Promise<Course>;
  setLessonDeleted(input: DeletionInput): Promise<Lesson>;
  recordVisit(courseId: UUID, lessonId?: UUID): Promise<void>;
  getCourse(id: UUID): Promise<Course | undefined>;
  getLesson(id: UUID): Promise<Lesson | undefined>;
  getNode(id: UUID): Promise<MindMapNode | undefined>;
  writeDraft(input: WriteDraftInput): Promise<Draft>;
  getDraft(id: UUID): Promise<Draft | undefined>;
  listDrafts(lessonId: UUID): Promise<Draft[]>;
  saveDraft(input: SaveDraftInput): Promise<SaveDraftResult>;
  getNote(id: UUID): Promise<ClassNote | undefined>;
  listNotes(lessonId: UUID): Promise<ClassNote[]>;
  listDeletedNotes(lessonId: UUID): Promise<ClassNote[]>;
  setNoteDeleted(input: DeletionInput): Promise<ClassNote>;
  getScripturePreferences(): Promise<ScripturePreferences>;
  setCommonScripture(name: string, enabled: boolean): Promise<void>;
  setKeepCitationSource(enabled: boolean): Promise<void>;
  listVersions(noteId: UUID): Promise<NoteVersion[]>;
}
