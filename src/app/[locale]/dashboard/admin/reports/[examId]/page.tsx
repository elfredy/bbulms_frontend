import { redirect } from "next/navigation";

import { ExamSheetDetailClient } from "@/components/ExamSheetDetailClient";
import { getMe } from "@/lib/api";
import { canAccessAdminPath } from "@/lib/permissions";

import styles from "../../../dashboard.module.css";

type Props = {
  params: Promise<{ locale: string; examId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function one(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

export default async function AdminExamSheetPage({ params, searchParams }: Props) {
  const { locale, examId } = await params;
  const sp = await searchParams;
  const me = await getMe();
  if (!me) redirect(`/${locale}/login`);
  if (!canAccessAdminPath(me, "reports")) redirect(`/${locale}/dashboard`);

  const back = new URLSearchParams();
  const facultyId = one(sp.faculty_id);
  const yearId = one(sp.education_year_id);
  const semesterId = one(sp.semester_id);
  const groupId = one(sp.education_group_id);
  const q = one(sp.q);
  if (facultyId) back.set("faculty_id", facultyId);
  if (yearId) back.set("education_year_id", yearId);
  if (semesterId) back.set("semester_id", semesterId);
  if (groupId) back.set("education_group_id", groupId);
  if (q) back.set("q", q);
  const qs = back.toString();

  return (
    <div className={styles.pageWide}>
      <header className={`${styles.headerCard} exam-sheet-no-print`}>
        <div>
          <h1 className={styles.title}>İmtahan vərəqi</h1>
          <p className={styles.meta}>Vərəqə baxın. Lazım olsa çap edin və ya PDF alın.</p>
        </div>
      </header>
      <div className={styles.content}>
        <ExamSheetDetailClient
          locale={locale}
          examId={examId}
          backHref={`/${locale}/dashboard/admin/reports${qs ? `?${qs}` : ""}`}
        />
      </div>
    </div>
  );
}
