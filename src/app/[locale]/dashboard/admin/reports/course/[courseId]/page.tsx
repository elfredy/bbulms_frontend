import { redirect } from "next/navigation";

import { ExamSheetDetailClient } from "@/components/ExamSheetDetailClient";
import { getMe } from "@/lib/api";
import { canAccessAdminPath } from "@/lib/permissions";

import styles from "../../../../dashboard.module.css";

type Props = {
  params: Promise<{ locale: string; courseId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const BACK_KEYS = ["faculty_id", "education_year_id", "semester_id", "education_group_id", "q"];

export default async function AdminCourseExamSheetPage({ params, searchParams }: Props) {
  const { locale, courseId } = await params;
  const sp = await searchParams;
  const me = await getMe();
  if (!me) redirect(`/${locale}/login`);
  if (!canAccessAdminPath(me, "reports")) redirect(`/${locale}/dashboard`);

  const back = new URLSearchParams({ tab: "course" });
  for (const key of BACK_KEYS) {
    const value = sp[key];
    if (typeof value === "string" && value) back.set(key, value);
  }
  const repetition = sp.repetition === "1" ? 1 : 0;

  return (
    <div className={styles.pageWide}>
      <header className={`${styles.headerCard} exam-sheet-no-print`}>
        <div>
          <h1 className={styles.title}>Fənn qrupu üzrə imtahan vərəqi</h1>
          <p className={styles.meta}>Vərəqə baxın. Lazım olsa çap edin və ya PDF alın.</p>
        </div>
      </header>
      <div className={styles.content}>
        <ExamSheetDetailClient
          locale={locale}
          examId={courseId}
          apiBase={`/api/admin/exams/course-sheets/${encodeURIComponent(courseId)}/${repetition}`}
          backHref={`/${locale}/dashboard/admin/reports?${back.toString()}`}
        />
      </div>
    </div>
  );
}
