import { redirect } from "next/navigation";

import { AdminExamDetailClient } from "@/components/AdminExamDetailClient";
import { getMe } from "@/lib/api";
import { canAccessAdminPath } from "@/lib/permissions";

import styles from "../../../dashboard.module.css";

type Props = {
  params: Promise<{ locale: string; examId: string }>;
};

export default async function AdminExamDetailPage({ params }: Props) {
  const { locale, examId } = await params;
  const me = await getMe();
  if (!me) redirect(`/${locale}/login`);
  if (!canAccessAdminPath(me, "exams")) redirect(`/${locale}/dashboard`);

  return (
    <div className={styles.pageWide}>
      <header className={styles.headerCard}>
        <div>
          <h1 className={styles.title}>İmtahan detal</h1>
          <p className={styles.meta}>
            Şifrələmə, eksport və silmə bu səhifədədir.
            {me.is_superadmin ? " Superadmin ad ilə də bal yaza bilər (0–50, «gəlmədi» və ya «ləğv edildi»)." : ""}
          </p>
        </div>
      </header>
      <div className={styles.content}>
        <AdminExamDetailClient
          locale={locale}
          examId={examId}
          canScoreByName={Boolean(me.is_superadmin)}
        />
      </div>
    </div>
  );
}
