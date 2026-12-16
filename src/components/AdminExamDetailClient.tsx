"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import styles from "./AdminExam.module.css";

type StudentOpt = {
  student_id: string;
  full_name: string;
  status_name_az: string | null;
  enter_code?: string | null;
  code_prefix?: string | null;
  code_number?: string | null;
  point?: string;
};

type ExamMeta = {
  id: string;
  code: string | null;
  subject_name_az: string | null;
  start_date: string | null;
  start_time: string | null;
  end_time: string | null;
  exam_status_az: string | null;
  room_name: string | null;
  type_name_az: string | null;
  int_exam_type_name_az: string | null;
  education_year_name: string | null;
  semester_name_az: string | null;
};

async function readDetail(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
    if (Array.isArray(data?.detail))
      return data.detail.map((d: { msg?: string }) => d.msg || "").filter(Boolean).join("; ") || fallback;
  } catch {
    /* ignore */
  }
  return fallback;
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

export function AdminExamDetailClient({
  locale,
  examId,
  canScoreByName = false,
}: {
  locale: string;
  examId: string;
  canScoreByName?: boolean;
}) {
  const router = useRouter();
  const [exam, setExam] = useState<ExamMeta | null>(null);
  const [students, setStudents] = useState<StudentOpt[]>([]);
  const [codePrefix, setCodePrefix] = useState("");
  const [codeNumbers, setCodeNumbers] = useState<Record<string, string>>({});
  const [scorePoints, setScorePoints] = useState<Record<string, string>>({});
  const [examStatusAz, setExamStatusAz] = useState("");
  const [hasGrades, setHasGrades] = useState(false);
  const [gradedCount, setGradedCount] = useState(0);
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const listHref = `/${locale}/dashboard/admin/exams`;
  const viewHref = `/${locale}/dashboard/admin/exams/${encodeURIComponent(examId)}/view`;
  const codesLocked = hasGrades;

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const [examRes, scoresRes] = await Promise.all([
        fetch(`/api/admin/exams/${encodeURIComponent(examId)}`, {
          credentials: "include",
          cache: "no-store",
        }),
        fetch(`/api/admin/exams/${encodeURIComponent(examId)}/scores`, {
          credentials: "include",
          cache: "no-store",
        }),
      ]);
      if (!examRes.ok) {
        setError(await readDetail(examRes, "İmtahan tapılmadı"));
        setExam(null);
        return;
      }
      if (!scoresRes.ok) {
        setError(await readDetail(scoresRes, "Şifrələr yüklənmədi"));
        return;
      }
      const examData = (await examRes.json()) as ExamMeta;
      const scoresData = await scoresRes.json();
      const list: StudentOpt[] = scoresData.items || [];
      setExam(examData);
      setExamStatusAz(scoresData.exam_status_az || examData.exam_status_az || "");
      setStudents(list);
      setHasGrades(Boolean(scoresData.has_grades));
      setGradedCount(Number(scoresData.graded_count) || 0);
      setCodePrefix(String(scoresData.code_prefix || "").toUpperCase());
      const nums: Record<string, string> = {};
      const pts: Record<string, string> = {};
      for (const s of list) {
        nums[s.student_id] = s.code_number || "";
        pts[s.student_id] = s.point || "";
      }
      setCodeNumbers(nums);
      setScorePoints(pts);
    } catch {
      setError("Məlumat yüklənmədi");
    } finally {
      setBusy(false);
    }
  }, [examId]);

  useEffect(() => {
    void load();
  }, [load]);

  const submitCodes = async () => {
    if (codesLocked) {
      setError("Qiymətləndirmə var — şifrə və prefiks dəyişdirilə bilməz");
      return;
    }
    const prefix = codePrefix.trim().toUpperCase();
    if (prefix.length < 2) {
      setError("Prefiks ən azı 2 hərf olmalıdır (məs. AA)");
      return;
    }
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch(`/api/admin/exams/${encodeURIComponent(examId)}/codes`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prefix,
          items: students.map((s) => ({
            student_id: s.student_id,
            number: (codeNumbers[s.student_id] ?? "").trim(),
          })),
        }),
      });
      if (!res.ok) {
        setError(await readDetail(res, "Şifrələr saxlanılmadı"));
        return;
      }
      const data = await res.json();
      const savedPrefix = String(data.code_prefix || prefix).toUpperCase();
      setCodePrefix(savedPrefix);
      setStudents((prev) =>
        prev.map((s) => {
          const number = (codeNumbers[s.student_id] ?? "").trim();
          return {
            ...s,
            code_prefix: savedPrefix,
            code_number: number,
            enter_code: number ? `${savedPrefix}${number}` : "",
          };
        }),
      );
      setOkMsg(`${data.saved || 0} şifrə yadda saxlandı`);
    } catch {
      setError("Şifrələr saxlanılmadı");
    } finally {
      setSaving(false);
    }
  };

  const submitScores = async () => {
    if (!canScoreByName) return;
    setSaving(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch(`/api/admin/exams/${encodeURIComponent(examId)}/scores`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scores: students.map((s) => ({
            student_id: s.student_id,
            point: scorePoints[s.student_id] ?? "",
          })),
        }),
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

  const deleteExam = async () => {
    if (!window.confirm("İmtahanı silmək istəyirsiniz?")) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/exams/${encodeURIComponent(examId)}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) {
        setError(await readDetail(res, "Silinmədi"));
        return;
      }
      router.push(listHref);
    } catch {
      setError("Silinmədi");
    } finally {
      setSaving(false);
    }
  };

  const title = exam
    ? [exam.code, exam.subject_name_az].filter(Boolean).join(" — ") || "İmtahan detal"
    : "İmtahan detal";

  return (
    <div className={styles.detailWrap}>
      <div className={styles.detailHeader}>
        <div>
          <Link href={listHref} className={styles.backLink}>
            ← İmtahan siyahısı
          </Link>
          <h2 className={styles.detailTitle}>{busy && !exam ? "Yüklənir…" : title}</h2>
          {exam ? (
            <p className={styles.meta}>
              {[
                examStatusAz || exam.exam_status_az,
                exam.type_name_az,
                exam.start_date,
                exam.start_time && exam.end_time ? `${exam.start_time}–${exam.end_time}` : null,
                exam.room_name,
                exam.education_year_name,
                exam.semester_name_az,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          ) : null}
        </div>
        <div className={styles.detailActions}>
          {hasGrades ? (
            <Link href={viewHref} className={styles.btnPrimary} style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
              View
            </Link>
          ) : null}
          <button
            type="button"
            className={styles.btn}
            disabled={saving || busy}
            onClick={() => {
              void downloadBlob(
                `/api/admin/exams/${encodeURIComponent(examId)}/sheet.pdf`,
                `imtahan_vereqi_${examId}.pdf`,
              ).catch((e: Error) => setError(e.message || "PDF alınmadı"));
            }}
          >
            PDF
          </button>
          <button
            type="button"
            className={styles.btn}
            disabled={saving || busy}
            onClick={() => {
              void downloadBlob(
                `/api/admin/exams/${encodeURIComponent(examId)}/scores/export`,
                `imtahan_kodlar_${examId}.xlsx`,
              ).catch((e: Error) => setError(e.message || "Excel alınmadı"));
            }}
          >
            Excel
          </button>
          <button type="button" className={styles.btnDanger} disabled={saving || busy} onClick={() => void deleteExam()}>
            Sil
          </button>
        </div>
      </div>

      {error ? <p className={styles.error}>{error}</p> : null}
      {okMsg ? <p className={styles.ok}>{okMsg}</p> : null}
      {hasGrades ? (
        <p className={styles.ok}>
          Qiymətləndirmə var ({gradedCount} nəticə) — şifrə və prefiks dəyişdirilə bilməz. Baxış üçün View.
        </p>
      ) : null}

      <section className={styles.detailCard}>
        <div className={styles.detailCardHead}>
          <div>
            <h3 className={styles.sideTitle}>{codesLocked ? "Şifrələr (kilidli)" : "Şifrələmə"}</h3>
            <p className={styles.meta}>
              {codesLocked
                ? "Qiymətləndirmədən sonra şifrələr yalnız baxış üçündür."
                : "Prefiksi bir dəfə yazın (min. 2 hərf). Hər tələbəyə nömrəni əl ilə yazın (max. 4 rəqəm)."}
              {students.length ? ` · ${students.length} tələbə` : ""}
            </p>
          </div>
          <div className={styles.field} style={{ minWidth: 140, maxWidth: 200 }}>
            <span className={styles.label}>Şifrə prefiksi *</span>
            <input
              className={styles.input}
              value={codePrefix}
              onChange={(e) => setCodePrefix(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))}
              placeholder="AA"
              maxLength={8}
              disabled={codesLocked || saving}
              readOnly={codesLocked}
              style={{ fontFamily: "ui-monospace, monospace", fontWeight: 800, letterSpacing: "0.08em" }}
            />
          </div>
        </div>

        <div className={styles.detailTableWrap}>
          {busy && students.length === 0 ? (
            <p className={styles.empty}>Yüklənir…</p>
          ) : students.length === 0 ? (
            <p className={styles.empty}>Tələbə yoxdur.</p>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={`${styles.th} ${styles.tdNum}`}>#</th>
                  <th className={styles.th}>Prefiks</th>
                  <th className={styles.th}>Tələbə</th>
                  <th className={styles.th}>Nömrə</th>
                  <th className={styles.th}>Tam şifrə</th>
                  <th className={styles.th}>Bal</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s, i) => {
                  const num = codeNumbers[s.student_id] ?? "";
                  const full = codePrefix && num ? `${codePrefix}${num}` : s.enter_code || "—";
                  const point = scorePoints[s.student_id] ?? "";
                  return (
                    <tr key={s.student_id} className={styles.row}>
                      <td className={`${styles.td} ${styles.tdNum}`}>{i + 1}</td>
                      <td className={`${styles.td} ${styles.codeCell}`}>{codePrefix || "—"}</td>
                      <td className={styles.td}>
                        <div>{s.full_name}</div>
                        <div className={styles.meta}>{s.status_name_az || ""}</div>
                      </td>
                      <td className={styles.td}>
                        {codesLocked ? (
                          <span className={styles.codeCell}>{num || "—"}</span>
                        ) : (
                          <input
                            className={styles.scoreInput}
                            value={num}
                            onChange={(e) =>
                              setCodeNumbers((prev) => ({
                                ...prev,
                                [s.student_id]: e.target.value.replace(/\D/g, "").slice(0, 4),
                              }))
                            }
                            inputMode="numeric"
                            placeholder="001"
                            maxLength={4}
                          />
                        )}
                      </td>
                      <td className={`${styles.td} ${styles.codeCell}`}>{full}</td>
                      <td className={styles.td}>
                        {canScoreByName ? (
                          <input
                            className={styles.scoreInput}
                            value={point}
                            onChange={(e) =>
                              setScorePoints((prev) => ({
                                ...prev,
                                [s.student_id]: e.target.value,
                              }))
                            }
                            inputMode="decimal"
                            placeholder="0–50"
                            title="0–50 və ya gəlmədi"
                          />
                        ) : (
                          <span>{point || "—"}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div className={styles.actions} style={{ marginTop: 12 }}>
          {!codesLocked ? (
            <button
              type="button"
              className={styles.btnPrimary}
              disabled={saving || busy || students.length === 0}
              onClick={() => void submitCodes()}
            >
              {saving ? "Saxlanır…" : "Şifrələri saxla"}
            </button>
          ) : null}
          {canScoreByName ? (
            <button
              type="button"
              className={styles.btn}
              disabled={saving || busy || students.length === 0}
              onClick={() => void submitScores()}
            >
              Balları saxla
            </button>
          ) : null}
          {hasGrades ? (
            <Link href={viewHref} className={styles.btn} style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
              View — imtahan vərəqi
            </Link>
          ) : null}
        </div>
      </section>
    </div>
  );
}
