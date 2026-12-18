import Link from "next/link";
import { UserRoundX } from "lucide-react";

import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { getI18n } from "@/lib/i18n/server";

/**
 * Doctor area fallback for a session that has the doctor role but no linked
 * `doctors` row. Replaces the previous `return null` dead ends
 * (`app/doctor/appointments/page.tsx`, `app/doctor/schedule/page.tsx`) and
 * matches the dashboard message at `app/doctor/page.tsx:39-47`.
 */
export async function DoctorBlockedState() {
  const { t } = await getI18n();

  return (
    <EmptyState
      icon={UserRoundX}
      title={t("هذا الحساب غير مرتبط بملف طبيب")}
      description={t(
        "لا يمكن عرض المواعيد أو أوقات العمل قبل ربط الحساب بملف الطبيب. تواصل مع الإدارة لإكمال الربط.",
      )}
      action={
        <Button asChild variant="outline">
          <Link href="/">{t("العودة للرئيسية")}</Link>
        </Button>
      }
    />
  );
}
