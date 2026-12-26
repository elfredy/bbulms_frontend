import { redirect } from "next/navigation";

import { ExamGradeClient } from "@/components/ExamGradeClient";
import { getMe } from "@/lib/api";
import { canAccessAdminPath } from "@/lib/permissions";

import styles from "../../dashboard.module.css";

type Props = {
  params: Promise<{ locale: string }>;
};

export default async function ExamGradingPage({ params }: Props) {
  const { locale } = await params;
  const me = await getMe();
  if (!me) redirect(`/${locale}/login`);
  if (!canAccessAdminPath(me, "exam-grading")) redirect(`/${locale}/dashboard`);

  return (
    <div className={styles.pageWide}>
      <header className={styles.headerCard}>
        <div>
          <h1 className={styles.title}>İmtahan yoxlama</h1>
          <p className={styles.meta}>
            Siyahıdan imtahana klikləyib detal səhifəsində yoxlayın. Yalnız fənn adı və şifrələr görünür.
          </p>
        </div>
      </header>
      <div className={styles.content}>
        <ExamGradeClient locale={locale} />
      </div>
    </div>
  );
}
