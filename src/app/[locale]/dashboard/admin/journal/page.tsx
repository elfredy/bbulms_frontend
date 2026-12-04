import { redirect } from "next/navigation";

import { AdminJournalClient } from "@/components/AdminJournalClient";
import { getMe } from "@/lib/api";
import { PERMS, canAccessAdminPath, hasPerm } from "@/lib/permissions";

import styles from "../../dashboard.module.css";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams?: Promise<{ course_id?: string; meeting_id?: string }>;
};

export default async function AdminJournalPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const sp = (await searchParams) ?? {};
  const me = await getMe();
  if (!me) redirect(`/${locale}/login`);
  if (!canAccessAdminPath(me, "journal")) redirect(`/${locale}/dashboard`);

  return (
    <div className={styles.pageWide}>
      <header className={styles.headerCard}>
        <div>
          <h1 className={styles.title}>Jurnal admin</h1>
          <p className={styles.meta}>
            Fənn qrupunu seçin, sonra qiymətləndirməni göstərin: jurnal, kollokvium, referat, imtahan və ya ümumi ballar.
          </p>
        </div>
      </header>
      <div className={styles.content}>
        <AdminJournalClient
          locale={locale}
          initialCourseId={(sp.course_id ?? "").trim() || undefined}
          initialMeetingId={(sp.meeting_id ?? "").trim() || undefined}
          canUzQb={hasPerm(me, PERMS.JOURNAL_UZQB)}
          canManage={hasPerm(me, PERMS.EDU_JOURNAL)}
          canEditAttendance={hasPerm(me, PERMS.JOURNAL_ATTENDANCE_EDIT)}
        />
      </div>
    </div>
  );
}
