import type { LocalRepository, SaveDraftInput, WriteDraftInput } from './local-repository';

/** UI-facing use cases. The caller receives success only after the repository transaction commits. */
export class Notebook {
  constructor(private readonly repository: LocalRepository) {}

  open() { return this.repository.open(); }
  checkStorage() { return this.repository.checkStorage(); }
  close() { this.repository.close(); }
  createCourse(input: Parameters<LocalRepository['createCourse']>[0]) { return this.repository.createCourse(input); }
  createLesson(input: Parameters<LocalRepository['createLesson']>[0]) { return this.repository.createLesson(input); }
  listCourses() { return this.repository.listCourses(); }
  getCourseOverview(id: string) { return this.repository.getCourseOverview(id); }
  listNodes(courseId: string) { return this.repository.listNodes(courseId); }
  createNode(input: Parameters<LocalRepository['createNode']>[0]) { return this.repository.createNode(input); }
  renameNode(input: Parameters<LocalRepository['renameNode']>[0]) { return this.repository.renameNode(input); }
  moveNode(input: Parameters<LocalRepository['moveNode']>[0]) { return this.repository.moveNode(input); }
  setNodeCollapsed(input: Parameters<LocalRepository['setNodeCollapsed']>[0]) { return this.repository.setNodeCollapsed(input); }
  setNodeBookmarked(input: Parameters<LocalRepository['setNodeBookmarked']>[0]) { return this.repository.setNodeBookmarked(input); }
  selectLessonNode(input: Parameters<LocalRepository['selectLessonNode']>[0]) { return this.repository.selectLessonNode(input); }
  moveNote(input: Parameters<LocalRepository['moveNote']>[0]) { return this.repository.moveNote(input); }
  updateCourse(input: Parameters<LocalRepository['updateCourse']>[0]) { return this.repository.updateCourse(input); }
  updateLesson(input: Parameters<LocalRepository['updateLesson']>[0]) { return this.repository.updateLesson(input); }
  setCourseStatus(input: Parameters<LocalRepository['setCourseStatus']>[0]) { return this.repository.setCourseStatus(input); }
  setLessonStatus(input: Parameters<LocalRepository['setLessonStatus']>[0]) { return this.repository.setLessonStatus(input); }
  setCourseDeleted(input: Parameters<LocalRepository['setCourseDeleted']>[0]) { return this.repository.setCourseDeleted(input); }
  setLessonDeleted(input: Parameters<LocalRepository['setLessonDeleted']>[0]) { return this.repository.setLessonDeleted(input); }
  recordVisit(courseId: string, lessonId?: string) { return this.repository.recordVisit(courseId, lessonId); }
  getCourse(id: string) { return this.repository.getCourse(id); }
  getLesson(id: string) { return this.repository.getLesson(id); }
  getNode(id: string) { return this.repository.getNode(id); }
  writeDraft(input: WriteDraftInput) { return this.repository.writeDraft(input); }
  getDraft(id: string) { return this.repository.getDraft(id); }
  listDrafts(lessonId: string) { return this.repository.listDrafts(lessonId); }
  saveDraft(input: SaveDraftInput) { return this.repository.saveDraft(input); }
  getNote(id: string) { return this.repository.getNote(id); }
  listNotes(lessonId: string) { return this.repository.listNotes(lessonId); }
  listDeletedNotes(lessonId: string) { return this.repository.listDeletedNotes(lessonId); }
  setNoteDeleted(input: Parameters<LocalRepository['setNoteDeleted']>[0]) { return this.repository.setNoteDeleted(input); }
  getScripturePreferences() { return this.repository.getScripturePreferences(); }
  setCommonScripture(name: string, enabled: boolean) { return this.repository.setCommonScripture(name, enabled); }
  setKeepCitationSource(enabled: boolean) { return this.repository.setKeepCitationSource(enabled); }
  listVersions(noteId: string) { return this.repository.listVersions(noteId); }
}
