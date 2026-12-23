import type { LocalRepository, SaveDraftInput, WriteDraftInput } from './local-repository';

/** UI-facing use cases. The caller receives success only after the repository transaction commits. */
export class Notebook {
  constructor(private readonly repository: LocalRepository) {}

  open() { return this.repository.open(); }
  close() { this.repository.close(); }
  createCourse(input: Parameters<LocalRepository['createCourse']>[0]) { return this.repository.createCourse(input); }
  createLesson(input: Parameters<LocalRepository['createLesson']>[0]) { return this.repository.createLesson(input); }
  listCourses() { return this.repository.listCourses(); }
  getCourseOverview(id: string) { return this.repository.getCourseOverview(id); }
  listNodes(courseId: string) { return this.repository.listNodes(courseId); }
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
  listVersions(noteId: string) { return this.repository.listVersions(noteId); }
}
