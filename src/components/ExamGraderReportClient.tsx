"use client";

import { useCallback, useEffect, useState } from "react";

import styles from "./SessionFinalReport.module.css";

type Opt = { id: string; name_az?: string | null };
type Lookups = {
  current_year_id: string | null;
  years: Opt[];
  semesters: Opt[];
};
type ReportItem = {
  fin: string;
  first_name: string;
  last_name: string;
  full_name: string;
  exam_count: number;
};
type ReportData = {
  items: ReportItem[];
  teacher_count: number;
  exam_count: number;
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

export function ExamGraderReportClient({
  initial,
}: {
  initial: { yearId: string; semesterId: string };
}) {
  const [lookups, setLookups] = useState<Lookups | null>(null);
  const [yearId, setYearId] = useState(initial.yearId);
  const [semesterId, setSemesterId] = useState(initial.semesterId);
  const [finDraft, setFinDraft] = useState("");
  const [fin, setFin] = useState("");
  const [data, setData] = useState<ReportData | null>(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/admin/exams/lookups", { credentials: "include", cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(await readDetail(res, "Siyahı yüklənmədi"));
        return res.json() as Promise<Lookups>;
      })
      .then((next) => {
        if (!alive) return;
        setLookups(next);
        setYearId((prev) => prev || next.current_year_id || "");
      })
      .catch((e: Error) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, []);

  const query = useCallback(() => {
    const params = new URLSearchParams();
    if (yearId) params.set("education_year_id", yearId);
    if (semesterId) params.set("semester_id", semesterId);
    if (fin) params.set("fin", fin);
    return params.toString();
  }, [yearId, semesterId, fin]);

  const loadReport = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const qs = query();
      const res = await fetch(`/api/admin/exams/grader-report${qs ? `?${qs}` : ""}`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) throw new Error(await readDetail(res, "Hesabat yüklənmədi"));
      setData((await res.json()) as ReportData);
    } catch (e) {
      setData(null);
      setError(e instanceof Error ? e.message : "Hesabat yüklənmədi");
    } finally {
      setBusy(false);
    }
  }, [query]);

  useEffect(() => {
    if (!lookups) return;
    void loadReport();
  }, [lookups, loadReport]);

  async function exportExcel() {
    setExporting(true);
    setError(null);
    try {
      const qs = query();
      const res = await fetch(`/api/admin/exams/grader-report.xlsx${qs ? `?${qs}` : ""}`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) throw new Error(await readDetail(res, "Excel yüklənmədi"));
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "imtahan_yoxlama_hesabati.xlsx";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Excel yüklənmədi");
    } finally {
      setExporting(false);
    }
  }

  const applyFin = () => {
    const next = finDraft.trim().toUpperCase();
    if (next !== fin) setFin(next);
    else void loadReport();
  };

  const items = data?.items ?? [];

  return (
    <div className={styles.page}>
      <div className={styles.filters}>
        <label className={styles.field}>
          <span className={styles.label}>Tədris ili</span>
          <select className={styles.select} value={yearId} onChange={(e) => setYearId(e.target.value)}>
            <option value="">Hamısı</option>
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
          <span className={styles.label}>FİN</span>
          <input
            className={styles.input}
            value={finDraft}
            placeholder="FİN üzrə axtar"
            autoCapitalize="characters"
            onChange={(e) => setFinDraft(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === "Enter") applyFin();
            }}
          />
        </label>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.btnPrimary}
            disabled={busy}
            onClick={() => applyFin()}
          >
            {busy ? "Yüklənir…" : "Göstər"}
          </button>
          <button type="button" className={styles.btn} disabled={exporting || !data} onClick={() => void exportExcel()}>
            {exporting ? "Excel…" : "Excel"}
          </button>
        </div>
      </div>

      {error ? <p className={styles.error}>{error}</p> : null}

      <div className={styles.tableCard}>
        <div className={styles.tableMeta}>
          <span>
            {data
              ? `${data.teacher_count} müəllim · ${data.exam_count} təsdiqlənmiş imtahan`
              : "Hesabat yüklənir"}
          </span>
        </div>
        <div className={styles.tableWrap}>
          {!data ? (
            <div className={styles.empty}>{busy ? "Yüklənir…" : "Hesabat hələ yüklənməyib."}</div>
          ) : items.length === 0 ? (
            <div className={styles.empty}>Təsdiqlənmiş yoxlama tapılmadı.</div>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.th}>№</th>
                  <th className={styles.th}>FİN</th>
                  <th className={styles.th}>Ad</th>
                  <th className={styles.th}>Soyad</th>
                  <th className={styles.th}>Yoxlanılan imtahan sayı</th>
                </tr>
              </thead>
              <tbody>
                {items.map((row, index) => (
                  <tr key={row.fin}>
                    <td className={styles.td}>{index + 1}</td>
                    <td className={styles.td}>{row.fin}</td>
                    <td className={styles.td}>{row.first_name}</td>
                    <td className={styles.td}>{row.last_name}</td>
                    <td className={`${styles.td} ${styles.tdNum}`}>{row.exam_count}</td>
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
