import type {
  CatalogTopicItem,
  CourseExerciseAllPointsResponse,
  CourseExerciseCreateRequest,
  CourseExerciseItem,
  CourseExerciseListResponse,
  CourseExercisePointsResponse,
  CourseExercisePointBulkUpsertRequest,
  CourseExercisePointUpsertRequest,
  JournalBulkUpsertRequest,
  JournalConfirmRequest,
  JournalGridResponse,
  JournalMeetingsResponse,
  JournalPointsGridResponse,
  JournalResultResponse,
  JournalUpsertRequest,
  JournalPointUpsertRequest,
  LessonFileItem,
  LessonMeetingItem,
} from "./api";

async function jsonOrNull<T>(res: Response): Promise<T | null> {
  if (!res.ok) return null;
  return res.json();
}

async function readErrorDetail(res: Response): Promise<string | null> {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
    if (Array.isArray(data?.detail)) return data.detail.map((d: any) => d?.msg ?? String(d)).join("; ");
  } catch {
    /* ignore */
  }
  return null;
}

export async function getTeacherJournalMeetings(
  courseId: string,
  meetingIds: string[]
): Promise<JournalMeetingsResponse | null> {
  const ids = Array.from(new Set(meetingIds.map((id) => String(id).trim()).filter(Boolean)));
  if (!ids.length) return { course_id: courseId, meetings: [] };
  const res = await fetch(
    `/api/teacher/courses/${courseId}/journal-meetings?meeting_ids=${encodeURIComponent(ids.join(","))}`,
    {
      credentials: "include",
      cache: "no-store",
    }
  );
  return jsonOrNull(res);
}

export async function getTeacherJournalGrid(courseId: string, meetingId: string): Promise<JournalGridResponse | null> {
  const res = await fetch(`/api/teacher/courses/${courseId}/journal?course_meeting_id=${encodeURIComponent(String(meetingId))}`, {
    credentials: "include",
    cache: "no-store",
  });
  return jsonOrNull(res);
}

export async function upsertTeacherJournalCell(
  courseId: string,
  body: JournalUpsertRequest
): Promise<{ ok: true; data: JournalGridResponse } | { ok: false; error: string }> {
  const res = await fetch(`/api/teacher/courses/${courseId}/journal`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    return { ok: false, error: (await readErrorDetail(res)) || "Yadda saxlanmadı" };
  }
  const data = (await res.json()) as JournalGridResponse;
  return { ok: true, data };
}

export async function upsertTeacherJournalCellsBulk(
  courseId: string,
  body: JournalBulkUpsertRequest
): Promise<{ ok: true; data: JournalGridResponse } | { ok: false; error: string }> {
  const res = await fetch(`/api/teacher/courses/${courseId}/journal/bulk`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    return { ok: false, error: (await readErrorDetail(res)) || "Yadda saxlanmadı" };
  }
  const data = (await res.json()) as JournalGridResponse;
  return { ok: true, data };
}

export async function getTeacherJournalQbCounts(courseId: string): Promise<{ items: { student_id: string; qb_count: number }[] } | null> {
  const res = await fetch(`/api/teacher/courses/${courseId}/qb-counts`, {
    credentials: "include",
    cache: "no-store",
  });
  return jsonOrNull(res);
}

/** Jurnalın açıldığı dərs növü konteksti (yarımqrup seminarı və s.): kollokvium/referat tələbə dairəsi buna görə təyin olunur. */
function exerciseCtQs(courseTeacherIds?: string[] | null): string {
  const ids = (courseTeacherIds ?? []).map((x) => String(x).trim()).filter(Boolean);
  return ids.length ? `&course_teacher_ids=${encodeURIComponent(ids.join(","))}` : "";
}

export async function requestTeacherExerciseUnlock(
  courseId: string,
  courseExecisesId: string,
  type: string,
  body: { message: string },
  courseTeacherIds?: string[] | null,
): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const res = await fetch(
    `/api/teacher/courses/${courseId}/course-exercises/${encodeURIComponent(courseExecisesId)}/unlock-request?type=${encodeURIComponent(type)}${exerciseCtQs(courseTeacherIds)}`,
    {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }
  );
  if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) || "Müraciət göndərilmədi" };
  const data = (await res.json()) as { message?: string };
  return { ok: true, message: String(data.message ?? body.message) };
}

export async function requestTeacherJournalUnlock(
  courseId: string,
  body: { course_meeting_id: string; message: string }
): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const res = await fetch(`/api/teacher/courses/${courseId}/journal/unlock-request`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) || "Müraciət göndərilmədi" };
  const data = (await res.json()) as { message?: string };
  return { ok: true, message: String(data.message ?? body.message) };
}

export async function confirmTeacherJournalMeeting(courseId: string, body: JournalConfirmRequest): Promise<JournalGridResponse | null> {
  const res = await fetch(`/api/teacher/courses/${courseId}/journal/confirm`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return jsonOrNull(res);
}

export type JournalCloseStatus = {
  closed: boolean;
  course_closed?: boolean;
  can_close: boolean;
  open_meeting_count: number;
  open_exercise_count: number;
  meeting_count?: number;
  reasons: string[];
  open_meetings?: { course_meeting_id: string; meeting_date?: string | null; lesson_type_az?: string | null }[];
  open_exercises?: { course_execises_id: string; start_date?: string | null; exercise_type?: string }[];
  transcript_updated?: number;
  detail?: string;
};

export async function getTeacherJournalCloseStatus(courseTeacherId: string): Promise<JournalCloseStatus | null> {
  const res = await fetch(`/api/teacher/courses/${encodeURIComponent(courseTeacherId)}/journal-close-status`, {
    credentials: "include",
    cache: "no-store",
  });
  return jsonOrNull(res);
}

export async function closeTeacherJournal(
  courseTeacherId: string,
): Promise<{ ok: true; data: JournalCloseStatus } | { ok: false; error: string }> {
  const res = await fetch(`/api/teacher/courses/${encodeURIComponent(courseTeacherId)}/journal/close`, {
    method: "POST",
    credentials: "include",
  });
  if (!res.ok) {
    return { ok: false, error: (await readErrorDetail(res)) || "Jurnal bağlanmadı" };
  }
  const data = (await res.json()) as JournalCloseStatus;
  return { ok: true, data };
}

export async function getTeacherJournalPointsGrid(courseId: string): Promise<JournalPointsGridResponse | null> {
  const res = await fetch(`/api/teacher/courses/${courseId}/journal-points`, {
    credentials: "include",
    cache: "no-store",
  });
  return jsonOrNull(res);
}

export async function upsertTeacherJournalPoint(courseId: string, body: JournalPointUpsertRequest): Promise<JournalPointsGridResponse | null> {
  const res = await fetch(`/api/teacher/courses/${courseId}/journal-points`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return jsonOrNull(res);
}

export async function getTeacherJournalResult(courseId: string): Promise<JournalResultResponse | null> {
  const res = await fetch(`/api/teacher/courses/${courseId}/journal-result`, {
    credentials: "include",
    cache: "no-store",
  });
  return jsonOrNull(res);
}

export async function getTeacherJournalResultSimple(courseId: string): Promise<JournalResultResponse | null> {
  const res = await fetch(`/api/teacher/courses/${courseId}/journal-result-simple`, {
    credentials: "include",
    cache: "no-store",
  });
  return jsonOrNull(res);
}

export async function getTeacherCourseExercises(
  courseId: string,
  type: string,
  courseTeacherIds?: string[] | null,
): Promise<CourseExerciseListResponse | null> {
  const res = await fetch(`/api/teacher/courses/${courseId}/course-exercises?type=${encodeURIComponent(type)}${exerciseCtQs(courseTeacherIds)}`, {
    credentials: "include",
    cache: "no-store",
  });
  return jsonOrNull(res);
}

export async function createTeacherCourseExercise(
  courseId: string,
  body: CourseExerciseCreateRequest,
  courseTeacherIds?: string[] | null,
): Promise<{ ok: true; item: CourseExerciseItem } | { ok: false; error: string }> {
  const qs = exerciseCtQs(courseTeacherIds).replace(/^&/, "?");
  const res = await fetch(`/api/teacher/courses/${courseId}/course-exercises${qs}`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) || "Yeni tarix əlavə olunmadı" };
  const item = (await res.json()) as CourseExerciseItem;
  return { ok: true, item };
}

export async function updateTeacherCourseExercise(
  courseId: string,
  courseExecisesId: string,
  type: string,
  startDate: string,
  courseTeacherIds?: string[] | null,
): Promise<{ ok: true; item: CourseExerciseItem } | { ok: false; error: string }> {
  const res = await fetch(
    `/api/teacher/courses/${courseId}/course-exercises/${encodeURIComponent(courseExecisesId)}?type=${encodeURIComponent(type)}${exerciseCtQs(courseTeacherIds)}`,
    {
      method: "PATCH",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ start_date: startDate }),
    },
  );
  if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) || "Tarix dəyişmədi" };
  const item = (await res.json()) as CourseExerciseItem;
  return { ok: true, item };
}

export async function deleteTeacherCourseExercise(
  courseId: string,
  courseExecisesId: string,
  type: string,
  courseTeacherIds?: string[] | null,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch(
    `/api/teacher/courses/${courseId}/course-exercises/${encodeURIComponent(courseExecisesId)}?type=${encodeURIComponent(type)}${exerciseCtQs(courseTeacherIds)}`,
    { method: "DELETE", credentials: "include" },
  );
  if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) || "Tarix silinmədi" };
  return { ok: true };
}

export async function getTeacherCourseExerciseAllPoints(
  courseId: string,
  type: string,
  courseTeacherIds?: string[] | null,
): Promise<CourseExerciseAllPointsResponse | null> {
  const res = await fetch(
    `/api/teacher/courses/${courseId}/course-exercise-points?type=${encodeURIComponent(type)}${exerciseCtQs(courseTeacherIds)}`,
    { credentials: "include", cache: "no-store" }
  );
  return jsonOrNull(res);
}

export async function getTeacherCourseExercisePoints(
  courseId: string,
  type: string,
  courseExecisesId: string,
  courseTeacherIds?: string[] | null,
): Promise<CourseExercisePointsResponse | null> {
  const res = await fetch(
    `/api/teacher/courses/${courseId}/course-exercises/${courseExecisesId}/points?type=${encodeURIComponent(type)}${exerciseCtQs(courseTeacherIds)}`,
    { credentials: "include", cache: "no-store" }
  );
  return jsonOrNull(res);
}

export async function upsertTeacherCourseExercisePoint(
  courseId: string,
  type: string,
  courseExecisesId: string,
  body: CourseExercisePointUpsertRequest,
  courseTeacherIds?: string[] | null,
): Promise<CourseExercisePointsResponse | null> {
  const res = await fetch(
    `/api/teacher/courses/${courseId}/course-exercises/${courseExecisesId}/points?type=${encodeURIComponent(type)}${exerciseCtQs(courseTeacherIds)}`,
    {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }
  );
  return jsonOrNull(res);
}

export async function upsertTeacherCourseExercisePointsBulk(
  courseId: string,
  type: string,
  courseExecisesId: string,
  body: CourseExercisePointBulkUpsertRequest,
  courseTeacherIds?: string[] | null,
): Promise<CourseExercisePointsResponse | null> {
  const res = await fetch(
    `/api/teacher/courses/${courseId}/course-exercises/${courseExecisesId}/points/bulk?type=${encodeURIComponent(type)}${exerciseCtQs(courseTeacherIds)}`,
    {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }
  );
  return jsonOrNull(res);
}

export async function confirmTeacherCourseExercise(
  courseId: string,
  type: string,
  courseExecisesId: string,
  courseTeacherIds?: string[] | null,
): Promise<{ ok: true; data: CourseExercisePointsResponse } | { ok: false; error: string }> {
  try {
    const res = await fetch(
      `/api/teacher/courses/${courseId}/course-exercises/${courseExecisesId}/confirm?type=${encodeURIComponent(type)}${exerciseCtQs(courseTeacherIds)}`,
      {
        method: "POST",
        credentials: "include",
      }
    );
    if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) ?? "Təsdiq alınmadı" };
    return { ok: true, data: await res.json() };
  } catch {
    return { ok: false, error: "Təsdiq alınmadı. İnternet bağlantısını yoxlayın." };
  }
}

export async function getTeacherCourseLessons(courseId: string): Promise<{ course_id: string; meetings: LessonMeetingItem[] } | null> {
  const res = await fetch(`/api/teacher/courses/${encodeURIComponent(courseId)}/lessons`, {
    credentials: "include",
    cache: "no-store",
  });
  return jsonOrNull(res);
}

export async function getTeacherCatalogTopics(
  courseId: string,
  lessonTypeId?: string | null,
  q?: string | null,
): Promise<{ course_id: string; items: CatalogTopicItem[] } | null> {
  const params = new URLSearchParams();
  if (lessonTypeId) params.set("lesson_type_id", lessonTypeId);
  if (q && q.trim()) params.set("q", q.trim());
  const qs = params.toString() ? `?${params.toString()}` : "";
  const res = await fetch(`/api/teacher/courses/${encodeURIComponent(courseId)}/catalog-topics${qs}`, {
    credentials: "include",
    cache: "no-store",
  });
  return jsonOrNull(res);
}

export async function assignTeacherLessonTopic(
  courseId: string,
  meetingId: string,
  subjectTopicId: string,
): Promise<{ ok: true; topic_name: string | null } | { ok: false; error: string }> {
  const res = await fetch(
    `/api/teacher/courses/${encodeURIComponent(courseId)}/meetings/${encodeURIComponent(meetingId)}/topic`,
    {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ subject_topic_id: subjectTopicId }),
    },
  );
  if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) || "Mövzu əlavə olunmadı" };
  const data = (await res.json()) as { topic_name?: string | null };
  return { ok: true, topic_name: data.topic_name ?? null };
}

export async function removeTeacherLessonTopic(
  courseId: string,
  meetingId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch(
    `/api/teacher/courses/${encodeURIComponent(courseId)}/meetings/${encodeURIComponent(meetingId)}/topic`,
    { method: "DELETE", credentials: "include" },
  );
  if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) || "Mövzu silinmədi" };
  return { ok: true };
}

export async function getTeacherLessonFiles(
  courseId: string,
  meetingId?: string | null,
): Promise<{ course_id: string; items: LessonFileItem[] } | null> {
  const qs = meetingId ? `?course_meeting_id=${encodeURIComponent(meetingId)}` : "";
  const res = await fetch(`/api/teacher/courses/${encodeURIComponent(courseId)}/files${qs}`, {
    credentials: "include",
    cache: "no-store",
  });
  return jsonOrNull(res);
}

export async function uploadTeacherLessonPdf(
  courseId: string,
  meetingId: string,
  file: File,
  name?: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const fd = new FormData();
  fd.append("file", file);
  if (name && name.trim()) fd.append("name", name.trim());
  const res = await fetch(
    `/api/teacher/courses/${encodeURIComponent(courseId)}/meetings/${encodeURIComponent(meetingId)}/files`,
    { method: "POST", credentials: "include", body: fd },
  );
  if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) || "PDF yüklənmədi" };
  return { ok: true };
}

export async function deleteTeacherLessonFile(
  courseId: string,
  fileRowId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch(
    `/api/teacher/courses/${encodeURIComponent(courseId)}/files/${encodeURIComponent(fileRowId)}`,
    { method: "DELETE", credentials: "include" },
  );
  if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) || "Fayl silinmədi" };
  return { ok: true };
}

export type TimetableLookups = {
  faculties: { id: string; name_az: string | null }[];
  education_levels: { id: string; name_az: string | null; code?: string | null }[];
  years: { id: string; name: string | null }[];
  semesters: { id: string; code: string | null; name_az: string | null }[];
  subject_types: { id: string; code: string | null; name_az: string | null }[];
  clocks: { id: string; start_time: string | null; end_time: string | null }[];
  rooms: { id: string; name: string | null; faculty_id: string | null; parent_id?: string | null }[];
  kurs_options: number[];
  days: { week_day: number; label: string; name_az?: string | null }[];
};

export type TimetableGroupItem = {
  education_group_id: string;
  education_group_name: string | null;
  education_year_name?: string | null;
  faculty_name_az?: string | null;
  education_level_az?: string | null;
  education_level_id?: string | null;
  kurs?: number | null;
};

export type TimetableAvailableLesson = {
  course_id: string;
  course_code: string | null;
  subject_name_az: string | null;
  course_teacher_id: string | null;
  teacher_id: string | null;
  teacher_fullname?: string | null;
  course_group_id?: string | null;
  half_group_id?: string | null;
  half_group_az?: string | null;
  can_join?: boolean;
  lesson_type_id: string;
  lesson_code: string | null;
  lesson_type_az: string | null;
  lesson_letter: string;
  week_charge: number;
  up_hours: number;
  down_hours: number;
  remaining_up: number;
  remaining_down: number;
  remaining_full?: number;
  remaining_half?: number;
  remaining: number;
};

export type TimetableAssignedSlot = {
  course_id: string;
  lesson_type_id: string;
  clock_id: string;
  week_day: number;
  week_type: number;
  subject_name_az: string | null;
  lesson_code: string | null;
  lesson_type_az: string | null;
  lesson_letter: string;
  room_name: string | null;
  room_id: string | null;
  education_plan_subject_id?: string | null;
  subject_id?: string | null;
  teacher_fullname?: string | null;
  course_group_id?: string | null;
  half_group_id?: string | null;
  half_group_az?: string | null;
  pattern_from?: string | null;
  pattern_until?: string | null;
  occupies_now?: boolean;
  pattern_limited?: boolean;
};

export type TimetableOccupiedRoom = {
  clock_id: string;
  week_day: number;
  week_type: number;
  room_id: string;
  course_id: string;
  lesson_type_id: string;
  education_plan_subject_id?: string | null;
  subject_id?: string | null;
  lesson_letter?: string | null;
  course_group_id?: string | null;
};

export type TimetableBoard = {
  clocks: { id: string; start_time: string | null; end_time: string | null }[];
  assigned: TimetableAssignedSlot[];
  available: TimetableAvailableLesson[];
  occupied_rooms?: TimetableOccupiedRoom[];
  hours_remaining?: number;
  meeting_count?: number;
  pending_count?: number;
  confirmed_count?: number;
  teacher_count?: number;
  confirmed?: boolean;
  column_dates?: Record<string, string>;
  teaching_start?: string | null;
  semester_end?: string | null;
  end_date?: string | null;
};

export async function adminTimetableLookups(): Promise<TimetableLookups | null> {
  const res = await fetch("/api/admin/timetable/lookups", { credentials: "include", cache: "no-store" });
  return jsonOrNull(res);
}

export async function adminTimetableGroups(opts: {
  faculty_id: string;
  education_year_id: string;
  education_level_id?: string | null;
  kurs?: number | null;
}): Promise<{ items: TimetableGroupItem[] } | null> {
  const params = new URLSearchParams({
    faculty_id: opts.faculty_id,
    education_year_id: opts.education_year_id,
  });
  if (opts.education_level_id) params.set("education_level_id", String(opts.education_level_id));
  if (opts.kurs != null) params.set("kurs", String(opts.kurs));
  const res = await fetch(`/api/admin/timetable/groups?${params}`, { credentials: "include", cache: "no-store" });
  return jsonOrNull(res);
}

export async function adminTimetableBoard(opts: {
  education_group_id: string;
  education_year_id: string;
  semester_id: string;
  subject_type_id?: string;
}): Promise<TimetableBoard | null> {
  const params = new URLSearchParams({
    education_group_id: opts.education_group_id,
    education_year_id: opts.education_year_id,
    semester_id: opts.semester_id,
  });
  if (opts.subject_type_id) params.set("subject_type_id", opts.subject_type_id);
  const res = await fetch(`/api/admin/timetable/board?${params}`, { credentials: "include", cache: "no-store" });
  return jsonOrNull(res);
}

export async function adminTimetablePlace(body: {
  education_group_id: string;
  education_year_id: string;
  semester_id: string;
  course_id: string;
  lesson_type_id: string;
  clock_id: string;
  week_day: number;
  week_type: number;
  room_id?: string | null;
  course_group_id?: string | null;
  until_date?: string | null;
  split_full?: boolean;
  include_past?: boolean;
}): Promise<{ ok: true; created_count: number } | { ok: false; error: string }> {
  const res = await fetch("/api/admin/timetable/place", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) || "Yerləşdirilmədi" };
  const data = (await res.json()) as { created_count?: number };
  return { ok: true, created_count: Number(data.created_count ?? 0) };
}

export async function adminTimetableBackfillPast(body: {
  course_id: string;
  lesson_type_id?: string | null;
}): Promise<{ ok: true; created_count: number; skipped_busy_count: number } | { ok: false; error: string }> {
  const res = await fetch("/api/admin/timetable/backfill-past", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) || "Keçmiş dərslər tamamlanmadı" };
  const data = (await res.json()) as { created_count?: number; skipped_busy_count?: number };
  return {
    ok: true,
    created_count: Number(data.created_count ?? 0),
    skipped_busy_count: Number(data.skipped_busy_count ?? 0),
  };
}

export type TimetableMeetingItem = {
  id: string;
  meeting_date: string | null;
  week_day: number | null;
  week_type: number;
  clock_id: string | null;
  room_id: string | null;
  room_name: string | null;
  lesson_type_id: string | null;
  course_group_id: string | null;
  confirmed: boolean;
  has_marks: boolean;
  moved: boolean;
  moved_from_date: string | null;
  retyped?: boolean;
};

export async function adminTimetableMeetings(opts: {
  course_id: string;
  lesson_type_id?: string | null;
  course_group_id?: string | null;
}): Promise<{ ok: true; items: TimetableMeetingItem[] } | { ok: false; error: string }> {
  const q = new URLSearchParams({ course_id: opts.course_id });
  if (opts.lesson_type_id) q.set("lesson_type_id", opts.lesson_type_id);
  if (opts.course_group_id) q.set("course_group_id", opts.course_group_id);
  const res = await fetch(`/api/admin/timetable/meetings?${q.toString()}`, { credentials: "include", cache: "no-store" });
  if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) || "Dərslər yüklənmədi" };
  const data = (await res.json()) as { items?: TimetableMeetingItem[] };
  return { ok: true, items: data.items ?? [] };
}

export async function adminTimetableMoveMeeting(body: {
  education_group_id: string;
  meeting_id: string;
  new_date: string;
  clock_id?: string | null;
  room_id?: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch("/api/admin/timetable/move-meeting", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) || "Dərsin yeri dəyişmədi" };
  return { ok: true };
}

export async function adminTimetableRestoreMeeting(body: {
  education_group_id: string;
  meeting_id: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch("/api/admin/timetable/restore-meeting", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) || "Dərs geri qaytarılmadı" };
  return { ok: true };
}

export type TimetableSequenceItem = {
  id: string;
  meeting_date: string | null;
  week_day: number | null;
  clock_id: string | null;
  start_time: string | null;
  room_name: string | null;
  lesson_type_id: string | null;
  lesson_letter: string;
  course_group_id: string | null;
  half_group_az: string | null;
  teacher_fullname: string | null;
  confirmed: boolean;
  has_marks: boolean;
  moved: boolean;
  moved_from_date: string | null;
  retyped: boolean;
  inserted: boolean;
  original_lesson_type_id: string | null;
  original_letter: string | null;
};

export type TimetableSequenceType = {
  lesson_type_id: string;
  letter: string;
  name_az: string | null;
  teacher_fullname: string | null;
  has_teacher: boolean;
  groups: { id: string; half_group_az: string | null; teacher_fullname: string | null }[];
  planned_hours: number;
  week_charge: number;
};

export type TimetableCourseSequence = {
  course_id: string;
  course_code: string | null;
  subject_name_az: string | null;
  types: TimetableSequenceType[];
  items: TimetableSequenceItem[];
};

export async function adminTimetableCourseSequence(
  courseId: string,
): Promise<{ ok: true; data: TimetableCourseSequence } | { ok: false; error: string }> {
  const q = new URLSearchParams({ course_id: courseId });
  const res = await fetch(`/api/admin/timetable/course-sequence?${q.toString()}`, { credentials: "include", cache: "no-store" });
  if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) || "Dərs sıralaması yüklənmədi" };
  return { ok: true, data: (await res.json()) as TimetableCourseSequence };
}

export async function adminTimetableInsertMeeting(body: {
  education_group_id: string;
  course_id: string;
  lesson_type_id: string;
  course_group_id?: string | null;
  meeting_date: string;
  clock_id: string;
  room_id?: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch("/api/admin/timetable/insert-meeting", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) || "Dərs əlavə olunmadı" };
  return { ok: true };
}

export type TimetableRetypeResult = { ok: true } | { ok: false; error: string; needsMarksConfirm?: boolean };

export async function adminTimetableRetypeMeeting(body: {
  education_group_id: string;
  meeting_id: string;
  lesson_type_id: string;
  course_group_id?: string | null;
  allow_marks?: boolean;
}): Promise<TimetableRetypeResult> {
  const res = await fetch("/api/admin/timetable/retype-meeting", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    return {
      ok: false,
      error: (await readErrorDetail(res)) || "Dərs növü dəyişmədi",
      needsMarksConfirm: res.status === 428 && !body.allow_marks,
    };
  }
  return { ok: true };
}

export async function adminTimetableSwapMeetingTypes(body: {
  education_group_id: string;
  meeting_id: string;
  other_meeting_id: string;
  allow_marks?: boolean;
}): Promise<TimetableRetypeResult> {
  const res = await fetch("/api/admin/timetable/swap-meeting-types", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    return {
      ok: false,
      error: (await readErrorDetail(res)) || "Dərs növləri dəyişmədi",
      needsMarksConfirm: res.status === 428 && !body.allow_marks,
    };
  }
  return { ok: true };
}

export async function adminTimetableUnplace(body: {
  education_group_id: string;
  course_id: string;
  lesson_type_id: string;
  clock_id: string;
  week_day: number;
  week_type: number;
  course_group_id?: string | null;
  until_date?: string | null;
}): Promise<{ ok: true; removed_count: number } | { ok: false; error: string }> {
  const res = await fetch("/api/admin/timetable/unplace", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) || "Silinmədi" };
  const data = (await res.json()) as { removed_count?: number };
  return { ok: true, removed_count: Number(data.removed_count ?? 0) };
}

export async function adminTimetableSetRoom(body: {
  education_group_id: string;
  course_id: string;
  lesson_type_id: string;
  clock_id: string;
  week_day: number;
  week_type: number;
  room_id: string | null;
  course_group_id?: string | null;
  until_date?: string | null;
}): Promise<{ ok: true; updated_count: number } | { ok: false; error: string }> {
  const res = await fetch("/api/admin/timetable/room", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) || "Otaq dəyişdirilmədi" };
  const data = (await res.json()) as { updated_count?: number };
  return { ok: true, updated_count: Number(data.updated_count ?? 0) };
}

export async function adminTimetableSetEndDate(body: {
  education_group_id: string;
  education_year_id: string;
  semester_id: string;
  end_date: string | null;
}): Promise<
  | { ok: true; removed_count: number; added_count: number; kept_count: number }
  | { ok: false; error: string }
> {
  const res = await fetch("/api/admin/timetable/end-date", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) || "Bitmə tarixi yazılmadı" };
  const data = (await res.json()) as { removed_count?: number; added_count?: number; kept_count?: number };
  return {
    ok: true,
    removed_count: Number(data.removed_count ?? 0),
    added_count: Number(data.added_count ?? 0),
    kept_count: Number(data.kept_count ?? 0),
  };
}

export async function adminTimetableConfirm(body: {
  education_group_id: string;
  education_year_id: string;
  semester_id: string;
}): Promise<
  | { ok: true; updated_count: number; teacher_count: number; confirmed: boolean; meeting_count: number }
  | { ok: false; error: string }
> {
  const res = await fetch("/api/admin/timetable/confirm", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) return { ok: false, error: (await readErrorDetail(res)) || "Təsdiqlənmədi" };
  const data = (await res.json()) as {
    updated_count?: number;
    teacher_count?: number;
    confirmed?: boolean;
    meeting_count?: number;
  };
  return {
    ok: true,
    updated_count: Number(data.updated_count ?? 0),
    teacher_count: Number(data.teacher_count ?? 0),
    confirmed: Boolean(data.confirmed),
    meeting_count: Number(data.meeting_count ?? 0),
  };
}
