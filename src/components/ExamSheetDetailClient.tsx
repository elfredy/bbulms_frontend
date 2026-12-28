"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import styles from "./ExamSheetReport.module.css";

type Item = {
  full_name: string;
  group_name?: string;
  enter_code?: string;
  payment_mark?: string;
  before_point: string;
  exam_point: string;
  total_point: string;
  letter: string;
  status_kind?: string | null;
};

type Stats = {
  A: number;
  B: number;
  C: number;
  D: number;
  E: number;
  F: number;
  barred: number;
  absent: number;
  expelled: number;
  cancelled?: number;
};

type Sheet = {
  title: string;
  university: string;
  printed_at: string;
  exam_date?: string;
  education_year_name: string;
  faculty_name: string;
  speciality_name: string;
  subject_code: string;
  subject_name: string;
  grader_name?: string;
  education_lang_name: string;
  study_year: string;
  education_type_name: string;
  education_level_name: string;
  semester_name: string;
  group_names: string;
  /** Fənn qrupu vərəqi: hər tələbənin öz qrupu ayrıca sütunda */
  show_group?: boolean;
  items: Item[];
  stats: Stats;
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

export function ExamSheetDetailClient({
  locale,
  examId,
  backHref,
  apiBase,
}: {
  locale: string;
  examId: string;
  backHref: string;
  /** Default: admin exams API; yoxlayan üçün `/api/exam-grade/{id}` */
  apiBase?: string;
}) {
  const base = apiBase || `/api/admin/exams/${encodeURIComponent(examId)}`;
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const style = document.createElement("style");
    style.setAttribute("data-exam-sheet-print", "1");
    style.textContent = "@page { size: A4 portrait; margin: 8mm; } @media print { .exam-sheet-no-print { display: none !important; } }";
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  useEffect(() => {
    let alive = true;
    fetch(`${base}/sheet`, { credentials: "include", cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(await readDetail(res, "İmtahan vərəqi yüklənmədi"));
        return res.json() as Promise<Sheet>;
      })
      .then((data) => {
        if (alive) setSheet(data);
      })
      .catch((e: Error) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [examId, base]);

  async function downloadPdf() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${base}/sheet.pdf`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) {
        setError(await readDetail(res, "PDF alınmadı"));
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const name = [sheet?.subject_code, sheet?.subject_name].filter(Boolean).join("_").replace(/\s+/g, "_") || examId;
      const a = document.createElement("a");
      a.href = url;
      a.download = `imtahan_vereqi_${name}.pdf`;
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

  const stats = sheet?.stats;

  return (
    <div className={styles.page}>
      <div className={`${styles.bar} ${styles.noPrint}`}>
        <Link className={styles.back} href={backHref || `/${locale}/dashboard/admin/reports`}>
          Geri
        </Link>
        <button type="button" className={styles.btn} disabled={!sheet} onClick={() => window.print()}>
          Çap
        </button>
        <button type="button" className={styles.btnPrimary} disabled={!sheet || busy} onClick={() => void downloadPdf()}>
          PDF
        </button>
      </div>
      {error ? <p className={styles.error}>{error}</p> : null}
      {!sheet && !error ? <p className={styles.empty}>Yüklənir…</p> : null}
      {sheet ? (
        <div className={styles.stage}>
          <article className={styles.sheet}>
            <h2 className={styles.sheetTitle}>{sheet.title || "İmtahan vərəqi"}</h2>
            <p className={styles.sheetUni}>{sheet.university || "Bakı Biznes Universiteti"}</p>
            <div className={styles.numberLine}>
              <span>İmtahan vərəqi № __________</span>
              <span>
                <b>Tədris ili:</b> {sheet.education_year_name}
              </span>
            </div>
            <div className={styles.metaGrid}>
              <div>
                <p>
                  <b>Fakültə:</b> {sheet.faculty_name}
                </p>
                <p>
                  <b>İxtisas:</b> {sheet.speciality_name}
                </p>
                <p>
                  <b>Fənnin kodu:</b> {sheet.subject_code}
                </p>
                <p>
                  <b>Fənnin adı:</b> {sheet.subject_name}
                </p>
                <p>
                  <b>İmtahan götürən:</b>{" "}
                  {sheet.grader_name?.trim()
                    ? sheet.grader_name
                    : "______________________________"}
                </p>
                <p>
                  <b>Tarix:</b> {sheet.exam_date || "—"}
                </p>
              </div>
              <div>
                <p>
                  <b>Bölmə:</b> {sheet.education_lang_name}
                </p>
                <p>
                  <b>Təhsil ili:</b> {sheet.study_year}
                </p>
                <p>
                  <b>Təhsil forması:</b> {sheet.education_type_name}
                </p>
                <p>
                  <b>Təhsil səviyyəsi:</b> {sheet.education_level_name}
                </p>
                <p>
                  <b>Semestr:</b> {sheet.semester_name}
                </p>
                <p>
                  <b>Şərti qrup:</b> {sheet.group_names}
                </p>
              </div>
            </div>
            <table className={`${styles.sheetTable} ${sheet.show_group ? styles.sheetTableGroup : ""}`}>
              <thead>
                <tr>
                  <th>№</th>
                  <th>Tələbənin soyadı, adı və atasının adı</th>
                  {sheet.show_group ? <th>Qrup</th> : null}
                  <th>Şifrə</th>
                  <th>Semestr ərzində topladığı bal</th>
                  <th>İmtahanda topladığı bal</th>
                  <th>Ümumi bal</th>
                  <th>Balın hərfi işarəsi</th>
                </tr>
              </thead>
              <tbody>
                {(sheet.items || []).map((row, index) => (
                  <tr key={`${row.full_name}-${index}`}>
                    <td className={styles.center}>{index + 1}</td>
                    <td>{row.full_name}</td>
                    {sheet.show_group ? <td className={styles.center}>{row.group_name || "—"}</td> : null}
                    <td className={styles.center}>{row.enter_code || ""}</td>
                    <td className={styles.center}>{row.before_point}</td>
                    <td className={styles.center}>{row.exam_point}</td>
                    <td className={styles.center}>{row.total_point}</td>
                    <td className={styles.center}>{row.letter}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {stats ? (
              <div className={styles.foot}>
                <div>
                  <p>91-100 (A): {stats.A}</p>
                  <p>81-90 (B): {stats.B}</p>
                  <p>71-80 (C): {stats.C}</p>
                  <p>61-70 (D): {stats.D}</p>
                  <p>51-60 (E): {stats.E}</p>
                  <p>F (51-dən aşağı və ya imtahan 17-dən az): {stats.F}</p>
                </div>
                <div>
                  <p>Gəlmədi: {stats.absent}</p>
                  <p>Ləğv edildi: {stats.cancelled ?? (stats.barred || 0) + (stats.expelled || 0)}</p>
                </div>
                <div>
                  <p>Dekan _______________</p>
                  <p>İmtahanı qəbul edən _______________</p>
                  <p>Operator _______________</p>
                </div>
              </div>
            ) : null}
            <div className={styles.sheetFooter}>
              <span>{sheet.printed_at}</span>
              <span>İmtahan Vərəqi</span>
            </div>
          </article>
        </div>
      ) : null}
    </div>
  );
}
