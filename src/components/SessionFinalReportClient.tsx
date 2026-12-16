"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";

import { SearchableSelect } from "./SearchableSelect";
import styles from "./SessionFinalReport.module.css";

export type SessionReportFilters = {
  facultyId: string;
  yearId: string;
  semesterId: string;
  groupId: string;
};

type Opt = { id: string; name_az?: string | null; name?: string | null };
type Lookups = {
  current_year_id: string | null;
  faculties: Opt[];
  years: Opt[];
  semesters: Opt[];
};

type Subject = { key: string; subject_id: string | null; name: string; credit: number | null };
type Grade = {
  score: number | null;
  score_text: string;
  letter: string;
  status: string | null;
  status_text: string | null;
};
type StudentRow = {
  student_id: string;
  full_name: string;
  grades: Record<string, Grade>;
};
type StatRow = { key: string; label: string; counts: Record<string, number> };
type ReportData = {
  education_group_name: string;
  education_year_name: string;
  semester_name: string;
  subjects: Subject[];
  students: StudentRow[];
  stats: StatRow[];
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

export function SessionFinalReportClient({ initial }: { initial: SessionReportFilters }) {
  const [lookups, setLookups] = useState<Lookups | null>(null);
  const [facultyId, setFacultyId] = useState(initial.facultyId);
  const [yearId, setYearId] = useState(initial.yearId);
  const [semesterId, setSemesterId] = useState(initial.semesterId);
  const [groupId, setGroupId] = useState(initial.groupId);
  const [groups, setGroups] = useState<Opt[]>([]);
  const [data, setData] = useState<ReportData | null>(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const keepGroup = useRef(Boolean(initial.groupId));

  useEffect(() => {
    let alive = true;
    fetch("/api/admin/session-report/lookups", { credentials: "include", cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(await readDetail(res, "Siyahı yüklənmədi"));
        return res.json() as Promise<Lookups>;
      })
      .then((next) => {
        if (!alive) return;
        setLookups(next);
        setYearId((prev) => prev || next.current_year_id || "");
        setSemesterId((prev) => prev || next.semesters?.[0]?.id || "");
      })
      .catch((e: Error) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, []);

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
    fetch(`/api/admin/session-report/groups?${params}`, { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((payload) => {
        if (!alive) return;
        const next = (payload?.items ?? []) as Opt[];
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

  const loadReport = useCallback(async () => {
    if (!yearId || !semesterId || !groupId) {
      setError("Tədris ili, semestr və akademik qrup seçin");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        education_year_id: yearId,
        semester_id: semesterId,
        education_group_id: groupId,
      });
      const res = await fetch(`/api/admin/session-report?${params}`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) {
        setError(await readDetail(res, "Hesabat yüklənmədi"));
        setData(null);
        return;
      }
      setData((await res.json()) as ReportData);
    } catch {
      setError("Hesabat yüklənmədi");
      setData(null);
    } finally {
      setBusy(false);
    }
  }, [yearId, semesterId, groupId]);

  async function exportExcel() {
    if (!yearId || !semesterId || !groupId) {
      setError("Tədris ili, semestr və akademik qrup seçin");
      return;
    }
    setExporting(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        education_year_id: yearId,
        semester_id: semesterId,
        education_group_id: groupId,
      });
      const res = await fetch(`/api/admin/session-report/export?${params}`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) {
        setError(await readDetail(res, "Excel yüklənmədi"));
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `sessiya_yekun_${data?.education_group_name || "qrup"}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError("Excel yüklənmədi");
    } finally {
      setExporting(false);
    }
  }

  const subjects = data?.subjects ?? [];
  const students = data?.students ?? [];
  const stats = data?.stats ?? [];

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
            placeholder="Qrup seçin"
            searchPlaceholder="Qrup axtar…"
            options={groups.map((g) => ({ id: g.id, label: g.name_az || g.name || g.id }))}
            emptyText="Qrup tapılmadı"
          />
        </label>
        <div className={styles.actions}>
          <button type="button" className={styles.btnPrimary} disabled={busy || !groupId} onClick={() => void loadReport()}>
            {busy ? "Yüklənir…" : "Göstər"}
          </button>
          <button
            type="button"
            className={styles.btn}
            disabled={exporting || !groupId || !data}
            onClick={() => void exportExcel()}
          >
            {exporting ? "Excel…" : "Excel"}
          </button>
        </div>
      </div>

      {error ? <p className={styles.error}>{error}</p> : null}

      <div className={styles.tableCard}>
        <div className={styles.tableMeta}>
          <span>
            {data
              ? `${data.education_group_name || "Qrup"} · ${data.education_year_name || ""} · ${data.semester_name || ""} · ${students.length} tələbə · ${subjects.length} fənn`
              : "Qrup seçib «Göstər» basın"}
          </span>
        </div>
        <div className={styles.tableWrap}>
          {!data ? (
            <div className={styles.empty}>{busy ? "Yüklənir…" : "Hesabat hələ yüklənməyib."}</div>
          ) : subjects.length === 0 && students.length === 0 ? (
            <div className={styles.empty}>Bu qrup/semestr üçün məlumat tapılmadı.</div>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={`${styles.th} ${styles.thSticky}`}>№</th>
                  <th className={`${styles.th} ${styles.thStickyName}`}>Tələbə</th>
                  {subjects.map((s) => (
                    <th key={s.key} className={`${styles.th} ${styles.thSubject}`} colSpan={2}>
                      {s.name}
                    </th>
                  ))}
                </tr>
                <tr className={styles.creditRow}>
                  <td className={`${styles.td} ${styles.tdSticky}`} />
                  <td className={`${styles.td} ${styles.tdStickyName}`}>Kredit</td>
                  {subjects.map((s) => (
                    <td key={`c-${s.key}`} className={styles.td} colSpan={2}>
                      {s.credit ?? "—"}
                    </td>
                  ))}
                </tr>
              </thead>
              <tbody>
                {students.map((st, idx) => (
                  <tr key={st.student_id}>
                    <td className={`${styles.td} ${styles.tdSticky} ${styles.tdNum}`}>{idx + 1}</td>
                    <td className={`${styles.td} ${styles.tdStickyName}`}>{st.full_name}</td>
                    {subjects.map((s) => {
                      const g = st.grades?.[s.key];
                      if (!g) {
                        return (
                          <Fragment key={`${st.student_id}-${s.key}`}>
                            <td className={styles.td} />
                            <td className={styles.td} />
                          </Fragment>
                        );
                      }
                      if (g.status) {
                        return (
                          <td key={`${st.student_id}-${s.key}`} className={`${styles.td} ${styles.tdStatus}`} colSpan={2}>
                            {g.status_text || "—"}
                          </td>
                        );
                      }
                      return (
                        <Fragment key={`${st.student_id}-${s.key}`}>
                          <td className={`${styles.td} ${styles.tdNum}`}>{g.score_text || ""}</td>
                          <td className={`${styles.td} ${styles.tdLetter}`}>{g.letter || ""}</td>
                        </Fragment>
                      );
                    })}
                  </tr>
                ))}
                {stats.map((row) => (
                  <tr key={row.key}>
                    <td className={`${styles.td} ${styles.tdSticky}`} />
                    <td className={`${styles.td} ${styles.tdStickyName} ${styles.statsLabel}`}>{row.label}</td>
                    {subjects.map((s) => (
                      <td key={`${row.key}-${s.key}`} className={`${styles.td} ${styles.tdNum}`} colSpan={2}>
                        {row.counts?.[s.key] ?? 0}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
