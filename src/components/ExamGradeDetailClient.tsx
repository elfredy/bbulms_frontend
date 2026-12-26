"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { anyScoreOverMax, ExamScoreField, SCORE_OVER_MAX } from "@/components/ExamScoreField";

import styles from "./TeacherExam.module.css";
import adminStyles from "./AdminExam.module.css";

type ScoreRow = { code: string; point: string };

async function readDetail(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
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

export function ExamGradeDetailClient({ locale, examId }: { locale: string; examId: string }) {
  const router = useRouter();
  const listHref = `/${locale}/dashboard/admin/exam-grading`;
  const viewHref = `/${locale}/dashboard/admin/exam-grading/${encodeURIComponent(examId)}/view`;

  const [nameOpen, setNameOpen] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [fin, setFin] = useState("");
  const [nameBusy, setNameBusy] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [meta, setMeta] = useState<{
    exam_status_az?: string;
    subject_name_az?: string | null;
    course_code?: string | null;
    closed?: boolean;
    confirmed?: boolean;
    grader_name?: string;
    grader_fin?: string;
  } | null>(null);
  const [rows, setRows] = useState<ScoreRow[]>([]);
  const [points, setPoints] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [scorePopup, setScorePopup] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const locked = Boolean(meta?.confirmed);
  const finLookupSeq = useRef(0);
  const namesFromLookup = useRef(false);

  const loadScores = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/exam-grade/${encodeURIComponent(examId)}/anonymous-scores`, {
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
        grader_name: data.grader_name || "",
        grader_fin: data.grader_fin || "",
      });
      const map: Record<string, string> = {};
      for (const r of items) map[r.code] = r.point || "";
      setPoints(map);
      setReady(true);
    } catch {
      setError("Şifrələr yüklənmədi");
    } finally {
      setBusy(false);
    }
  }, [examId]);

  useEffect(() => {
    let alive = true;
    (async () => {
      setBusy(true);
      setError(null);
      try {
        const res = await fetch(`/api/exam-grade/${encodeURIComponent(examId)}/grader-name`, {
          credentials: "include",
          cache: "no-store",
        });
        if (!alive) return;
        if (res.ok) {
          const data = await res.json();
          setFirstName(String(data.first_name || ""));
          setLastName(String(data.last_name || ""));
          setFin(String(data.fin || ""));
        }
        const scores = await fetch(`/api/exam-grade/${encodeURIComponent(examId)}/anonymous-scores`, {
          credentials: "include",
          cache: "no-store",
        });
        if (!alive) return;
        if (!scores.ok) {
          setError(await readDetail(scores, "Şifrələr yüklənmədi"));
          setBusy(false);
          return;
        }
        const data = await scores.json();
        if (!alive) return;
        const confirmed = Boolean(data.confirmed);
        setMeta({
          exam_status_az: data.exam_status_az,
          subject_name_az: data.subject_name_az,
          course_code: data.course_code,
          closed: Boolean(data.closed),
          confirmed,
          grader_name: data.grader_name || "",
          grader_fin: data.grader_fin || "",
        });
        if (confirmed) {
          const items: ScoreRow[] = data.items || [];
          setRows(items);
          const map: Record<string, string> = {};
          for (const r of items) map[r.code] = r.point || "";
          setPoints(map);
          setReady(true);
          setNameOpen(false);
        } else {
          setReady(false);
          setNameOpen(true);
        }
      } catch {
        if (alive) setError("İmtahan yüklənmədi");
      } finally {
        if (alive) setBusy(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [examId]);

  const lookupFin = useCallback(async (raw: string) => {
    const pin = raw.trim().toUpperCase();
    const seq = ++finLookupSeq.current;
    if (pin.length < 5) {
      if (namesFromLookup.current) {
        setFirstName("");
        setLastName("");
        namesFromLookup.current = false;
      }
      return;
    }
    try {
      const res = await fetch(`/api/exam-grade/person-by-fin?fin=${encodeURIComponent(pin)}`, {
        credentials: "include",
        cache: "no-store",
      });
      if (seq !== finLookupSeq.current) return;
      const data = res.ok ? await res.json() : null;
      if (data?.found) {
        setFirstName(String(data.first_name || ""));
        setLastName(String(data.last_name || ""));
        namesFromLookup.current = true;
        return;
      }
      if (namesFromLookup.current) {
        setFirstName("");
        setLastName("");
        namesFromLookup.current = false;
      }
    } catch {
      /* axtarış alınmasa əl ilə yazmaq olar */
    }
  }, []);

  useEffect(() => {
    if (!nameOpen) return;
    const timer = window.setTimeout(() => {
      void lookupFin(fin);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [fin, nameOpen, lookupFin]);

  const closeNamePopup = () => {
    if (nameBusy) return;
    setNameOpen(false);
    setNameError(null);
    router.push(listHref);
  };

  const saveGraderName = async () => {
    const first = firstName.trim();
    const last = lastName.trim();
    const pin = fin.trim().toUpperCase();
    if (!first || !last || !pin) {
      setNameError("Müəllimin adı, soyadı və FİN-i yazılmalıdır");
      return;
    }
    setNameBusy(true);
    setNameError(null);
    try {
      const res = await fetch(`/api/exam-grade/${encodeURIComponent(examId)}/grader-name`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ first_name: first, last_name: last, fin: pin }),
      });
      if (!res.ok) {
        setNameError(await readDetail(res, "Məlumat saxlanılmadı"));
        return;
      }
      const saved = await res.json();
      setNameOpen(false);
      setMeta((prev) => ({
        ...(prev || {}),
        grader_name: saved.full_name || `${first} ${last}`,
        grader_fin: saved.fin || pin,
      }));
      await loadScores();
    } catch {
      setNameError("Məlumat saxlanılmadı");
    } finally {
      setNameBusy(false);
    }
  };

  const scorePayload = () => rows.map((r) => ({ code: r.code, point: points[r.code] ?? "" }));

  const save = async () => {
    if (locked) return;
    if (anyScoreOverMax(Object.values(points))) {
      setError(null);
      setScorePopup(SCORE_OVER_MAX);
      return;
    }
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
        const detail = await readDetail(res, "Ballar saxlanılmadı");
        if (detail.includes("50-dən çox")) setScorePopup(detail);
        else setError(detail);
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
    if (locked) return;
    if (anyScoreOverMax(Object.values(points))) {
      setError(null);
      setScorePopup(SCORE_OVER_MAX);
      return;
    }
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
        const detail = await readDetail(res, "Təsdiq alınmadı");
        if (detail.includes("50-dən çox")) setScorePopup(detail);
        else setError(detail);
        return;
      }
      const data = await res.json();
      setMeta((prev) => (prev ? { ...prev, confirmed: true } : prev));
      setOkMsg(`${data.saved || 0} bal təsdiqləndi`);
    } catch {
      setError("Təsdiq alınmadı");
    } finally {
      setSaving(false);
    }
  };

  const title =
    [meta?.course_code, meta?.subject_name_az].filter(Boolean).join(" — ") || "İmtahan yoxlama detal";

  return (
    <div className={adminStyles.detailWrap}>
      <div className={adminStyles.detailHeader}>
        <div>
          <Link href={listHref} className={adminStyles.backLink}>
            ← İmtahan yoxlama siyahısı
          </Link>
          <h2 className={adminStyles.detailTitle}>{busy && !meta ? "Yüklənir…" : title}</h2>
          <p className={styles.meta}>
            Yalnız fənn adı və şifrələr görünür. Bal: 0–50. «gəlmədi» və «ləğv edildi» sağdakı seçimdədir.
            {meta?.exam_status_az ? ` · ${meta.exam_status_az}` : ""}
            {locked ? " · Təsdiqlənib" : ""}
            {meta?.grader_name
              ? ` · Yoxlayan: ${meta.grader_name}${meta.grader_fin ? ` (${meta.grader_fin})` : ""}`
              : ""}
          </p>
        </div>
      </div>

      {error ? <p className={styles.error}>{error}</p> : null}
      {okMsg ? <p className={styles.ok}>{okMsg}</p> : null}
      {locked ? <p className={styles.ok}>Təsdiqlənib — ballar dəyişdirilə bilməz.</p> : null}

      <div className={styles.gridCard}>
        <div className={styles.tableWrap}>
          {!ready && nameOpen ? (
            <p className={styles.empty}>Yoxlamaya başlamaq üçün müəllim məlumatını daxil edin.</p>
          ) : busy && rows.length === 0 ? (
            <p className={styles.empty}>Yüklənir…</p>
          ) : ready && rows.length === 0 ? (
            <p className={styles.empty}>Şifrə tapılmadı. Əvvəlcə şifrələyənin kodları yazması lazımdır.</p>
          ) : !ready ? (
            <p className={styles.empty}>Yüklənir…</p>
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
                        <ExamScoreField
                          value={points[r.code] ?? ""}
                          disabled={saving}
                          inputClassName={styles.scoreInput}
                          onChange={(next) =>
                            setPoints((prev) => ({
                              ...prev,
                              [r.code]: next,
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
              disabled={!ready || saving || rows.length === 0}
              onClick={() => void save()}
            >
              {saving ? "Saxlanır…" : "Yadda saxla"}
            </button>
            <button
              type="button"
              className={adminStyles.btn}
              disabled={!ready || saving || rows.length === 0}
              onClick={() => void confirm()}
            >
              Təsdiqlə
            </button>
          </>
        ) : (
          <>
            <Link
              href={viewHref}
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

      {nameOpen ? (
        <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="grader-name-title">
          <form
            className={styles.modal}
            onSubmit={(e) => {
              e.preventDefault();
              void saveGraderName();
            }}
          >
            <h3 id="grader-name-title" className={styles.modalTitle}>
              İmtahanı yoxlayan müəllim
            </h3>
            <p className={styles.modalHint}>
              Ad, soyad və FİN saxlanılır. Ad soyad imtahan vərəqində «İmtahan götürən» bölməsinə yazılacaq; yoxlama sayı
              FİN-ə görə toplanır.
            </p>
            <label className={styles.modalField}>
              <span className={styles.modalLabel}>FİN</span>
              <input
                className={styles.modalInput}
                value={fin}
                autoFocus
                disabled={nameBusy}
                autoCapitalize="characters"
                onChange={(e) => setFin(e.target.value.toUpperCase())}
              />
            </label>
            <label className={styles.modalField}>
              <span className={styles.modalLabel}>Ad</span>
              <input
                className={styles.modalInput}
                value={firstName}
                disabled={nameBusy}
                onChange={(e) => {
                  namesFromLookup.current = false;
                  setFirstName(e.target.value);
                }}
              />
            </label>
            <label className={styles.modalField}>
              <span className={styles.modalLabel}>Soyad</span>
              <input
                className={styles.modalInput}
                value={lastName}
                disabled={nameBusy}
                onChange={(e) => {
                  namesFromLookup.current = false;
                  setLastName(e.target.value);
                }}
              />
            </label>
            {nameError ? <p className={styles.error}>{nameError}</p> : null}
            <div className={styles.modalActions}>
              <button type="button" className={styles.btn} disabled={nameBusy} onClick={closeNamePopup}>
                Ləğv et
              </button>
              <button type="submit" className={styles.btnPrimary} disabled={nameBusy}>
                {nameBusy ? "Saxlanır…" : "Davam et"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
      {scorePopup ? (
        <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="score-max-title">
          <div className={styles.modal}>
            <h3 id="score-max-title" className={styles.modalTitle}>
              Bal xətası
            </h3>
            <p className={styles.modalHint}>{scorePopup}</p>
            <div className={styles.modalActions}>
              <button type="button" className={styles.btnPrimary} onClick={() => setScorePopup(null)}>
                Bağla
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
