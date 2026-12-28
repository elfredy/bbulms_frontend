import { redirect } from "next/navigation";

import { ExamAdmissionReportClient } from "@/components/ExamAdmissionReportClient";
import { ExamGraderReportClient } from "@/components/ExamGraderReportClient";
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

  const tabRaw = one(sp.tab);
  const tab =
    tabRaw === "session" ? "session" : tabRaw === "graders" ? "graders" : tabRaw === "admission" ? "admission" : tabRaw === "course" ? "course" : "exam";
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
              : tab === "graders"
                ? "FİN üzrə: hansı müəllim neçə imtahan yoxlayıb. Excel export mümkündür."
                : tab === "admission"
                  ? "Qrup və fənlər üzrə imtahana buraxılış. Q.b. limiti keçilibsə «buraxılmır», əks halda ✓."
                  : tab === "course"
                    ? "Fənn qrupunu seçin. İmtahanda oturan bütün tələbələr bir siyahıda, hər biri öz qrupu ilə göstərilir."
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
            className={`${reportTabs.tab} ${tab === "course" ? reportTabs.tabActive : ""}`}
            href={`/${locale}/dashboard/admin/reports?tab=course`}
          >
            Fənn qrupları üzrə imtahan vərəqi
          </a>
          <a
            className={`${reportTabs.tab} ${tab === "admission" ? reportTabs.tabActive : ""}`}
            href={`/${locale}/dashboard/admin/reports?tab=admission`}
          >
            İmtahana qədərki hesabat
          </a>
          <a
            className={`${reportTabs.tab} ${tab === "session" ? reportTabs.tabActive : ""}`}
            href={`/${locale}/dashboard/admin/reports?tab=session`}
          >
            Sessiya üzrə yekun hesabat
          </a>
          <a
            className={`${reportTabs.tab} ${tab === "graders" ? reportTabs.tabActive : ""}`}
            href={`/${locale}/dashboard/admin/reports?tab=graders`}
          >
            İmtahan yoxlama hesabatı
          </a>
        </div>
        {tab === "session" ? (
          <SessionFinalReportClient initial={filters} />
        ) : tab === "admission" ? (
          <ExamAdmissionReportClient initial={{ ...filters, courseId: one(sp.course_id) }} />
        ) : tab === "graders" ? (
          <ExamGraderReportClient initial={{ yearId: filters.yearId, semesterId: filters.semesterId }} />
        ) : (
          <ExamSheetReportClient
            key={tab}
            mode={tab === "course" ? "course" : "exam"}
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
