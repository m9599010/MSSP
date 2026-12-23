import type { ClassNote, Course, Draft, Lesson, MindMapNode, NoteFields, NoteType, NoteVersion, UUID } from '../domain/entities';

export interface CreateCourseInput {
  title: string;
  description?: string;
}

export interface CreateLessonInput {
  courseId: UUID;
  title: string;
  localDate: string;
  activeNodeId?: UUID | null;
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
  close(): void;
  createCourse(input: CreateCourseInput): Promise<Course>;
  createLesson(input: CreateLessonInput): Promise<Lesson>;
  getCourse(id: UUID): Promise<Course | undefined>;
  getLesson(id: UUID): Promise<Lesson | undefined>;
  getNode(id: UUID): Promise<MindMapNode | undefined>;
  writeDraft(input: WriteDraftInput): Promise<Draft>;
  getDraft(id: UUID): Promise<Draft | undefined>;
  listDrafts(lessonId: UUID): Promise<Draft[]>;
  saveDraft(input: SaveDraftInput): Promise<SaveDraftResult>;
  getNote(id: UUID): Promise<ClassNote | undefined>;
  listNotes(lessonId: UUID): Promise<ClassNote[]>;
  listVersions(noteId: UUID): Promise<NoteVersion[]>;
}
