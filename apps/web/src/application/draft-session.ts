import type { Notebook } from './notebook';
import type { WriteDraftInput } from './local-repository';
import type { Draft, EntryMode, NoteFields, NoteType } from '../domain/entities';
import { copyNoteFields } from '../domain/note-rules';

/** Serialize draft writes so a delayed autosave cannot overwrite a newer committed draft. */
export class DraftSession {
  private generation = 0;
  private writtenGeneration = 0;
  private tail: Promise<unknown> = Promise.resolve();
  private committed?: Draft;
  private finished = false;

  constructor(
    private readonly notebook: Pick<Notebook, 'writeDraft' | 'saveDraft'>,
    private input: WriteDraftInput,
    initial?: Draft,
  ) {
    this.committed = initial;
  }

  get dirty() { return !this.finished && this.generation !== this.writtenGeneration; }

  update(noteType: NoteType, fields: NoteFields, entryMode?: EntryMode) {
    this.input = { ...this.input, noteType, fields: copyNoteFields(fields), entryMode: entryMode ?? this.input.entryMode };
    this.generation += 1;
  }

  flush(): Promise<Draft> {
    const snapshot = { ...this.input, fields: copyNoteFields(this.input.fields) };
    const generation = this.generation;
    const writing = this.tail.catch(() => undefined).then(async () => {
      if (this.committed && (this.finished || generation <= this.writtenGeneration)) return this.committed;
      const draft = await this.notebook.writeDraft({ ...snapshot, expectedDraftRevision: this.committed?.revision ?? null });
      this.committed = draft;
      this.writtenGeneration = generation;
      return draft;
    });
    this.tail = writing;
    return writing;
  }

  async save() {
    const draft = await this.flush();
    const result = await this.notebook.saveDraft({
      draftId: draft.id, clientMutationId: draft.clientMutationId, expectedDraftRevision: draft.revision,
    });
    this.finished = true;
    return result;
  }
}
