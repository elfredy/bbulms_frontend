import { redirect } from "next/navigation";

import { ExamGradeDetailClient } from "@/components/ExamGradeDetailClient";
import { getMe } from "@/lib/api";
import { canAccessAdminPath } from "@/lib/permissions";

import styles from "../../../dashboard.module.css";

type Props = {
  params: Promise<{ locale: string; examId: string }>;
};

export default async function ExamGradeDetailPage({ params }: Props) {
  const { locale, examId } = await params;
  const me = await getMe();
  if (!me) redirect(`/${locale}/login`);
  if (!canAccessAdminPath(me, "exam-grading")) redirect(`/${locale}/dashboard`);

  return (
    <div className={styles.pageWide}>
      <header className={styles.headerCard}>
        <div>
          <h1 className={styles.title}>İmtahan yoxlama detal</h1>
          <p className={styles.meta}>
            Balı şifrənin qarşısına yazın (0–50). «gəlmədi» və «ləğv edildi» sağdakı seçimdən seçilir. Yalnız fənn adı və şifrələr görünür.
          </p>
        </div>
      </header>
      <div className={styles.content}>
        <ExamGradeDetailClient locale={locale} examId={examId} />
      </div>
    </div>
  );
}
