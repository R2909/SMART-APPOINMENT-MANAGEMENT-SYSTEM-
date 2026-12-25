import Link from "next/link";

import { getI18n } from "@/lib/i18n/server";

export async function AdminNav() {
  const { t } = await getI18n();
  const links = [
    { href: "/admin", label: t("نظرة عامة") },
    { href: "/admin/appointments", label: t("المواعيد") },
    { href: "/admin/doctors", label: t("الأطباء") },
    { href: "/admin/services", label: t("الخدمات") },
    { href: "/admin/outbox", label: t("صندوق الصادر") },
    { href: "/admin/reports", label: t("التقارير") },
    { href: "/admin/audit", label: t("سجل التدقيق") },
    { href: "/admin/users", label: t("المستخدمون") },
  ];

  return (
    <nav
      className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-border bg-card p-1"
      aria-label={t("لوحة الإدارة")}
    >
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className="whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
