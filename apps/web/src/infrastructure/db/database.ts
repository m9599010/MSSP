import Dexie, { type Table } from 'dexie';
import type {
  AppSetting, Attachment, CitationReference, ClassNote, Course, Draft, Lesson,
  MindMapNode, NoteVersion, Scripture, ScriptureAlias, ScriptureSection,
} from '../../domain/entities';

export const DATABASE_NAME = 'DharmaNote';
export const DATABASE_VERSION = 1;

export const schemaV1 = {
  courses: 'id,status,updatedAt',
  lessons: 'id,courseId,[courseId+localDate]',
  scriptures: 'id,title,canonicalId',
  scriptureAliases: 'id,scriptureId,normalizedAlias,&[scriptureId+normalizedAlias]',
  scriptureSections: 'id,scriptureId,parentId,[scriptureId+order]',
  mindMapNodes: 'id,courseId,parentId,[courseId+order],[parentId+order]',
  classNotes: 'id,courseId,lessonId,nodeId,searchStatus,noteType,[courseId+searchStatus],[lessonId+createdAt],&clientMutationId',
  noteVersions: 'id,noteId,&[noteId+revision],&clientMutationId,&draftId',
  drafts: 'id,courseId,lessonId,editingNoteId,updatedAt,&clientMutationId',
  citationReferences: 'id,noteId,courseId,verificationStatus,candidateId',
  attachments: 'id,courseId,nodeId,sha256',
  appSettings: 'key,updatedAt',
} as const;

export class DharmaNoteDatabase extends Dexie {
  courses!: Table<Course, string>;
  lessons!: Table<Lesson, string>;
  scriptures!: Table<Scripture, string>;
  scriptureAliases!: Table<ScriptureAlias, string>;
  scriptureSections!: Table<ScriptureSection, string>;
  mindMapNodes!: Table<MindMapNode, string>;
  classNotes!: Table<ClassNote, string>;
  noteVersions!: Table<NoteVersion, string>;
  drafts!: Table<Draft, string>;
  citationReferences!: Table<CitationReference, string>;
  attachments!: Table<Attachment, string>;
  appSettings!: Table<AppSetting, string>;

  constructor(name = DATABASE_NAME) {
    super(name);
    this.version(DATABASE_VERSION).stores(schemaV1);
  }
}
