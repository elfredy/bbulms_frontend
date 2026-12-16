import { redirect } from "next/navigation";

import { getMe } from "@/lib/api";

import styles from "../dashboard.module.css";

type Props = {
  params: Promise<{ locale: string }>;
};

export default async function TeacherExamsPage({ params }: Props) {
  const { locale } = await params;
  const me = await getMe();
  if (!me) redirect(`/${locale}/login`);

  return (
    <div className={styles.pageWide}>
      <header className={styles.headerCard}>
        <div>
          <h1 className={styles.title}>İmtahan balları</h1>
          <p className={styles.meta}>
            Müəllim imtahan yoxlaya bilməz. Ballar «İmtahan yoxlayanı» profili ilə yazılır.
          </p>
        </div>
      </header>
    </div>
  );
}
