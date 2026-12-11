import type { Metadata } from "next";

import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { getUsers } from "@/lib/services/queries";
import { localizeDoctorName } from "@/lib/i18n/data";
import { getI18n } from "@/lib/i18n/server";
import { formatDateAr } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("المستخدمون") };
}

export default async function AdminUsersPage() {
  const { locale, t } = await getI18n();
  const users = await getUsers();

  return (
    <div>
      <PageHeader
        eyebrow={t("الوصول")}
        title={t("المستخدمون")}
        description={t(
          "حسابات تجريبية محلية. لا كلمات مرور ولا بيانات حساسة معروضة.",
        )}
      />
      <Card>
        <CardContent className="overflow-x-auto pt-5">
          <table className="w-full min-w-[600px] text-start text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th scope="col" className="p-3 text-start font-medium">{t("الاسم")}</th>
                <th scope="col" className="p-3 text-start font-medium">{t("البريد")}</th>
                <th scope="col" className="p-3 text-start font-medium">{t("الدور")}</th>
                <th scope="col" className="p-3 text-start font-medium">{t("أُنشئ")}</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-b border-border/60">
                  <td className="p-3 font-medium">
                    {user.role === "doctor" && user.doctorId
                      ? localizeDoctorName(user.doctorId, locale)
                      : user.name}
                  </td>
                  <td className="p-3 text-xs" dir="ltr">
                    {user.email}
                  </td>
                  <td className="p-3">
                    <Badge variant="outline">
                      {user.role === "patient"
                        ? t("مريض")
                        : user.role === "doctor"
                          ? t("طبيب")
                          : t("إدارة")}
                    </Badge>
                  </td>
                  <td className="p-3 text-xs text-muted-foreground">
                    {formatDateAr(
                      user.createdAt,
                      { day: "numeric", month: "short" },
                      locale,
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
