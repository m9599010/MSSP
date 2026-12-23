export type UUID = string;
export type ISODateTime = string;

export interface BaseEntity {
  id: UUID;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
  revision: number;
  deletedAt: ISODateTime | null;
}

export interface Course extends BaseEntity {
  title: string;
  description?: string;
  status: 'active' | 'archived';
  rootNodeId: UUID | null;
  language: 'zh-TW';
  sourceKind?: 'manual' | 'demo';
}

export interface Lesson extends BaseEntity {
  courseId: UUID;
  localDate: string;
  title: string;
  order: number;
  activeNodeId: UUID | null;
  summary?: string;
  status?: 'active' | 'archived';
}

export interface Scripture extends BaseEntity {
  title: string;
  canonicalId?: string;
  author?: string;
  translator?: string;
  edition?: string;
  catalogSource?: string;
  sourceUrl?: string;
  license?: string;
  attribution?: string;
}

export interface ScriptureAlias extends BaseEntity {
  scriptureId: UUID;
  alias: string;
  normalizedAlias: string;
}

export interface ScriptureSection extends BaseEntity {
  scriptureId: UUID;
  parentId: UUID | null;
  title: string;
  order: number;
  text?: string;
  locator?: Locator;
  sourceVersion?: string;
  sourceUrl?: string;
  license?: string;
}

export interface MindMapNode extends BaseEntity {
  courseId: UUID;
  parentId: UUID | null;
  title: string;
  nodeType: 'root' | 'outline' | 'scripture' | 'handout' | 'topic';
  sectionId: UUID | null;
  content?: string;
  order: number;
  collapsed: boolean;
  bookmarked: boolean;
  sourceKind: 'manual' | 'scripture' | 'handout' | 'demo';
  sourceDescription?: string;
}

export type NoteType = 'citation' | 'teaching' | 'question' | 'reflection' | 'general';
export type EntryMode = 'simple' | 'detailed';
export type SearchStatus = 'NA' | 'Pending' | 'Searching' | 'Candidates' | 'Review' | 'Confirmed' | 'Unresolved';

export interface NoteFields {
  sourceHint?: string;
  fragmentStart?: string;
  fragmentEnd?: string;
  keywords: string[];
  rawNote: string;
  /** The exact unparsed quick-entry text, when present. */
  rawInput?: string;
}

export interface ClassNote extends BaseEntity, NoteFields {
  courseId: UUID;
  lessonId: UUID;
  nodeId: UUID | null;
  noteType: NoteType;
  searchStatus: SearchStatus;
  syncStatus: 'Local' | 'Pending' | 'Synced' | 'Conflict';
  contentRevision: number;
  originalVersionId: UUID;
  latestVersionId: UUID;
  clientMutationId: UUID;
}

export interface NoteSnapshot extends NoteFields {
  nodeId: UUID | null;
  noteType: NoteType;
  contentRevision: number;
}

export interface NoteVersion {
  id: UUID;
  noteId: UUID;
  revision: number;
  snapshot: NoteSnapshot;
  reason: 'created' | 'edited' | 'moved' | 'restored';
  createdAt: ISODateTime;
  /** Immutable receipt for the operation that creates this version. */
  clientMutationId: UUID;
  /** Set for a version created by committing a draft. */
  draftId?: UUID;
  draftRevision?: number;
}

export interface Draft {
  id: UUID;
  courseId: UUID;
  lessonId: UUID;
  nodeId: UUID | null;
  editingNoteId: UUID | null;
  baseNoteRevision: number | null;
  noteType: NoteType;
  entryMode?: EntryMode;
  fields: NoteFields;
  updatedAt: ISODateTime;
  revision: number;
  clientMutationId: UUID;
}

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export type Locator = { [key: string]: JsonValue };

export interface CitationReference extends BaseEntity {
  noteId: UUID;
  courseId: UUID;
  candidateId: UUID | null;
  origin: 'manual' | 'sourceAdapter';
  passageText: string;
  workTitle: string;
  workId?: string;
  author?: string;
  translator?: string;
  edition?: string;
  volume?: string;
  chapter?: string;
  locator?: Locator;
  sourceUrl?: string;
  sourceName: string;
  sourceVersion?: string;
  license?: string;
  attribution?: string;
  retrievedAt?: ISODateTime;
  verificationStatus: 'unverified' | 'verified' | 'retracted';
  confirmedAt?: ISODateTime;
  confirmedBy?: string;
  confirmedNoteRevision?: number;
  passageHash?: string;
  replacesReferenceId: UUID | null;
}

export interface Attachment extends BaseEntity {
  courseId: UUID;
  nodeId?: UUID;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  blob: Blob;
  license?: string;
  sourceDescription?: string;
}

export interface AppSetting {
  key: string;
  value: JsonValue;
  updatedAt: ISODateTime;
}
