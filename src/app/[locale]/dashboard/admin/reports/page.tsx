import { redirect } from "next/navigation";

import { ExamSheetReportClient } from "@/components/ExamSheetReportClient";
import { SessionFinalReportClient } from "@/components/SessionFinalReportClient";
import { getMe } from "@/lib/api";
import { canAccessAdminPath } from "@/lib/permissions";

import styles from "../../dashboard.module.css";
import reportTabs from "./reports.module.css";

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

  const tab = one(sp.tab) === "session" ? "session" : "exam";
  const filters = {
    facultyId: one(sp.faculty_id),
    yearId: one(sp.education_year_id),
    semesterId: one(sp.semester_id),
    groupId: one(sp.education_group_id),
  };

  return (
    <div className={styles.pageWide}>
      <header className={styles.headerCard}>
        <div>
          <h1 className={styles.title}>Hesabatlar</h1>
          <p className={styles.meta}>
            {tab === "session"
              ? "Akademik qrup üzrə sessiya yekun bal matrisi. Excel export mümkündür."
              : "İmtahanı seçin. Vərəq açılır, oradan çap və PDF almaq olur."}
          </p>
        </div>
      </header>
      <div className={styles.content}>
        <div className={reportTabs.tabs}>
          <a
            className={`${reportTabs.tab} ${tab === "exam" ? reportTabs.tabActive : ""}`}
            href={`/${locale}/dashboard/admin/reports`}
          >
            İmtahan vərəqi
          </a>
          <a
            className={`${reportTabs.tab} ${tab === "session" ? reportTabs.tabActive : ""}`}
            href={`/${locale}/dashboard/admin/reports?tab=session`}
          >
            Sessiya üzrə yekun hesabat
          </a>
        </div>
        {tab === "session" ? (
          <SessionFinalReportClient initial={filters} />
        ) : (
          <ExamSheetReportClient
            locale={locale}
            initial={{
              ...filters,
              q: one(sp.q),
            }}
          />
        )}
      </div>
    </div>
  );
}
