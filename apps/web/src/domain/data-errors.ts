export type DataErrorCode =
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'INVALID_REFERENCE'
  | 'REVISION_CONFLICT'
  | 'MUTATION_CONFLICT'
  | 'QUOTA_EXCEEDED'
  | 'DATABASE_BLOCKED'
  | 'DATABASE_ERROR';

export class DataError extends Error {
  constructor(readonly code: DataErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    // IndexedDB already defines a DOMException named DataError; Dexie maps that name.
    this.name = 'DharmaNoteDataError';
  }
}
