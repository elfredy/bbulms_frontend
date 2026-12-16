"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { SearchableSelect } from "@/components/SearchableSelect";

import styles from "./TeacherExam.module.css";
import adminStyles from "./AdminExam.module.css";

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
  course_close_status?: number;
  confirmed?: boolean;
};

type ScoreRow = { code: string; point: string };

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

async function downloadBlob(url: string, filename: string): Promise<void> {
  const res = await fetch(url, { credentials: "include", cache: "no-store" });
  if (!res.ok) throw new Error(await readDetail(res, "Yüklənmədi"));
  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
}

export function ExamGradeClient({ locale }: { locale: string }) {
  const [lookups, setLookups] = useState<Lookups | null>(null);
  const [facultyId, setFacultyId] = useState("");
  const [yearId, setYearId] = useState("");
  const [semesterId, setSemesterId] = useState("");
  const [repetitionFilter, setRepetitionFilter] = useState("");
  const [q, setQ] = useState("");
  const [qDraft, setQDraft] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [examId, setExamId] = useState("");
  const [meta, setMeta] = useState<{
    exam_status_az?: string;
    subject_name_az?: string | null;
    course_code?: string | null;
    closed?: boolean;
    confirmed?: boolean;
  } | null>(null);
  const [rows, setRows] = useState<ScoreRow[]>([]);
  const [points, setPoints] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const locked = Boolean(meta?.confirmed);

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

  const loadList = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (facultyId) params.set("faculty_id", facultyId);
      if (yearId) params.set("education_year_id", yearId);
      if (semesterId) params.set("semester_id", semesterId);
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
      const items: ExamItem[] = data.items || [];
      setExams(items);
      setTotal(Number(data.total) || 0);
      setExamId((current) => {
        if (current && !items.some((e) => e.id === current)) {
          setRows([]);
          setMeta(null);
          return "";
        }
        return current;
      });
    } catch {
      setError("İmtahan siyahısı yüklənmədi");
      setExams([]);
    } finally {
      setBusy(false);
    }
  }, [facultyId, yearId, semesterId, repetitionFilter, q, page]);

  useEffect(() => {
    if (!lookups) return;
    void loadList();
  }, [lookups, loadList]);

  const loadScores = useCallback(async (id: string) => {
    if (!id) return;
    setBusy(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch(`/api/exam-grade/${encodeURIComponent(id)}/anonymous-scores`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) {
        setError(await readDetail(res, "Şifrələr yüklənmədi"));
        setRows([]);
        return;
      }
      const data = await res.json();
      const items: ScoreRow[] = data.items || [];
      setRows(items);
      setMeta({
        exam_status_az: data.exam_status_az,
        subject_name_az: data.subject_name_az,
        course_code: data.course_code,
        closed: Boolean(data.closed),
        confirmed: Boolean(data.confirmed),
      });
      const map: Record<string, string> = {};
      for (const r of items) map[r.code] = r.point || "";
      setPoints(map);
      setExams((prev) =>
        prev.map((e) => (e.id === id ? { ...e, confirmed: Boolean(data.confirmed) } : e)),
      );
    } catch {
      setError("Şifrələr yüklənmədi");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (examId) void loadScores(examId);
  }, [examId, loadScores]);

  const scorePayload = () => rows.map((r) => ({ code: r.code, point: points[r.code] ?? "" }));

  const save = async () => {
    if (!examId || locked) return;
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch(`/api/exam-grade/${encodeURIComponent(examId)}/anonymous-scores`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scores: scorePayload() }),
      });
      if (!res.ok) {
        setError(await readDetail(res, "Ballar saxlanılmadı"));
        return;
      }
      const data = await res.json();
      setOkMsg(`${data.saved || 0} bal yadda saxlandı`);
    } catch {
      setError("Ballar saxlanılmadı");
    } finally {
      setSaving(false);
    }
  };

  const confirm = async () => {
    if (!examId || locked) return;
    if (!window.confirm("İmtahan ballarını təsdiqləmək istəyirsiniz? Təsdiqdən sonra bal dəyişmək mümkün olmayacaq.")) {
      return;
    }
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch(`/api/exam-grade/${encodeURIComponent(examId)}/confirm`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scores: scorePayload() }),
      });
      if (!res.ok) {
        setError(await readDetail(res, "Təsdiq alınmadı"));
        return;
      }
      const data = await res.json();
      setMeta((prev) => (prev ? { ...prev, confirmed: true } : prev));
      setExams((prev) => prev.map((e) => (e.id === examId ? { ...e, confirmed: true } : e)));
      setOkMsg(`${data.saved || 0} bal təsdiqləndi`);
    } catch {
      setError("Təsdiq alınmadı");
    } finally {
      setSaving(false);
    }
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

  const selected = exams.find((e) => e.id === examId);
  const title =
    meta?.subject_name_az ||
    selected?.subject_name_az ||
    selected?.course_code ||
    "İmtahan yoxlama";

  return (
    <div className={styles.wrap}>
      <div className={styles.main}>
        <div>
          <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 800 }}>{title}</h2>
          <p className={styles.meta}>
            Yalnız fənn adı və şifrələr görünür. Bal: 0–50 və ya «gəlmədi».
            {meta?.exam_status_az ? ` · ${meta.exam_status_az}` : ""}
            {locked ? " · Təsdiqlənib" : ""}
          </p>
        </div>

        <div className={adminStyles.toolbar} style={{ marginBottom: 0 }}>
          <div className={adminStyles.field}>
            <span className={adminStyles.label}>Fakültə</span>
            <SearchableSelect
              value={facultyId}
              options={[{ id: "", label: "Hamısı" }, ...facultyOpts]}
              onChange={(id) => {
                setFacultyId(id);
                setPage(1);
              }}
            />
          </div>
          <div className={adminStyles.field}>
            <span className={adminStyles.label}>Tədris ili</span>
            <SearchableSelect
              value={yearId}
              options={yearOpts}
              onChange={(id) => {
                setYearId(id);
                setPage(1);
              }}
            />
          </div>
          <div className={adminStyles.field}>
            <span className={adminStyles.label}>Semestr</span>
            <SearchableSelect
              value={semesterId}
              options={[{ id: "", label: "Hamısı" }, ...semesterOpts]}
              onChange={(id) => {
                setSemesterId(id);
                setPage(1);
              }}
            />
          </div>
          <div className={adminStyles.field}>
            <span className={adminStyles.label}>Status</span>
            <select
              className={adminStyles.select}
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
          <div className={adminStyles.fieldGrow}>
            <span className={adminStyles.label}>Axtarış</span>
            <input
              className={adminStyles.input}
              value={qDraft}
              placeholder="Fənn / kod"
              onChange={(e) => setQDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  setQ(qDraft.trim());
                  setPage(1);
                }
              }}
            />
          </div>
          <div className={adminStyles.toolbarActions}>
            <button
              type="button"
              className={adminStyles.btn}
              onClick={() => {
                setQ(qDraft.trim());
                setPage(1);
              }}
            >
              Axtar
            </button>
          </div>
        </div>

        {error ? <p className={styles.error}>{error}</p> : null}
        {okMsg ? <p className={styles.ok}>{okMsg}</p> : null}
        {locked ? <p className={styles.ok}>Təsdiqlənib — ballar dəyişdirilə bilməz.</p> : null}

        <div className={styles.gridCard}>
          <div className={styles.tableWrap}>
            {!examId ? (
              <p className={styles.empty}>Sağdan imtahan seçin.</p>
            ) : busy && rows.length === 0 ? (
              <p className={styles.empty}>Yüklənir…</p>
            ) : rows.length === 0 ? (
              <p className={styles.empty}>Şifrə tapılmadı. Əvvəlcə şifrələyənin kodları yazması lazımdır.</p>
            ) : (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th className={styles.th}>#</th>
                    <th className={styles.th}>Şifrə</th>
                    <th className={styles.th}>Bal</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={r.code} className={styles.row}>
                      <td className={`${styles.td} ${styles.tdCenter}`}>{i + 1}</td>
                      <td className={`${styles.td} ${styles.codeCell}`}>{r.code}</td>
                      <td className={`${styles.td} ${styles.tdCenter}`}>
                        {locked ? (
                          <span className={styles.codeCell}>{points[r.code] || "—"}</span>
                        ) : (
                          <input
                            className={styles.scoreInput}
                            value={points[r.code] ?? ""}
                            disabled={saving}
                            inputMode="decimal"
                            placeholder="0–50 / gəlmədi"
                            onChange={(e) =>
                              setPoints((prev) => ({
                                ...prev,
                                [r.code]: e.target.value,
                              }))
                            }
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className={adminStyles.actions}>
          {!locked ? (
            <>
              <button
                type="button"
                className={styles.btnPrimary}
                disabled={!examId || saving || rows.length === 0}
                onClick={() => void save()}
              >
                {saving ? "Saxlanır…" : "Yadda saxla"}
              </button>
              <button
                type="button"
                className={adminStyles.btn}
                disabled={!examId || saving || rows.length === 0}
                onClick={() => void confirm()}
              >
                Təsdiqlə
              </button>
            </>
          ) : (
            <>
              <Link
                href={`/${locale}/dashboard/admin/exam-grading/${encodeURIComponent(examId)}/view`}
                className={styles.btnPrimary}
                style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}
              >
                View
              </Link>
              <button
                type="button"
                className={adminStyles.btn}
                disabled={saving}
                onClick={() => {
                  void downloadBlob(
                    `/api/exam-grade/${encodeURIComponent(examId)}/sheet.pdf`,
                    `imtahan_vereqi_${examId}.pdf`,
                  ).catch((e: Error) => setError(e.message || "PDF alınmadı"));
                }}
              >
                PDF
              </button>
            </>
          )}
        </div>
      </div>

      <aside className={styles.side}>
        <h2 className={styles.sideTitle}>İmtahanlar</h2>
        <p className={styles.meta}>
          Səhifə {page} / {lastPage} · {total} imtahan
        </p>
        {exams.map((e) => (
          <button
            key={e.id}
            type="button"
            className={examId === e.id ? styles.examBtnActive : styles.examBtn}
            onClick={() => setExamId(e.id)}
          >
            <div>{e.subject_name_az || e.course_code || e.id}</div>
            <div className={styles.meta}>
              {e.course_code || ""} · {e.exam_status_az || ""} · {e.coded_count ?? 0}/{e.student_count} şifrə
              {e.confirmed ? " · Təsdiqlənib" : ""}
              {e.start_date ? ` · ${e.start_date}` : ""}
            </div>
          </button>
        ))}
        {!exams.length && !busy ? <p className={styles.meta}>Filterə uyğun imtahan yoxdur.</p> : null}
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <button
            type="button"
            className={adminStyles.btn}
            disabled={page <= 1 || busy}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Əvvəlki
          </button>
          <button
            type="button"
            className={adminStyles.btn}
            disabled={page >= lastPage || busy}
            onClick={() => setPage((p) => p + 1)}
          >
            Növbəti
          </button>
        </div>
      </aside>
    </div>
  );
}
