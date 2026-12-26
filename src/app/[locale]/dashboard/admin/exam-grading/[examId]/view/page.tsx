import { redirect } from "next/navigation";

import { ExamSheetDetailClient } from "@/components/ExamSheetDetailClient";
import { getMe } from "@/lib/api";
import { canAccessAdminPath } from "@/lib/permissions";

import styles from "../../../../dashboard.module.css";

type Props = {
  params: Promise<{ locale: string; examId: string }>;
};

export default async function ExamGradeSheetViewPage({ params }: Props) {
  const { locale, examId } = await params;
  const me = await getMe();
  if (!me) redirect(`/${locale}/login`);
  if (!canAccessAdminPath(me, "exam-grading")) redirect(`/${locale}/dashboard`);

  const backHref = `/${locale}/dashboard/admin/exam-grading/${encodeURIComponent(examId)}`;

  return (
    <div className={styles.pageWide}>
      <header className={styles.headerCard}>
        <div>
          <h1 className={styles.title}>İmtahan vərəqi</h1>
          <p className={styles.meta}>Təsdiqlənmiş imtahan nəticələrinə baxış.</p>
        </div>
      </header>
      <div className={styles.content}>
        <ExamSheetDetailClient
          locale={locale}
          examId={examId}
          backHref={backHref}
          apiBase={`/api/exam-grade/${encodeURIComponent(examId)}`}
        />
      </div>
    </div>
  );
}
