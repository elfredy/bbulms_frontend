"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import styles from "./ExamSheetReport.module.css";
import { SearchableSelect } from "./SearchableSelect";

export type ReportFilters = {
  facultyId: string;
  yearId: string;
  semesterId: string;
  groupId: string;
  q: string;
};

type Opt = { id: string; name_az?: string | null; name?: string | null };
type ExamRow = {
  id: string;
  code: string | null;
  subject_name_az: string | null;
  start_date: string | null;
  exam_status_az: string | null;
  student_count: number;
  education_year_name?: string | null;
  semester_name_az?: string | null;
  /** Yalnız fənn qrupu rejimi */
  course_id?: string;
  repetition?: number;
  exam_count?: number;
};
type Lookups = {
  current_year_id: string | null;
  faculties: Opt[];
  years: Opt[];
  semesters: Opt[];
};

async function readDetail(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
  } catch {
    /* ignore */
  }
  return fallback;
}

export function ExamSheetReportClient({
  locale,
  initial,
  mode = "exam",
}: {
  locale: string;
  initial: ReportFilters;
  /** exam: hər imtahan ayrıca; course: fənn qrupunun bütün imtahanları bir vərəqdə */
  mode?: "exam" | "course";
}) {
  const byCourse = mode === "course";
  const router = useRouter();
  const [lookups, setLookups] = useState<Lookups | null>(null);
  const [facultyId, setFacultyId] = useState(initial.facultyId);
  const [yearId, setYearId] = useState(initial.yearId);
  const [semesterId, setSemesterId] = useState(initial.semesterId);
  const [groupId, setGroupId] = useState(initial.groupId);
  const [groups, setGroups] = useState<Opt[]>([]);
  const [q, setQ] = useState(initial.q);
  const [items, setItems] = useState<ExamRow[]>([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/admin/exams/lookups", { credentials: "include", cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(await readDetail(res, "Siyahı yüklənmədi"));
        return res.json() as Promise<Lookups>;
      })
      .then((data) => {
        if (!alive) return;
        setLookups(data);
        setYearId((prev) => prev || data.current_year_id || "");
      })
      .catch((e: Error) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, []);

  const keepGroup = useRef(Boolean(initial.groupId));

  useEffect(() => {
    if (keepGroup.current) {
      keepGroup.current = false;
    } else {
      setGroupId("");
    }
    if (!yearId) {
      setGroups([]);
      return;
    }
    const params = new URLSearchParams();
    params.set("education_year_id", yearId);
    if (facultyId) params.set("faculty_id", facultyId);
    let alive = true;
    fetch(`/api/admin/exams/groups?${params}`, { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!alive) return;
        const next = (data?.items ?? []) as Opt[];
        setGroups(next);
        setGroupId((prev) => (next.some((g) => g.id === prev) ? prev : ""));
      })
      .catch(() => {
        if (alive) setGroups([]);
      });
    return () => {
      alive = false;
    };
  }, [facultyId, yearId]);

  const loadList = useCallback(async () => {
    if (!yearId) return;
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("education_year_id", yearId);
      if (facultyId) params.set("faculty_id", facultyId);
      if (semesterId) params.set("semester_id", semesterId);
      if (groupId) params.set("education_group_id", groupId);
      if (q.trim()) params.set("q", q.trim());
      params.set("page", "1");
      params.set("page_size", "100");
      const res = await fetch(`/api/admin/exams${byCourse ? "/course-sheets" : ""}?${params}`, { credentials: "include", cache: "no-store" });
      if (!res.ok) {
        setError(await readDetail(res, "İmtahan siyahısı yüklənmədi"));
        setItems([]);
        setTotal(0);
        return;
      }
      const data = await res.json();
      const rows = (data.items || []) as ExamRow[];
      setItems(rows);
      setTotal(Number(data.total ?? rows.length));
    } catch {
      setError("İmtahan siyahısı yüklənmədi");
      setItems([]);
      setTotal(0);
    } finally {
      setBusy(false);
    }
  }, [facultyId, yearId, semesterId, groupId, q, byCourse]);

  useEffect(() => {
    if (!lookups) return;
    void loadList();
  }, [lookups, loadList]);

  function detailHref(row: ExamRow) {
    const params = new URLSearchParams();
    if (facultyId) params.set("faculty_id", facultyId);
    if (yearId) params.set("education_year_id", yearId);
    if (semesterId) params.set("semester_id", semesterId);
    if (groupId) params.set("education_group_id", groupId);
    if (q.trim()) params.set("q", q.trim());
    if (byCourse && Number(row.repetition) === 1) params.set("repetition", "1");
    const qs = params.toString();
    const target = byCourse
      ? `course/${encodeURIComponent(row.course_id ?? "")}`
      : encodeURIComponent(row.id);
    return `/${locale}/dashboard/admin/reports/${target}${qs ? `?${qs}` : ""}`;
  }

  const unit = byCourse ? "fənn qrupu" : "imtahan";

  return (
    <div className={styles.page}>
      <div className={styles.filters}>
        <label className={styles.field}>
          <span className={styles.label}>Fakültə</span>
          <select className={styles.select} value={facultyId} onChange={(e) => setFacultyId(e.target.value)}>
            <option value="">Hamısı</option>
            {(lookups?.faculties ?? []).map((f) => (
              <option key={f.id} value={f.id}>
                {f.name_az || f.id}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Tədris ili</span>
          <select className={styles.select} value={yearId} onChange={(e) => setYearId(e.target.value)}>
            {(lookups?.years ?? []).map((y) => (
              <option key={y.id} value={y.id}>
                {y.name_az || y.id}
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
                {s.name_az || s.id}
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
            searchPlaceholder="Qrup axtar…"
            options={groups.map((g) => ({ id: g.id, label: g.name_az || g.name || g.id }))}
            emptyText="Qrup tapılmadı"
          />
        </label>
        <label className={`${styles.field} ${styles.subject}`}>
          <span className={styles.label}>Fənn</span>
          <input
            className={styles.input}
            value={q}
            placeholder="Kod və ya fənn adı"
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void loadList();
            }}
          />
        </label>
        <div className={styles.actions}>
          <button type="button" className={styles.btn} disabled={busy} onClick={() => void loadList()}>
            Axtar
          </button>
        </div>
      </div>
      {error ? <p className={styles.error}>{error}</p> : null}
      <div className={styles.tableCard}>
        <div className={styles.tableMeta}>
          {busy ? "Yüklənir…" : total > items.length ? `${items.length} / ${total} ${unit}` : `${items.length} ${unit}`}
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <colgroup>
              <col />
              <col className={styles.date} />
              <col className={styles.kind} />
              <col className={styles.thNum} />
            </colgroup>
            <thead>
              <tr>
                <th className={styles.th}>Fənn</th>
                <th className={`${styles.th} ${styles.date}`}>Tarix</th>
                <th className={`${styles.th} ${styles.kind}`}>Növ</th>
                <th className={`${styles.th} ${styles.thNum}`}>Tələbə</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td className={`${styles.td} ${styles.empty}`} colSpan={4}>
                    {busy ? "Yüklənir…" : "İmtahan tapılmadı."}
                  </td>
                </tr>
              ) : (
                items.map((row) => {
                  const title = [row.code, row.subject_name_az].filter(Boolean).join(" — ");
                  const href = detailHref(row);
                  return (
                    <tr key={row.id} className={styles.row} onClick={() => router.push(href)}>
                      <td className={styles.td} title={title || row.id}>
                        <Link href={href} className={styles.subjectLink} onClick={(e) => e.stopPropagation()}>
                          <div className={styles.subjectName}>{row.subject_name_az || title || row.id}</div>
                          {row.code ? (
                            <div className={styles.subjectCode}>
                              {row.code}
                              {byCourse && (row.exam_count ?? 1) > 1 ? ` · ${row.exam_count} imtahan` : ""}
                            </div>
                          ) : null}
                        </Link>
                      </td>
                      <td className={`${styles.td} ${styles.date}`}>{row.start_date || "—"}</td>
                      <td className={`${styles.td} ${styles.kind}`}>{row.exam_status_az || "—"}</td>
                      <td className={`${styles.td} ${styles.tdNum}`}>{row.student_count}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
