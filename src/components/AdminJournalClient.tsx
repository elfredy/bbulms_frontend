"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { SearchableSelect } from "@/components/SearchableSelect";
import { adminTimetableBackfillPast } from "@/lib/api-client";
import { fmtClockRange } from "@/lib/clock-time";

import styles from "./AdminJournal.module.css";

type Opt = { id: string; name_az?: string | null; code?: string | null; faculty_id?: string | null; name?: string | null };
type CourseOpt = {
  id: string;
  code: string | null;
  subject_name_az: string | null;
  specialty_name_az: string | null;
  status_name_az: string | null;
  journal_closed?: boolean;
};
type Meeting = {
  course_meeting_id: string;
  meeting_date: string | null;
  start_time: string | null;
  end_time: string | null;
  point_status: string | null;
  lesson_type_id: string | null;
  lesson_type_az: string | null;
  confirmed?: boolean;
  has_marks?: boolean;
  unlock_request?: string | null;
};
type Student = { student_id: string; person_fullname: string; qb_count: number; half_group_az?: string | null };
type Eva = { course_eva_id: string; evaluation_code: string | null; evaluation_name_az: string | null };
type Cell = {
  student_id: string;
  course_eva_id: string;
  course_meeting_id: string;
  evaluation_code: string | null;
  value: string | null;
};
type Exercise = {
  course_execises_id: string;
  type: "colloquium" | "referat";
  start_date: string | null;
  confirmed?: boolean;
  unlock_request?: string | null;
  half_group_az?: string | null;
};
type ExerciseCell = { student_id: string; course_execises_id: string; value: string | null };
type SummaryRow = {
  student_id: string;
  davamiyyet: number;
  aktivlik: number;
  collokvium: number;
  serbestish: number;
  imtahana_qederki_bal: number;
  imtahan: number;
  tekrar_imtahan: number;
  yekun_bal: number;
  yekun_bal_status: number;
  letter?: string | null;
  exam_barred?: boolean;
  /** Yazılmış bal olduğu kimi (məs. «Gəlmədi»); boşdursa bal yoxdur */
  imtahan_text?: string | null;
  tekrar_text?: string | null;
  /** Tələbə silinməmiş imtahandadır */
  exam_active?: boolean;
  repeat_active?: boolean;
};
type ExamScoreKind = "main" | "repeat";
type EvalView = "exam" | "referat" | "colloquium" | "journal" | "summary";

const EVAL_VIEWS: { id: EvalView; label: string }[] = [
  { id: "exam", label: "İmtahan" },
  { id: "referat", label: "Referat" },
  { id: "colloquium", label: "Kollokvium" },
  { id: "journal", label: "Jurnal" },
  { id: "summary", label: "Ümumi" },
];

const EMPTY_SUMMARY: SummaryRow = {
  student_id: "",
  davamiyyet: 0,
  aktivlik: 0,
  collokvium: 0,
  serbestish: 0,
  imtahana_qederki_bal: 0,
  imtahan: 0,
  tekrar_imtahan: 0,
  yekun_bal: 0,
  yekun_bal_status: 0,
  letter: "",
};
type Grid = {
  course: {
    id: string;
    code: string | null;
    subject_name_az: string | null;
    status_name_az: string | null;
    journal_activated?: boolean;
    journal_closed?: boolean;
  };
  students: Student[];
  meetings: Meeting[];
  evaluations: Eva[];
  cells: Cell[];
  exercises?: Exercise[];
  exercise_cells?: ExerciseCell[];
};

const WINDOW_SIZE = 7;
const STATUS_CONFIRMED = "110000058";
const ATTENDANCE_CODES = new Set(["i.e", "q.b", "qb", "q.iş", "ü.z", "ü/qb", "u/qb"]);
const ADMIN_ATTENDANCE_OPTIONS: { value: string; label: string }[] = [
  { value: "", label: "—" },
  { value: "i.e", label: "i.e" },
  { value: "q.b", label: "q.b" },
  { value: "ü/qb", label: "ü/qb" },
  { value: "q.iş", label: "q.iş" },
  { value: "ü.z", label: "ü.z" },
];
const ADMIN_GRADE_OPTIONS = Array.from({ length: 11 }, (_, n) => String(n));
const ADMIN_EXERCISE_OPTIONS = Array.from({ length: 16 }, (_, n) => String(n));

function isQb(raw: string | null | undefined): boolean {
  const s = String(raw ?? "").trim().toLowerCase().replace(/\s+/g, "");
  return s === "q.b" || s === "qb";
}

function isUzQb(raw: string | null | undefined): boolean {
  const s = String(raw ?? "").trim().toLowerCase().replace(/\s+/g, "");
  return s === "ü/qb" || s === "u/qb";
}

function journalSelectValue(raw: string): string {
  const v = raw.trim();
  if (!v) return "";
  if (isUzQb(v)) return "ü/qb";
  if (isQb(v)) return "q.b";
  return v;
}

function fmtFixed2(n: number): string {
  return (Number.isFinite(n) ? n : 0).toFixed(2);
}

function fmtTrim(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const rounded = Math.round(n * 100) / 100;
  if (Math.abs(rounded - Math.round(rounded)) < 1e-9) return String(Math.round(rounded));
  return rounded.toFixed(2).replace(/0$/, "").replace(/\.0$/, "");
}

function fmtInt(n: number): string {
  return String(Math.round(Number.isFinite(n) ? n : 0));
}

function parseNum(v: string | null | undefined): number | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function lessonTypeShort(m: Meeting): string | null {
  const id = String(m.lesson_type_id ?? "").trim();
  if (id === "110000111") return "M";
  if (id === "110000112") return "S";
  if (id === "110000113") return "L";
  const name = String(m.lesson_type_az ?? "").trim().toLowerCase();
  if (name.startsWith("müha") || name.startsWith("muha")) return "M";
  if (name.startsWith("sem")) return "S";
  if (name.startsWith("lab")) return "L";
  return null;
}

function cellTone(value: string): string {
  const v = value.trim();
  if (!v) return styles.cellEmpty;
  const s = v.toLowerCase().replace(/\s+/g, "");
  if (ATTENDANCE_CODES.has(s) || ATTENDANCE_CODES.has(v.toLowerCase()) || isQb(v) || isUzQb(v)) {
    if (isQb(v)) return styles.cellNeutral;
    if (isUzQb(v)) return styles.cellWarn;
    return styles.cellGood;
  }
  const n = parseNum(v);
  if (n == null) return styles.cellNeutral;
  if (n >= 8) return styles.cellGood;
  if (n >= 6) return styles.cellWarn;
  return styles.cellNeutral;
}

function todayInBaku(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Baku",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function fmtDot(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ""));
  return m ? `${m[3]}.${m[2]}.${m[1]}` : String(iso ?? "");
}

function courseLabel(c: CourseOpt): string {
  const base = [c.code, c.subject_name_az].filter(Boolean).join(" — ") || c.id;
  return c.journal_closed ? `${base} (bağlı)` : base;
}

function windowStartForMeeting(meetings: { course_meeting_id: string }[], meetingId: string | undefined): number {
  if (!meetingId) return 0;
  const idx = meetings.findIndex((m) => m.course_meeting_id === meetingId);
  if (idx < 0) return 0;
  const maxStart = Math.max(0, meetings.length - WINDOW_SIZE);
  return Math.min(maxStart, idx);
}

export function AdminJournalClient({
  locale,
  initialCourseId,
  initialMeetingId,
  canUzQb = false,
  canManage = true,
  canEditAttendance = false,
}: {
  locale: string;
  initialCourseId?: string;
  initialMeetingId?: string;
  /** journal.uzqb icazəsi (ADMIN, SUPERADMIN). Yoxdursa ü/qb seçilmir və dəyişdirilmir. */
  canUzQb?: boolean;
  /** edu.journal: təsdiq qaldırma, slot silmə, jurnal aktivləşdirmə/açma. Tyutor üçün false (yalnız baxış). */
  canManage?: boolean;
  /** journal.attendance_edit (ADMIN, SUPERADMIN): davamiyyət və qiymət hüceyrəsini dəyişmək. */
  canEditAttendance?: boolean;
}) {
  const [lookups, setLookups] = useState<{
    current_year_id: string | null;
    faculties: Opt[];
    specialties: Opt[];
    years: Opt[];
    semesters: Opt[];
    course_types: Opt[];
  } | null>(null);
  const [facultyId, setFacultyId] = useState("");
  const [specialtyId, setSpecialtyId] = useState("");
  const [yearId, setYearId] = useState("");
  const [semesterId, setSemesterId] = useState("");
  const [courseTypeId, setCourseTypeId] = useState("");
  const [groupId, setGroupId] = useState("");
  const [groups, setGroups] = useState<Opt[]>([]);
  const [courses, setCourses] = useState<CourseOpt[]>([]);
  const [courseId, setCourseId] = useState(initialCourseId ?? "");
  const [courseQuery, setCourseQuery] = useState("");
  const [focusMeetingId, setFocusMeetingId] = useState(initialMeetingId ?? "");
  const [grid, setGrid] = useState<Grid | null>(null);
  const [windowStart, setWindowStart] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [halfFilter, setHalfFilter] = useState("");
  const [evalView, setEvalView] = useState<EvalView>("journal");
  const [summary, setSummary] = useState<SummaryRow[] | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/admin/journal/lookups", { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!alive || !data) return;
        setLookups(data);
        const year = data.years?.find((y: Opt) => y.id === data.current_year_id) ?? data.years?.[0];
        const sem = data.semesters?.find((s: Opt) => (s.code || "").toUpperCase() === "PY") ?? data.semesters?.[0];
        const ctype =
          data.course_types?.find((t: Opt) => (t.name_az || "").toLowerCase().includes("əsas")) ?? data.course_types?.[0];
        if (year?.id) setYearId(year.id);
        if (sem?.id) setSemesterId(sem.id);
        if (ctype?.id) setCourseTypeId(ctype.id);
      })
      .catch(() => {
        if (alive) setError("Filterlər yüklənmədi");
      });
    return () => {
      alive = false;
    };
  }, []);

  const specialties = useMemo(() => {
    const all = lookups?.specialties ?? [];
    if (!facultyId) return all;
    return all.filter((s) => s.faculty_id === facultyId);
  }, [lookups, facultyId]);

  useEffect(() => {
    if (specialtyId && !specialties.some((s) => s.id === specialtyId)) setSpecialtyId("");
  }, [specialties, specialtyId]);

  useEffect(() => {
    setGroupId("");
    setGroups([]);
    if (!yearId) return;
    const params = new URLSearchParams();
    if (facultyId) params.set("faculty_id", facultyId);
    if (specialtyId) params.set("specialty_id", specialtyId);
    params.set("education_year_id", yearId);
    let alive = true;
    fetch(`/api/admin/journal/groups?${params}`, { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!alive) return;
        setGroups(data?.items ?? []);
      });
    return () => {
      alive = false;
    };
  }, [facultyId, specialtyId, yearId]);

  useEffect(() => {
    if (!yearId) {
      setCourses([]);
      return;
    }
    const params = new URLSearchParams();
    params.set("education_year_id", yearId);
    params.set("limit", "5000");
    if (semesterId) params.set("semester_id", semesterId);
    if (courseTypeId) params.set("course_type_id", courseTypeId);
    const searching = courseQuery.trim();
    if (searching) {
      // Kod axtarışı fakültə / ixtisas / qrup seçilməsə də bütün fənn qruplarında işləsin.
      params.set("q", searching);
    } else {
      if (facultyId) params.set("faculty_id", facultyId);
      if (specialtyId) params.set("specialty_id", specialtyId);
      if (groupId) params.set("education_group_id", groupId);
    }
    let alive = true;
    fetch(`/api/admin/journal/courses?${params}`, { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!alive) return;
        const items = (data?.items ?? []) as CourseOpt[];
        setCourses(items);
      });
    return () => {
      alive = false;
    };
  }, [facultyId, specialtyId, yearId, semesterId, courseTypeId, groupId, courseQuery]);

  const loadGrid = useCallback(async (id: string, meetingId?: string) => {
    if (!id) {
      setGrid(null);
      setSummary(null);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const [res, sumRes] = await Promise.all([
        fetch(`/api/admin/journal/courses/${encodeURIComponent(id)}`, {
          credentials: "include",
          cache: "no-store",
        }),
        fetch(`/api/admin/journal/courses/${encodeURIComponent(id)}/summary`, {
          credentials: "include",
          cache: "no-store",
        }),
      ]);
      if (!res.ok) {
        setGrid(null);
        setSummary(null);
        setError("Jurnal yüklənmədi");
        return;
      }
      const data = (await res.json()) as Grid;
      setGrid(data);
      setWindowStart(windowStartForMeeting(data.meetings ?? [], meetingId));
      if (sumRes.ok) {
        const sum = (await sumRes.json()) as { results?: SummaryRow[] };
        setSummary(Array.isArray(sum.results) ? sum.results : []);
      } else {
        setSummary(null);
      }
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (initialCourseId) setCourseId(initialCourseId);
    setFocusMeetingId(initialMeetingId ?? "");
  }, [initialCourseId, initialMeetingId]);

  useEffect(() => {
    void loadGrid(courseId, focusMeetingId || undefined);
    setHalfFilter("");
    if (!courseId || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.set("course_id", courseId);
    if (focusMeetingId) url.searchParams.set("meeting_id", focusMeetingId);
    else url.searchParams.delete("meeting_id");
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
  }, [courseId, focusMeetingId, loadGrid]);

  const courseOptions = useMemo(() => {
    const list = courses.map((c) =>
      courseId && grid?.course?.id === courseId && c.id === courseId
        ? { ...c, journal_closed: Boolean(grid.course.journal_closed) }
        : c,
    );
    if (courseId && grid?.course?.id === courseId && !list.some((c) => c.id === courseId)) {
      list.unshift({
        id: courseId,
        code: grid.course.code,
        subject_name_az: grid.course.subject_name_az,
        specialty_name_az: null,
        status_name_az: grid.course.status_name_az,
        journal_closed: Boolean(grid.course.journal_closed),
      });
    }
    return list;
  }, [courses, courseId, grid]);

  const evaAttendance = useMemo(
    () => (grid?.evaluations ?? []).filter((e) => (e.evaluation_code ?? "").trim().toUpperCase() === "EVA_01"),
    [grid],
  );
  const evaSeminar = useMemo(
    () => (grid?.evaluations ?? []).filter((e) => (e.evaluation_code ?? "").trim().toUpperCase() === "EVA_02"),
    [grid],
  );

  const halfOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of grid?.students ?? []) {
      const name = String(s.half_group_az ?? "").trim();
      if (name) set.add(name);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "az"));
  }, [grid]);

  const visibleStudents = useMemo(() => {
    const list = grid?.students ?? [];
    if (!halfFilter) return list;
    return list.filter((s) => String(s.half_group_az ?? "").trim() === halfFilter);
  }, [grid, halfFilter]);

  const cellMap = useMemo(() => {
    const m = new Map<string, Cell>();
    for (const c of grid?.cells ?? []) {
      m.set(`${c.course_meeting_id}:${c.student_id}:${c.course_eva_id}`, c);
    }
    return m;
  }, [grid]);

  function displayValue(studentId: string, meetingId: string): string {
    const evaA = evaAttendance[0];
    const evaS = evaSeminar[0];
    const vS = evaS ? cellMap.get(`${meetingId}:${studentId}:${evaS.course_eva_id}`)?.value ?? "" : "";
    const vA = evaA ? cellMap.get(`${meetingId}:${studentId}:${evaA.course_eva_id}`)?.value ?? "" : "";
    if (String(vS).trim() && parseNum(vS) != null) return String(vS).trim();
    if (String(vA).trim()) return String(vA).trim();
    if (String(vS).trim()) return String(vS).trim();
    const fallback = (grid?.cells ?? []).find(
      (c) => c.student_id === studentId && c.course_meeting_id === meetingId && String(c.value ?? "").trim(),
    );
    return String(fallback?.value ?? "").trim();
  }

  const exerciseColumns = useMemo(() => {
    const counters = { colloquium: 0, referat: 0 };
    return (grid?.exercises ?? []).map((ex) => {
      counters[ex.type] += 1;
      const half = String(ex.half_group_az ?? "").trim();
      const base = `${ex.type === "colloquium" ? "Kollokvium" : "Referat"} ${counters[ex.type]}`;
      return { ...ex, label: half ? `${base} · ${half}` : base };
    });
  }, [grid]);

  const shownExercises = useMemo(() => {
    const typed =
      evalView === "colloquium"
        ? exerciseColumns.filter((ex) => ex.type === "colloquium")
        : evalView === "referat"
          ? exerciseColumns.filter((ex) => ex.type === "referat")
          : [];
    if (!halfFilter) return typed;
    return typed.filter((ex) => {
      const half = String(ex.half_group_az ?? "").trim();
      return !half || half.split(",").map((x) => x.trim()).includes(halfFilter);
    });
  }, [evalView, exerciseColumns, halfFilter]);

  const summaryByStudent = useMemo(() => {
    const m = new Map<string, SummaryRow>();
    for (const row of summary ?? []) m.set(row.student_id, row);
    return m;
  }, [summary]);

  const exerciseValueMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of grid?.exercise_cells ?? []) {
      const v = String(c.value ?? "").trim();
      if (v) m.set(`${c.course_execises_id}:${c.student_id}`, v);
    }
    return m;
  }, [grid]);

  const meetings = grid?.meetings ?? [];
  const windowMeetings = meetings.slice(windowStart, windowStart + WINDOW_SIZE);
  const maxStart = Math.max(0, meetings.length - WINDOW_SIZE);

  async function saveAttendance(meetingId: string, studentId: string, nextValue: string) {
    if (!courseId) return;
    const evaA = evaAttendance[0];
    setBusy(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch(
        `/api/admin/journal/courses/${encodeURIComponent(courseId)}/meetings/${encodeURIComponent(meetingId)}/attendance`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            student_id: studentId,
            course_eva_id: evaA?.course_eva_id || undefined,
            value: nextValue || null,
          }),
        },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(typeof data?.detail === "string" ? data.detail : "Davamiyyət saxlanmadı");
        return;
      }
      setOkMsg(
        nextValue === "ü/qb"
          ? "ü/qb yazıldı (davamiyyət ortalamasına təsir etmir)."
          : parseNum(nextValue) != null
            ? "Qiymət yeniləndi."
            : "Davamiyyət yeniləndi.",
      );
      await loadGrid(courseId, focusMeetingId || undefined);
    } catch {
      setError("Davamiyyət saxlanmadı");
    } finally {
      setBusy(false);
    }
  }

  async function liftConfirm(meetingId: string) {
    if (!courseId) return;
    if (
      !window.confirm(
        "Müraciət qəbul edilsin? Jurnal açılacaq və təsdiqlənməmiş bütün dərslər müəllimə açılacaq. Yazılmış q.b dəyişməz qalır.",
      )
    )
      return;
    setBusy(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch(
        `/api/admin/journal/courses/${encodeURIComponent(courseId)}/meetings/${encodeURIComponent(meetingId)}/unconfirm`,
        { method: "POST", credentials: "include" }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(typeof data?.detail === "string" ? data.detail : "Təsdiq qaldırılmadı");
        return;
      }
      const opened = Number(data?.opened_unconfirmed_count ?? 0);
      setOkMsg(
        opened > 0
          ? `Jurnal açıldı; təsdiqlənməmiş ${opened} dərs müəllimə açıldı. Yazılmış q.b dəyişməz (yalnız ü/qb admin).`
          : "Təsdiq qaldırıldı; jurnal açıldı. Yazılmış q.b dəyişməz (yalnız ü/qb admin).",
      );
      window.dispatchEvent(new Event("bbu-journal-unlocks-changed"));
      await loadGrid(courseId, meetingId);
    } finally {
      setBusy(false);
    }
  }

  async function deleteMeeting(meeting: Meeting) {
    if (!courseId) return;
    const confirmed = Boolean(meeting.confirmed) || String(meeting.point_status ?? "") === STATUS_CONFIRMED;
    const filled = Boolean(meeting.has_marks);
    const warning = confirmed
      ? "Bu dərs təsdiqlənib. Slot silinsin? Təsdiq və yazılmış qiymətlər jurnaldan çıxacaq."
      : filled
        ? "Bu dərsdə qiymət var. Slot silinsin? Yazılmış qiymətlər jurnaldan çıxacaq."
        : "Bu boş dərs slotu silinsin? (Jurnalda qiymət yoxdur)";
    if (!window.confirm(warning)) return;
    setBusy(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch(`/api/admin/journal/courses/${encodeURIComponent(courseId)}/meetings/delete`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          meeting_ids: [meeting.course_meeting_id],
          allow_with_marks: filled || confirmed,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(typeof data?.detail === "string" ? data.detail : "Slot silinmədi");
        return;
      }
      setOkMsg(filled || confirmed ? "Dərs slotu və qiymətləri silindi." : "Boş dərs slotu silindi.");
      await loadGrid(courseId, focusMeetingId || undefined);
    } finally {
      setBusy(false);
    }
  }

  async function saveExerciseScore(exerciseId: string, studentId: string, nextValue: string) {
    if (!courseId) return;
    setBusy(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch(
        `/api/admin/journal/courses/${encodeURIComponent(courseId)}/exercises/${encodeURIComponent(exerciseId)}/score`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ student_id: studentId, value: nextValue || null }),
        },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(typeof data?.detail === "string" ? data.detail : "Qiymət saxlanmadı");
        return;
      }
      setOkMsg("Qiymət yeniləndi.");
      await loadGrid(courseId, focusMeetingId || undefined);
    } catch {
      setError("Qiymət saxlanmadı");
    } finally {
      setBusy(false);
    }
  }

  async function deleteExamScores(kind: ExamScoreKind, studentIds: string[], message: string, allowActive: boolean) {
    if (!courseId || studentIds.length < 1) return;
    if (!window.confirm(message)) return;
    setBusy(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch(`/api/admin/journal/courses/${encodeURIComponent(courseId)}/exam-scores/delete`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ student_ids: studentIds, kind, allow_active_exam: allowActive }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(typeof data?.detail === "string" ? data.detail : "İmtahan balı silinmədi");
        return;
      }
      setOkMsg(`${Number(data?.deleted_count ?? 0)} tələbənin ${kind === "repeat" ? "təkrar imtahan" : "imtahan"} balı silindi.`);
      await loadGrid(courseId, focusMeetingId || undefined);
    } catch {
      setError("İmtahan balı silinmədi");
    } finally {
      setBusy(false);
    }
  }

  function deleteOneExamScore(kind: ExamScoreKind, student: Student, row: SummaryRow) {
    const value = kind === "repeat" ? row.tekrar_text : row.imtahan_text;
    const active = Boolean(kind === "repeat" ? row.repeat_active : row.exam_active);
    const label = kind === "repeat" ? "təkrar imtahan" : "imtahan";
    const warning = active ? " DİQQƏT: bu bal silinməmiş imtahana aiddir." : "";
    void deleteExamScores(
      kind,
      [student.student_id],
      `${student.person_fullname}: ${label} balı (${value}) silinsin?${warning}`,
      active,
    );
  }

  // Silinmiş imtahandan qalan ballar: bal var, amma tələbə heç bir aktiv imtahanda deyil
  const orphanScores = (kind: ExamScoreKind) =>
    (summary ?? [])
      .filter((r) => (kind === "repeat" ? r.tekrar_text && !r.repeat_active : r.imtahan_text && !r.exam_active))
      .map((r) => r.student_id);

  function examScoreCell(kind: ExamScoreKind, student: Student, row: SummaryRow) {
    const value = String((kind === "repeat" ? row.tekrar_text : row.imtahan_text) ?? "").trim();
    const barred = kind === "main" && row.exam_barred;
    return (
      <span className={styles.examScore}>
        {barred ? <span className={styles.barred}>buraxılmır (qaib)</span> : null}
        {value ? <span>{value}</span> : barred ? null : <span className={styles.cellEmpty}>—</span>}
        {value && canEditAttendance ? (
          <button
            type="button"
            className={styles.deleteScoreBtn}
            disabled={busy}
            title="Balı sil"
            aria-label={`${student.person_fullname}: balı sil`}
            onClick={() => deleteOneExamScore(kind, student, row)}
          >
            Sil
          </button>
        ) : null}
      </span>
    );
  }

  async function deleteAllEmptyMeetings() {
    if (!courseId) return;
    const emptyIds = (grid?.meetings ?? [])
      .filter((m) => !m.has_marks && !m.confirmed && String(m.point_status ?? "") !== STATUS_CONFIRMED)
      .map((m) => m.course_meeting_id);
    if (emptyIds.length < 1) {
      setOkMsg(null);
      setError("Silinəcək boş dərs slotu yoxdur");
      return;
    }
    if (!window.confirm(`${emptyIds.length} boş dərs slotu silinsin?`)) return;
    setBusy(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch(`/api/admin/journal/courses/${encodeURIComponent(courseId)}/meetings/delete`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ meeting_ids: emptyIds, allow_with_marks: false }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(typeof data?.detail === "string" ? data.detail : "Boş slotlar silinmədi");
        return;
      }
      setOkMsg(`Silindi: ${Number(data?.deactivated_count ?? 0)} boş dərs`);
      await loadGrid(courseId, focusMeetingId || undefined);
    } finally {
      setBusy(false);
    }
  }

  async function liftExerciseConfirm(exerciseId: string) {
    if (!courseId) return;
    if (!window.confirm("Bu kollokvium/referat tarixinin təsdiqi qaldırılsın? Müəllim qiymətləri yenidən dəyişə biləcək.")) return;
    setBusy(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch(
        `/api/admin/journal/courses/${encodeURIComponent(courseId)}/exercises/${encodeURIComponent(exerciseId)}/unconfirm`,
        { method: "POST", credentials: "include" }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(typeof data?.detail === "string" ? data.detail : "Təsdiq qaldırılmadı");
        return;
      }
      setOkMsg("Təsdiq qaldırıldı. Müəllim dəyişiklik edə bilər (yazılmış q.b istisna).");
      window.dispatchEvent(new Event("bbu-journal-unlocks-changed"));
      await loadGrid(courseId, focusMeetingId || undefined);
    } finally {
      setBusy(false);
    }
  }

  async function deleteExercise(exerciseId: string, label: string) {
    if (!courseId) return;
    if (
      !window.confirm(
        `${label} tarixi silinsin? Təsdiqlənmiş olsa belə jurnalda görünməyəcək və yazılmış qiymətlər silinəcək.`,
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch(
        `/api/admin/journal/courses/${encodeURIComponent(courseId)}/exercises/${encodeURIComponent(exerciseId)}`,
        { method: "DELETE", credentials: "include" },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(typeof data?.detail === "string" ? data.detail : "Tarix silinmədi");
        return;
      }
      setOkMsg("Kollokvium/referat tarixi silindi.");
      window.dispatchEvent(new Event("bbu-journal-unlocks-changed"));
      await loadGrid(courseId, focusMeetingId || undefined);
    } finally {
      setBusy(false);
    }
  }

  const confirmedCount = meetings.filter(
    (m) => Boolean(m.confirmed) || String(m.point_status ?? "") === STATUS_CONFIRMED,
  ).length;
  const emptyMeetingCount = meetings.filter(
    (m) => !m.has_marks && !(Boolean(m.confirmed) || String(m.point_status ?? "") === STATUS_CONFIRMED),
  ).length;

  async function liftAllConfirms() {
    if (!courseId || confirmedCount < 1) return;
    const name = grid?.course?.subject_name_az || grid?.course?.code || "bu fənn qrupu";
    if (
      !window.confirm(
        `${name} üçün ${confirmedCount} təsdiq qaldırılsın? Müəllim həmin dərsləri yenidən dəyişə biləcək.`,
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch(`/api/admin/journal/courses/${encodeURIComponent(courseId)}/unconfirm-all`, {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(typeof data?.detail === "string" ? data.detail : "Təsdiqlər qaldırılmadı");
        return;
      }
      const count = Number(data?.count ?? confirmedCount);
      setOkMsg(`${count} dərsin təsdiqi qaldırıldı. Yazılmış q.b dəyişməz (yalnız ü/qb admin).`);
      window.dispatchEvent(new Event("bbu-journal-unlocks-changed"));
      await loadGrid(courseId, focusMeetingId || undefined);
    } finally {
      setBusy(false);
    }
  }

  async function exportSummaryPdf() {
    if (!courseId) return;
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (halfFilter) params.set("half_group", halfFilter);
      const qs = params.toString();
      const res = await fetch(
        `/api/admin/journal/courses/${encodeURIComponent(courseId)}/summary.pdf${qs ? `?${qs}` : ""}`,
        { credentials: "include", cache: "no-store" },
      );
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(typeof data?.detail === "string" ? data.detail : "PDF alınmadı");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const name = (grid?.course?.subject_name_az || grid?.course?.code || "umumi").replace(/\s+/g, "_");
      a.href = url;
      a.download = `umumi_jurnal_${name}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError("PDF alınmadı");
    } finally {
      setBusy(false);
    }
  }

  async function exportQbExcel() {
    if (!courseId) return;
    setBusy(true);
    setError(null);
    try {
      const qs = halfFilter ? `?${new URLSearchParams({ half_group: halfFilter })}` : "";
      const res = await fetch(`/api/admin/journal/courses/${encodeURIComponent(courseId)}/qb.xlsx${qs}`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(typeof data?.detail === "string" ? data.detail : "Excel alınmadı");
        return;
      }
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `qb_${(grid?.course?.code || courseId).replace(/[\s/]+/g, "_")}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError("Excel alınmadı");
    } finally {
      setBusy(false);
    }
  }

  async function activateJournal() {
    if (!courseId) return;
    if (!window.confirm("Jurnalı aktivləşdirmək istəyirsiniz?")) return;
    setBusy(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch(`/api/admin/subject-groups/${encodeURIComponent(courseId)}/activate-journal`, {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(typeof data?.detail === "string" ? data.detail : "Jurnal aktivləşdirilmədi");
        return;
      }
      setOkMsg(data?.warning || "Jurnal aktivləşdirildi.");
      await loadGrid(courseId);
    } finally {
      setBusy(false);
    }
  }

  async function backfillPastMeetings() {
    if (!courseId) return;
    if (
      !window.confirm(
        "Cədvəldə olan bütün dərs növləri (mühazirə, seminar, …) üçün semestr başlanğıcından ilk yazılmış dərsə qədər əskik keçmiş dərslər əlavə olunsun? Mövcud dərs və qiymətlər dəyişməz.",
      )
    )
      return;
    setBusy(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await adminTimetableBackfillPast({ course_id: courseId });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setOkMsg(
        res.created_count > 0
          ? `${res.created_count} keçmiş dərs əlavə olundu${res.skipped_busy_count ? ` (${res.skipped_busy_count} tarix müəllim məşğul olduğuna görə keçildi)` : ""}.`
          : "Əskik keçmiş dərs tapılmadı.",
      );
      await loadGrid(courseId, focusMeetingId || undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.wrap}>
      <section className={styles.gridCard}>
        {error ? <p className={styles.error} style={{ padding: "12px 14px 0" }}>{error}</p> : null}
        {!courseId ? (
          <p className={styles.empty}>Qiymətləndirməyə baxmaq üçün sağdan fənn qrupunu seçin.</p>
        ) : !grid || busy && !grid.students.length ? (
          <p className={styles.empty}>{busy ? "Yüklənir…" : "Jurnal tapılmadı."}</p>
        ) : evalView === "summary" || evalView === "exam" ? (
          <div className={styles.tableWrap}>
            {evalView === "summary" ? (
              <button
                type="button"
                className={styles.exportPdf}
                disabled={!courseId || busy || summary == null}
                onClick={() => void exportSummaryPdf()}
              >
                PDF
              </button>
            ) : null}
            {evalView === "exam" && canEditAttendance
              ? (["main", "repeat"] as const).map((kind) => {
                  const ids = orphanScores(kind);
                  if (ids.length < 1) return null;
                  const label = kind === "repeat" ? "təkrar imtahan" : "imtahan";
                  return (
                    <div key={kind} className={styles.orphanBox}>
                      <span>
                        {ids.length} tələbənin {label} balı var, amma aktiv {label} yoxdur (imtahan silinib və ya bal
                        imtahansız yazılıb).
                      </span>
                      <button
                        type="button"
                        className={styles.deleteScoreBtn}
                        disabled={busy}
                        onClick={() =>
                          void deleteExamScores(
                            kind,
                            ids,
                            `${ids.length} tələbənin ${label} balı silinsin? Yarımqrup filterindən asılı olmayaraq hamısı silinəcək.`,
                            false,
                          )
                        }
                      >
                        Hamısını sil ({ids.length})
                      </button>
                    </div>
                  );
                })
              : null}
            {summary == null ? (
              <p className={styles.empty}>Ümumi ballar yüklənmədi.</p>
            ) : (
              <table className={`${styles.table} ${evalView === "exam" ? styles.examTable : styles.summaryTable}`}>
                <thead>
                  <tr>
                    <th className={`${styles.th} ${styles.nameCol}`}>Tələbə</th>
                    {evalView === "summary" ? (
                      <>
                        <th className={`${styles.th} ${styles.scoreCol}`}>Davamiyyət</th>
                        <th className={`${styles.th} ${styles.scoreCol}`}>Dərs aktivliyi</th>
                        <th className={`${styles.th} ${styles.scoreCol}`}>Kollokvium</th>
                        <th className={`${styles.th} ${styles.scoreCol}`}>Sərbəst iş</th>
                        <th className={`${styles.th} ${styles.scoreCol}`}>İmtahana qədər bal</th>
                      </>
                    ) : null}
                    <th className={`${styles.th} ${styles.scoreCol}`}>İmtahan</th>
                    <th className={`${styles.th} ${styles.scoreCol}`}>Təkrar imtahan</th>
                    {evalView === "summary" ? (
                      <>
                        <th className={`${styles.th} ${styles.scoreCol}`}>Yekun bal</th>
                        <th className={`${styles.th} ${styles.scoreCol}`}>Yekun bal status</th>
                        <th className={`${styles.th} ${styles.scoreCol}`}>Qiymət</th>
                      </>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {visibleStudents.length === 0 ? (
                    <tr>
                      <td className={`${styles.td} ${styles.nameCol}`} colSpan={evalView === "summary" ? 11 : 3}>
                        Bu fənn qrupunda{halfFilter ? " bu yarımqrup üçün" : ""} tələbə yoxdur.
                      </td>
                    </tr>
                  ) : (
                    visibleStudents.map((s, idx) => {
                      const r = summaryByStudent.get(s.student_id) ?? EMPTY_SUMMARY;
                      return (
                        <tr key={s.student_id} className={styles.row}>
                          <td className={`${styles.td} ${styles.nameCol}`}>
                            {idx + 1}. {s.person_fullname}
                            {s.half_group_az ? <span className={styles.halfTag}>{s.half_group_az}</span> : null}
                          </td>
                          {evalView === "summary" ? (
                            <>
                              <td className={`${styles.td} ${styles.scoreCol}`}>{fmtFixed2(r.davamiyyet)}</td>
                              <td className={`${styles.td} ${styles.scoreCol}`}>{fmtFixed2(r.aktivlik)}</td>
                              <td className={`${styles.td} ${styles.scoreCol}`}>{fmtTrim(r.collokvium)}</td>
                              <td className={`${styles.td} ${styles.scoreCol}`}>{fmtTrim(r.serbestish)}</td>
                              <td className={`${styles.td} ${styles.scoreCol}`}>{fmtInt(r.imtahana_qederki_bal)}</td>
                            </>
                          ) : null}
                          <td className={`${styles.td} ${styles.scoreCol}`}>
                            {evalView === "exam" ? (
                              examScoreCell("main", s, r)
                            ) : r.exam_barred ? (
                              <span className={styles.barred}>buraxılmır (qaib)</span>
                            ) : (
                              fmtInt(r.imtahan)
                            )}
                          </td>
                          <td className={`${styles.td} ${styles.scoreCol}`}>
                            {evalView === "exam" ? examScoreCell("repeat", s, r) : fmtInt(r.tekrar_imtahan)}
                          </td>
                          {evalView === "summary" ? (
                            <>
                              <td className={`${styles.td} ${styles.scoreCol}`}>{fmtInt(r.yekun_bal)}</td>
                              <td className={`${styles.td} ${styles.scoreCol}`}>{fmtInt(r.yekun_bal_status)}</td>
                              <td className={`${styles.td} ${styles.scoreCol}`}>{r.letter || "—"}</td>
                            </>
                          ) : null}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={`${styles.th} ${styles.nameCol}`}>
                    {evalView === "journal" ? (
                      <div className={styles.pager}>
                        <button
                          type="button"
                          className={styles.pagerBtn}
                          onClick={() => setWindowStart((s) => Math.max(0, s - WINDOW_SIZE))}
                          disabled={windowStart <= 0}
                        >
                          Geri
                        </button>
                        <button
                          type="button"
                          className={styles.pagerBtn}
                          onClick={() => setWindowStart((s) => Math.min(maxStart, s + WINDOW_SIZE))}
                          disabled={windowStart >= maxStart}
                        >
                          İrəli
                        </button>
                      </div>
                    ) : (
                      "Tələbə"
                    )}
                  </th>
                  {evalView === "journal" ? windowMeetings.map((m) => {
                    const lt = lessonTypeShort(m);
                    const confirmed = Boolean(m.confirmed) || String(m.point_status ?? "") === STATUS_CONFIRMED;
                    const request = String(m.unlock_request ?? "").trim();
                    const day = String(m.meeting_date ?? "").slice(0, 10);
                    const closed = Boolean(day) && day < todayInBaku() && !confirmed;
                    const empty = !m.has_marks && !confirmed;
                    const focused = focusMeetingId === m.course_meeting_id;
                    return (
                      <th key={m.course_meeting_id} className={`${styles.th} ${focused || request ? styles.thFocus : ""} ${empty ? styles.thEmpty : ""}`}>
                        <div className={styles.headDate}>
                          {m.meeting_date || "—"}
                          {lt ? ` (${lt})` : ""}
                        </div>
                        <span className={styles.headTime}>{fmtClockRange(m.start_time, m.end_time) || " "}</span>
                        <span className={styles.headStatus}>
                          {confirmed ? "Təsdiq olunub" : empty ? "Boş slot" : closed ? "Bağlı" : " "}
                        </span>
                        {canManage ? (
                          <button
                            type="button"
                            className={styles.deleteSlotBtn}
                            disabled={busy}
                            title={empty ? "Boş dərs slotunu sil" : "Dolu və ya təsdiqlənmiş slotu sil"}
                            onClick={() => void deleteMeeting(m)}
                          >
                            Slotu sil
                          </button>
                        ) : null}
                        {request && canManage ? (
                          <div className={styles.requestBox}>
                            <span className={styles.requestText} title={request}>
                              {request}
                            </span>
                            <button
                              type="button"
                              className={styles.liftBtn}
                              disabled={busy}
                              onClick={() => void liftConfirm(m.course_meeting_id)}
                            >
                              Təsdiqi qaldır
                            </button>
                          </div>
                        ) : null}
                      </th>
                    );
                  }) : null}
                  {shownExercises.length === 0 && evalView !== "journal" ? (
                    <th className={styles.th}>
                      {evalView === "colloquium" ? "Kollokvium tarixi yoxdur" : "Referat tarixi yoxdur"}
                    </th>
                  ) : null}
                  {shownExercises.map((ex) => {
                    const request = String(ex.unlock_request ?? "").trim();
                    const canLift = Boolean(ex.confirmed) || Boolean(request);
                    return (
                      <th
                        key={ex.course_execises_id}
                        className={`${styles.th} ${styles.exCol} ${ex.type === "colloquium" ? styles.exColloquium : styles.exReferat} ${request ? styles.thFocus : ""}`}
                      >
                        <div className={styles.headDate}>{ex.label}</div>
                        <span className={styles.headTime}>{fmtDot(ex.start_date) || " "}</span>
                        <span className={styles.headStatus}>{ex.confirmed ? "Təsdiq olunub" : " "}</span>
                        {canManage ? (
                          <button
                            type="button"
                            className={styles.deleteSlotBtn}
                            disabled={busy}
                            title="Kollokvium/referat tarixini sil"
                            onClick={() => void deleteExercise(ex.course_execises_id, ex.label)}
                          >
                            Tarixi sil
                          </button>
                        ) : null}
                        {canLift && canManage ? (
                          <div className={styles.requestBox}>
                            {request ? (
                              <span className={styles.requestText} title={request}>
                                {request}
                              </span>
                            ) : null}
                            <button
                              type="button"
                              className={styles.liftBtn}
                              disabled={busy}
                              onClick={() => void liftExerciseConfirm(ex.course_execises_id)}
                            >
                              Təsdiqi qaldır
                            </button>
                          </div>
                        ) : null}
                      </th>
                    );
                  })}
                  {evalView === "journal" ? <th className={`${styles.th} ${styles.qbCol}`}>q.b</th> : null}
                </tr>
              </thead>
              <tbody>
                {visibleStudents.length === 0 ? (
                  <tr>
                    <td
                      className={`${styles.td} ${styles.nameCol}`}
                      colSpan={
                        (evalView === "journal" ? windowMeetings.length + 1 : Math.max(shownExercises.length, 1)) + 1
                      }
                    >
                      Bu fənn qrupunda{halfFilter ? " bu yarımqrup üçün" : ""} tələbə yoxdur.
                    </td>
                  </tr>
                ) : (
                  visibleStudents.map((s, idx) => (
                    <tr key={s.student_id} className={styles.row}>
                      <td className={`${styles.td} ${styles.nameCol}`}>
                        {idx + 1}. {s.person_fullname}
                        {s.half_group_az ? <span className={styles.halfTag}>{s.half_group_az}</span> : null}
                      </td>
                      {evalView === "journal"
                        ? windowMeetings.map((m) => {
                        const value = displayValue(s.student_id, m.course_meeting_id);
                        const selectValue = journalSelectValue(value);
                        // ü/qb yalnız canUzQb olanlar dəyişə bilər; yazılmış ü/qb digərlərində yalnız oxunur.
                        const editable = canEditAttendance && (canUzQb || !isUzQb(value));
                        const gradeMissing = selectValue !== "" && !ADMIN_ATTENDANCE_OPTIONS.some((o) => o.value === selectValue) && !ADMIN_GRADE_OPTIONS.includes(selectValue);
                        return (
                          <td key={m.course_meeting_id} className={styles.td}>
                            {editable ? (
                              <select
                                className={`${styles.cellSelect} ${cellTone(value)}`}
                                value={selectValue}
                                disabled={busy || !evaAttendance[0]}
                                title="Admin davamiyyət və qiymət"
                                onChange={(e) => void saveAttendance(m.course_meeting_id, s.student_id, e.target.value)}
                              >
                                {ADMIN_ATTENDANCE_OPTIONS.filter((o) => canUzQb || !isUzQb(o.value)).map((o) => (
                                  <option key={o.value || "empty"} value={o.value}>
                                    {o.label}
                                  </option>
                                ))}
                                {ADMIN_GRADE_OPTIONS.map((grade) => (
                                  <option key={grade} value={grade}>
                                    {grade}
                                  </option>
                                ))}
                                {gradeMissing ? <option value={selectValue}>{selectValue}</option> : null}
                              </select>
                            ) : (
                              <span className={`${styles.cell} ${cellTone(value)}`}>{value || "—"}</span>
                            )}
                          </td>
                        );
                      })
                        : null}
                      {shownExercises.length === 0 && evalView !== "journal" ? (
                        <td className={`${styles.td} ${styles.cellEmpty}`}>—</td>
                      ) : null}
                      {shownExercises.map((ex) => {
                        const value = exerciseValueMap.get(`${ex.course_execises_id}:${s.student_id}`) ?? "";
                        const exerciseMissing = value !== "" && !ADMIN_EXERCISE_OPTIONS.includes(value);
                        return (
                          <td key={ex.course_execises_id} className={`${styles.td} ${styles.exCol}`}>
                            {canEditAttendance ? (
                              <select
                                className={`${styles.cellSelect} ${value ? styles.cellNeutral : styles.cellEmpty}`}
                                value={value}
                                disabled={busy}
                                title="Kollokvium/referat qiyməti"
                                onChange={(e) => void saveExerciseScore(ex.course_execises_id, s.student_id, e.target.value)}
                              >
                                <option value="">—</option>
                                {ADMIN_EXERCISE_OPTIONS.map((grade) => (
                                  <option key={grade} value={grade}>
                                    {grade}
                                  </option>
                                ))}
                                {exerciseMissing ? <option value={value}>{value}</option> : null}
                              </select>
                            ) : (
                              <span className={`${styles.cell} ${value ? styles.cellNeutral : styles.cellEmpty}`}>{value || "—"}</span>
                            )}
                          </td>
                        );
                      })}
                      {evalView === "journal" ? (
                        <td className={`${styles.td} ${styles.qbCol} ${s.qb_count > 0 ? styles.qbAlert : styles.qbZero}`}>
                          {s.qb_count}
                        </td>
                      ) : null}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <aside className={styles.side}>
        <label className={styles.field}>
          <span className={styles.label}>Fakültə</span>
          <select className={styles.select} value={facultyId} onChange={(e) => setFacultyId(e.target.value)}>
            <option value="">Hamısı</option>
            {(lookups?.faculties ?? []).map((f) => (
              <option key={f.id} value={f.id}>
                {f.name_az ?? f.id}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span className={styles.label}>İxtisas</span>
          <SearchableSelect
            value={specialtyId}
            onChange={setSpecialtyId}
            placeholder="Hamısı"
            options={specialties.map((s) => ({ id: s.id, label: s.name_az || s.id }))}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Tədris ili</span>
          <select className={styles.select} value={yearId} onChange={(e) => setYearId(e.target.value)}>
            <option value="">— seç —</option>
            {(lookups?.years ?? []).map((y) => (
              <option key={y.id} value={y.id}>
                {y.name_az ?? y.id}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Semestr</span>
          <select className={styles.select} value={semesterId} onChange={(e) => setSemesterId(e.target.value)}>
            <option value="">Hamısı</option>
            {(lookups?.semesters ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name_az ?? s.id}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Fənn qrupu növü</span>
          <select className={styles.select} value={courseTypeId} onChange={(e) => setCourseTypeId(e.target.value)}>
            <option value="">Hamısı</option>
            {(lookups?.course_types ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name_az ?? t.id}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Akademik qrup</span>
          <SearchableSelect
            value={groupId}
            onChange={setGroupId}
            placeholder="Hamısı"
            options={groups.map((g) => ({ id: g.id, label: g.name || g.id }))}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Fənn qrupu</span>
          <SearchableSelect
            value={courseId}
            onChange={(id) => {
              setFocusMeetingId("");
              setCourseId(id);
            }}
            placeholder="— seç —"
            searchPlaceholder="Kod və ya fənn axtar…"
            options={courseOptions.map((c) => ({ id: c.id, label: courseLabel(c) }))}
            emptyText="Fənn qrupu tapılmadı"
            onQueryChange={setCourseQuery}
          />
        </label>
        {halfOptions.length > 0 ? (
          <label className={styles.field}>
            <span className={styles.label}>Yarımqrup</span>
            <select className={styles.select} value={halfFilter} onChange={(e) => setHalfFilter(e.target.value)}>
              <option value="">Hamısı</option>
              {halfOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {grid?.course ? (
          <>
            <p className={styles.meta}>
              {grid.course.subject_name_az || grid.course.code || courseId}
              {grid.course.status_name_az ? ` · ${grid.course.status_name_az}` : ""}
              {` · ${visibleStudents.length} tələbə · ${grid.meetings.length} dərs`}
            </p>
            <span
              className={grid.course.journal_closed ? styles.journalClosedBadge : styles.journalOpenBadge}
              title={
                grid.course.journal_closed
                  ? "Müəllim jurnalı bağlayıb — ballar transkriptə yazılıb"
                  : "Jurnal açıqdır — müəllim hələ bağlamaayıb"
              }
            >
              {grid.course.journal_closed ? "Jurnal bağlıdır" : "Jurnal açıqdır"}
            </span>
          </>
        ) : (
          <p className={styles.meta}>{courses.length} fənn qrupu</p>
        )}
        <label className={styles.field}>
          <span className={styles.label}>Qiymətləndirmə</span>
          <select
            className={styles.select}
            value={evalView}
            onChange={(e) => setEvalView(e.target.value as EvalView)}
          >
            {EVAL_VIEWS.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={styles.activate}
          style={{ background: "#0f766e" }}
          onClick={() => void exportQbExcel()}
          disabled={!courseId || busy}
          title="Tələbə, fənn və q.b cəmi"
        >
          Excel export (q.b)
        </button>
        {canManage ? (
          <>
        <button type="button" className={styles.activate} onClick={() => void activateJournal()} disabled={!courseId || busy}>
          Jurnalın aktivləşdirilməsi
        </button>
        <button
          type="button"
          className={styles.activate}
          style={{ background: "#7c3aed" }}
          onClick={() => void backfillPastMeetings()}
          disabled={!courseId || busy}
          title="Sonradan əlavə olunmuş dərs növünün (məs. seminar) keçmiş tarixlərini tamamlayır"
        >
          Keçmiş dərsləri tamamla
        </button>
        <button
          type="button"
          className={styles.deleteEmptyAll}
          onClick={() => void deleteAllEmptyMeetings()}
          disabled={!courseId || busy || emptyMeetingCount < 1}
          title={emptyMeetingCount < 1 ? "Boş dərs slotu yoxdur" : `${emptyMeetingCount} boş slotu sil`}
        >
          Boş slotları sil{emptyMeetingCount > 0 ? ` (${emptyMeetingCount})` : ""}
        </button>
        <button
          type="button"
          className={styles.liftAll}
          onClick={() => void liftAllConfirms()}
          disabled={!courseId || busy || confirmedCount < 1}
          title={confirmedCount < 1 ? "Təsdiqlənmiş dərs yoxdur" : `${confirmedCount} təsdiqi qaldır`}
        >
          Bütün təsdiqləri qaldır
        </button>
          </>
        ) : null}
        {groupId ? (
          <Link
            className={styles.activate}
            href={`/${locale}/dashboard/admin/student-transcript?education_group_id=${encodeURIComponent(groupId)}`}
            style={{ textAlign: "center", textDecoration: "none", background: "#1d4ed8" }}
          >
            Tələbə transkripti
          </Link>
        ) : null}
        {canManage ? (
        <button
          type="button"
          className={styles.liftAll}
          style={{ background: "#0f766e" }}
          disabled={!courseId || busy || !grid?.course?.journal_closed}
          title={
            grid?.course?.journal_closed
              ? "Bağlı jurnalı yenidən açır"
              : "Jurnal artıq açıqdır"
          }
          onClick={() => {
            if (!courseId || !grid?.course?.journal_closed) return;
            if (!window.confirm("Bu fənn qrupunun jurnalını yenidən açmaq istəyirsiniz?")) return;
            setBusy(true);
            setError(null);
            setOkMsg(null);
            void fetch(`/api/admin/journal/courses/${encodeURIComponent(courseId)}/reopen`, {
              method: "POST",
              credentials: "include",
            })
              .then(async (res) => {
                const data = await res.json().catch(() => null);
                if (!res.ok) {
                  setError(typeof data?.detail === "string" ? data.detail : "Jurnal açılmadı");
                  return;
                }
                setOkMsg("Jurnal yenidən açıldı.");
                setCourses((prev) =>
                  prev.map((c) => (c.id === courseId ? { ...c, journal_closed: false } : c)),
                );
                await loadGrid(courseId, focusMeetingId || undefined);
              })
              .finally(() => setBusy(false));
          }}
        >
          Jurnalı yenidən aç
        </button>
        ) : null}
        {okMsg ? <p className={styles.ok}>{okMsg}</p> : null}
      </aside>
    </div>
  );
}
