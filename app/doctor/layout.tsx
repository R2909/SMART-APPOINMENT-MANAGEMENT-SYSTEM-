import type { Metadata } from "next";

import { DoctorBlockedState } from "@/components/doctor/doctor-blocked-state";
import { DoctorNav } from "@/components/doctor/doctor-nav";
import { DoctorProfileSummary } from "@/components/doctor/doctor-profile-summary";
import { requirePageRole } from "@/lib/auth/guards";
import { localizeDoctor } from "@/lib/i18n/data";
import { getI18n } from "@/lib/i18n/server";
import { getDoctor } from "@/lib/services/catalog";

/** Session-dependent shell: never prerender a doctor's workspace. */
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    title: t("مساحة الطبيب"),
    robots: { index: false, follow: false },
  };
}

/**
 * Doctor shell (#12): one role guard, one navigation model, one compact
 * identity block. Pages under `/doctor` no longer duplicate the guard and the
 * layout is the single place that decides what an unlinked account sees.
 */
export default async function DoctorLayout({
  children,
}: {
  // Next 15.5 generates a `LayoutProps` check that requires plain `ReactNode`
  // (`.next/types/app/doctor/layout.ts`), so the promise-children union from the
  // team convention does not typecheck here.
  children: React.ReactNode;
}) {
  const user = await requirePageRole(["doctor"]);
  const { locale, t } = await getI18n();

  if (!user.doctorId) {
    return (
      <div className="container-page py-10">
        <DoctorBlockedState />
      </div>
    );
  }

  const rawDoctor = await getDoctor(user.doctorId);
  const doctor = rawDoctor ? localizeDoctor(rawDoctor, locale) : undefined;
  const displayName = doctor?.name ?? user.name;
  const displayTitle = doctor?.title ?? t("طبيب");
  const initial = displayName.trim().charAt(0).toUpperCase() || "؟";

  return (
    <div className="container-page py-8">
      <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <DoctorNav />
        <DoctorProfileSummary
          name={displayName}
          title={displayTitle}
          initial={initial}
        />
      </div>
      {children}
    </div>
  );
}
