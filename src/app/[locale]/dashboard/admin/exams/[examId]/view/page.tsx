import { redirect } from "next/navigation";

import { ExamSheetDetailClient } from "@/components/ExamSheetDetailClient";
import { getMe } from "@/lib/api";
import { canAccessAdminPath } from "@/lib/permissions";

import styles from "../../../../dashboard.module.css";

type Props = {
  params: Promise<{ locale: string; examId: string }>;
};

export default async function AdminExamSheetViewPage({ params }: Props) {
  const { locale, examId } = await params;
  const me = await getMe();
  if (!me) redirect(`/${locale}/login`);
  if (!canAccessAdminPath(me, "exams")) redirect(`/${locale}/dashboard`);

  const backHref = `/${locale}/dashboard/admin/exams/${encodeURIComponent(examId)}`;

  return (
    <div className={styles.pageWide}>
      <header className={styles.headerCard}>
        <div>
          <h1 className={styles.title}>İmtahan vərəqi</h1>
          <p className={styles.meta}>Qiymətləndirmə nəticələrinə baxış (yalnız oxuma).</p>
        </div>
      </header>
      <div className={styles.content}>
        <ExamSheetDetailClient locale={locale} examId={examId} backHref={backHref} />
      </div>
    </div>
  );
}
