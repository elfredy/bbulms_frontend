"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { SearchableSelect } from "@/components/SearchableSelect";

import styles from "./AdminExam.module.css";

type Opt = { id: string; name_az?: string | null; code?: string | null };

type ExamItem = {
  id: string;
  course_id: string;
  course_code: string | null;
  subject_name_az: string | null;
  start_date: string | null;
  exam_status_az: string | null;
  student_count: number;
  coded_count?: number;
  confirmed?: boolean;
  group_names?: string | null;
  education_year_name?: string | null;
  semester_name?: string | null;
  grader_name?: string | null;
  grader_fin?: string | null;
  repetition?: number;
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

function optLabel(o: Opt): string {
  return o.name_az || o.code || o.id;
}

export function ExamGradeClient({ locale }: { locale: string }) {
  const router = useRouter();
  const [lookups, setLookups] = useState<Lookups | null>(null);
  const [facultyId, setFacultyId] = useState("");
  const [yearId, setYearId] = useState("");
  const [semesterId, setSemesterId] = useState("");
  const [groupId, setGroupId] = useState("");
  const [groups, setGroups] = useState<Opt[]>([]);
  const [repetitionFilter, setRepetitionFilter] = useState("");
  const [q, setQ] = useState("");
  const [qDraft, setQDraft] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pageSize = 50;
  const lastPage = Math.max(1, Math.ceil(total / pageSize));

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/exam-grade/lookups", { credentials: "include", cache: "no-store" });
        if (!res.ok) {
          if (alive) setError(await readDetail(res, "Lookup yüklənmədi"));
          return;
        }
        const data = (await res.json()) as Lookups;
        if (!alive) return;
        setLookups(data);
        setYearId(data.current_year_id || "");
      } catch {
        if (alive) setError("Lookup yüklənmədi");
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!yearId) {
      setGroups([]);
      setGroupId("");
      return;
    }
    const params = new URLSearchParams();
    params.set("education_year_id", yearId);
    if (facultyId) params.set("faculty_id", facultyId);
    let alive = true;
    fetch(`/api/exam-grade/groups?${params}`, { credentials: "include", cache: "no-store" })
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
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (facultyId) params.set("faculty_id", facultyId);
      if (yearId) params.set("education_year_id", yearId);
      if (semesterId) params.set("semester_id", semesterId);
      if (groupId) params.set("education_group_id", groupId);
      if (repetitionFilter !== "") params.set("repetition", repetitionFilter);
      if (q) params.set("q", q);
      params.set("page", String(page));
      params.set("page_size", String(pageSize));
      const res = await fetch(`/api/exam-grade?${params}`, { credentials: "include", cache: "no-store" });
      if (!res.ok) {
        setError(await readDetail(res, "İmtahan siyahısı yüklənmədi"));
        setExams([]);
        return;
      }
      const data = await res.json();
      setExams(data.items || []);
      setTotal(Number(data.total) || 0);
    } catch {
      setError("İmtahan siyahısı yüklənmədi");
      setExams([]);
    } finally {
      setBusy(false);
    }
  }, [facultyId, yearId, semesterId, groupId, repetitionFilter, q, page]);

  useEffect(() => {
    if (!lookups) return;
    void loadList();
  }, [lookups, loadList]);

  const openDetail = (examId: string) => {
    router.push(`/${locale}/dashboard/admin/exam-grading/${encodeURIComponent(examId)}`);
  };

  const facultyOpts = useMemo(
    () => (lookups?.faculties || []).map((o) => ({ id: o.id, label: optLabel(o) })),
    [lookups],
  );
  const yearOpts = useMemo(
    () => (lookups?.years || []).map((o) => ({ id: o.id, label: optLabel(o) })),
    [lookups],
  );
  const semesterOpts = useMemo(
    () => (lookups?.semesters || []).map((o) => ({ id: o.id, label: optLabel(o) })),
    [lookups],
  );
  const groupOpts = useMemo(
    () => groups.map((o) => ({ id: o.id, label: o.name_az || o.id })),
    [groups],
  );

  return (
    <div className={styles.main}>
      <div className={styles.toolbar} style={{ marginBottom: 0 }}>
        <div className={styles.field}>
          <span className={styles.label}>Fakültə</span>
          <SearchableSelect
            value={facultyId}
            options={[{ id: "", label: "Hamısı" }, ...facultyOpts]}
            onChange={(id) => {
              setFacultyId(id);
              setPage(1);
            }}
          />
        </div>
        <div className={styles.field}>
          <span className={styles.label}>Tədris ili</span>
          <SearchableSelect
            value={yearId}
            options={yearOpts}
            onChange={(id) => {
              setYearId(id);
              setPage(1);
            }}
          />
        </div>
        <div className={styles.field}>
          <span className={styles.label}>Semestr</span>
          <SearchableSelect
            value={semesterId}
            options={[{ id: "", label: "Hamısı" }, ...semesterOpts]}
            onChange={(id) => {
              setSemesterId(id);
              setPage(1);
            }}
          />
        </div>
        <div className={styles.field}>
          <span className={styles.label}>Qrup</span>
          <SearchableSelect
            value={groupId}
            options={[{ id: "", label: "Hamısı" }, ...groupOpts]}
            onChange={(id) => {
              setGroupId(id);
              setPage(1);
            }}
          />
        </div>
        <div className={styles.field}>
          <span className={styles.label}>Status</span>
          <select
            className={styles.select}
            value={repetitionFilter}
            onChange={(e) => {
              setRepetitionFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Hamısı</option>
            <option value="0">Əsas</option>
            <option value="1">Təkrar</option>
          </select>
        </div>
        <div className={styles.fieldGrow}>
          <span className={styles.label}>Axtarış</span>
          <div className={styles.searchRow}>
            <input
              className={styles.input}
              value={qDraft}
              placeholder="Fənn / kod / qrup"
              onChange={(e) => setQDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  setQ(qDraft.trim());
                  setPage(1);
                }
              }}
            />
            <button
              type="button"
              className={styles.btn}
              onClick={() => {
                setQ(qDraft.trim());
                setPage(1);
              }}
            >
              Axtar
            </button>
          </div>
        </div>
      </div>

      {error ? <p className={styles.error}>{error}</p> : null}

      <div className={styles.gridCard}>
        <div className={styles.tableWrap}>
          {!lookups || (busy && exams.length === 0) ? (
            <p className={styles.empty}>Yüklənir…</p>
          ) : exams.length === 0 ? (
            <p className={styles.empty}>Filterə uyğun imtahan yoxdur.</p>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={`${styles.th} ${styles.tdNum}`}>#</th>
                  <th className={styles.th}>Kod / Fənn</th>
                  <th className={styles.th}>Qrup</th>
                  <th className={styles.th}>İl / Semestr</th>
                  <th className={styles.th}>Status</th>
                  <th className={styles.th}>Tarix</th>
                  <th className={styles.th}>Şifrə</th>
                  <th className={styles.th}>Yoxlama</th>
                </tr>
              </thead>
              <tbody>
                {exams.map((row, idx) => (
                  <tr
                    key={row.id}
                    className={`${styles.row} ${styles.rowClickable}`}
                    onClick={() => openDetail(row.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openDetail(row.id);
                      }
                    }}
                    tabIndex={0}
                    role="link"
                    title="Detala keç"
                  >
                    <td className={`${styles.td} ${styles.tdNum}`}>{(page - 1) * pageSize + idx + 1}</td>
                    <td className={styles.td}>
                      <div>{row.course_code || "—"}</div>
                      <div className={styles.meta}>{row.subject_name_az}</div>
                    </td>
                    <td className={styles.td}>{row.group_names || "—"}</td>
                    <td className={styles.td}>
                      {[row.education_year_name, row.semester_name].filter(Boolean).join(" · ") || "—"}
                    </td>
                    <td className={styles.td}>
                      <span className={row.repetition === 1 ? styles.badgeRepeat : styles.badgeMain}>
                        {row.exam_status_az || (row.repetition === 1 ? "Təkrar" : "Əsas")}
                      </span>
                    </td>
                    <td className={styles.td}>{row.start_date || "—"}</td>
                    <td className={styles.td}>
                      {row.coded_count ?? 0}/{row.student_count}
                    </td>
                    <td className={styles.td}>
                      {row.confirmed ? "Təsdiqlənib" : "Gözləyir"}
                      {row.grader_name ? (
                        <div className={styles.meta}>
                          {row.grader_name}
                          {row.grader_fin ? ` · ${row.grader_fin}` : ""}
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className={styles.pager}>
        <button
          type="button"
          className={styles.btn}
          disabled={page <= 1 || busy}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
        >
          Əvvəlki
        </button>
        <span className={styles.meta}>
          Səhifə {page} / {lastPage} · {total} imtahan
        </span>
        <button
          type="button"
          className={styles.btn}
          disabled={page >= lastPage || busy}
          onClick={() => setPage((p) => p + 1)}
        >
          Növbəti
        </button>
      </div>
    </div>
  );
}
