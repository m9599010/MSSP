import { Notebook } from '../application/notebook';
import { DharmaNoteDatabase } from '../infrastructure/db/database';
import { DexieLocalRepository } from '../infrastructure/db/dexie-local-repository';

export function createNotebook(databaseName?: string): Notebook {
  return new Notebook(new DexieLocalRepository(new DharmaNoteDatabase(databaseName)));
}
