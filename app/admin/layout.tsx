import type { Metadata } from "next";
import type { ReactNode } from "react";

import { AdminNav } from "@/components/admin/admin-nav";
import { requirePageRole } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    title: t("لوحة الإدارة"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requirePageRole(["admin"]);
  return (
    <div className="container-page py-8">
      <AdminNav />
      {children}
    </div>
  );
}
