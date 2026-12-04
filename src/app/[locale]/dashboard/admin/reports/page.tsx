import { redirect } from "next/navigation";

import { ExamSheetReportClient } from "@/components/ExamSheetReportClient";
import { getMe } from "@/lib/api";
import { canAccessAdminPath } from "@/lib/permissions";

import styles from "../../dashboard.module.css";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function one(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

export default async function AdminReportsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const sp = await searchParams;
  const me = await getMe();
  if (!me) redirect(`/${locale}/login`);
  if (!canAccessAdminPath(me, "reports")) redirect(`/${locale}/dashboard`);

  return (
    <div className={styles.pageWide}>
      <header className={styles.headerCard}>
        <div>
          <h1 className={styles.title}>Hesabatlar</h1>
          <p className={styles.meta}>İmtahanı seçin. Vərəq açılır, oradan çap və PDF almaq olur.</p>
        </div>
      </header>
      <div className={styles.content}>
        <ExamSheetReportClient
          locale={locale}
          initial={{
            facultyId: one(sp.faculty_id),
            yearId: one(sp.education_year_id),
            semesterId: one(sp.semester_id),
            groupId: one(sp.education_group_id),
            q: one(sp.q),
          }}
        />
      </div>
    </div>
  );
}
