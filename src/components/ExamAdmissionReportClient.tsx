"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { SearchableSelect } from "./SearchableSelect";
import layout from "./SessionFinalReport.module.css";
import styles from "./ExamAdmissionReport.module.css";

export type AdmissionReportFilters = {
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

type Subject = { key: string; course_id: string; name: string; credit: number | null };
type Cell = {
  status: "admitted" | "barred";
  mark: string;
  qb_count: number;
};
type StudentRow = {
  student_id: string;
  full_name: string;
  cells: Record<string, Cell>;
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

export function ExamAdmissionReportClient({ initial }: { initial: AdmissionReportFilters }) {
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
      const res = await fetch(`/api/admin/exam-admission-report?${params}`, {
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
      const res = await fetch(`/api/admin/exam-admission-report/export?${params}`, {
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
      a.download = `imtahana_qeder_${data?.education_group_name || "qrup"}.xlsx`;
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
    <div className={layout.page}>
      <div className={layout.filters}>
        <label className={layout.field}>
          <span className={layout.label}>Fakültə</span>
          <select className={layout.select} value={facultyId} onChange={(e) => setFacultyId(e.target.value)}>
            <option value="">Hamısı</option>
            {(lookups?.faculties ?? []).map((f) => (
              <option key={f.id} value={f.id}>
                {f.name_az || f.id}
              </option>
            ))}
          </select>
        </label>
        <label className={layout.field}>
          <span className={layout.label}>Tədris ili</span>
          <select className={layout.select} value={yearId} onChange={(e) => setYearId(e.target.value)}>
            {(lookups?.years ?? []).map((y) => (
              <option key={y.id} value={y.id}>
                {y.name_az || y.id}
              </option>
            ))}
          </select>
        </label>
        <label className={layout.field}>
          <span className={layout.label}>Semestr</span>
          <select className={layout.select} value={semesterId} onChange={(e) => setSemesterId(e.target.value)}>
            {(lookups?.semesters ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name_az || s.id}
              </option>
            ))}
          </select>
        </label>
        <label className={layout.field}>
          <span className={layout.label}>Akademik qrup</span>
          <SearchableSelect
            value={groupId}
            onChange={setGroupId}
            placeholder="Qrup seçin"
            searchPlaceholder="Qrup axtar…"
            options={groups.map((g) => ({ id: g.id, label: g.name_az || g.name || g.id }))}
            emptyText="Qrup tapılmadı"
          />
        </label>
        <div className={layout.actions}>
          <button type="button" className={layout.btnPrimary} disabled={busy || !groupId} onClick={() => void loadReport()}>
            {busy ? "Yüklənir…" : "Göstər"}
          </button>
          <button
            type="button"
            className={layout.btn}
            disabled={exporting || !groupId || !data}
            onClick={() => void exportExcel()}
          >
            {exporting ? "Excel…" : "Excel"}
          </button>
        </div>
      </div>

      {error ? <p className={layout.error}>{error}</p> : null}

      <div className={layout.tableCard}>
        <div className={layout.tableMeta}>
          <span>
            {data
              ? `${data.education_group_name || "Qrup"} · ${data.education_year_name || ""} · ${data.semester_name || ""} · ${students.length} tələbə · ${subjects.length} fənn`
              : "Qrup seçib «Göstər» basın"}
          </span>
        </div>
        <div className={layout.tableWrap}>
          {!data ? (
            <div className={layout.empty}>{busy ? "Yüklənir…" : "Hesabat hələ yüklənməyib."}</div>
          ) : subjects.length === 0 && students.length === 0 ? (
            <div className={layout.empty}>Bu qrup/semestr üçün məlumat tapılmadı.</div>
          ) : (
            <table className={layout.table}>
              <thead>
                <tr>
                  <th className={`${layout.th} ${layout.thSticky}`}>№</th>
                  <th className={`${layout.th} ${layout.thStickyName}`}>Tələbə</th>
                  {subjects.map((s) => (
                    <th key={s.key} className={`${layout.th} ${layout.thSubject} ${styles.subjectHead}`}>
                      {s.name}
                    </th>
                  ))}
                </tr>
                <tr className={layout.creditRow}>
                  <td className={`${layout.td} ${layout.tdSticky}`} />
                  <td className={`${layout.td} ${layout.tdStickyName}`}>Kredit</td>
                  {subjects.map((s) => (
                    <td key={`c-${s.key}`} className={`${layout.td} ${styles.subjectHead}`}>
                      {s.credit ?? "—"}
                    </td>
                  ))}
                </tr>
              </thead>
              <tbody>
                {students.map((st, idx) => (
                  <tr key={st.student_id}>
                    <td className={`${layout.td} ${layout.tdSticky} ${layout.tdNum}`}>{idx + 1}</td>
                    <td className={`${layout.td} ${layout.tdStickyName}`}>{st.full_name}</td>
                    {subjects.map((s) => {
                      const cell = st.cells?.[s.key];
                      if (!cell) {
                        return <td key={`${st.student_id}-${s.key}`} className={`${layout.td} ${styles.writeCell}`} />;
                      }
                      if (cell.status === "barred") {
                        return (
                          <td key={`${st.student_id}-${s.key}`} className={`${layout.td} ${styles.writeCell} ${styles.barred}`}>
                            buraxılmır
                          </td>
                        );
                      }
                      return (
                        <td
                          key={`${st.student_id}-${s.key}`}
                          className={`${layout.td} ${styles.writeCell} ${styles.done}`}
                          title="İmtahana buraxılır"
                        >
                          ✓
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {stats.map((row) => (
                  <tr key={row.key}>
                    <td className={`${layout.td} ${layout.tdSticky}`} />
                    <td className={`${layout.td} ${layout.tdStickyName} ${layout.statsLabel}`}>{row.label}</td>
                    {subjects.map((s) => (
                      <td key={`${row.key}-${s.key}`} className={`${layout.td} ${layout.tdNum}`}>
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
