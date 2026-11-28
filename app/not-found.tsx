import Link from "next/link";
import { SearchX } from "lucide-react";

import { Button } from "@/components/ui/button";
import { getI18n } from "@/lib/i18n/server";

export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
      <span className="flex size-16 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        <SearchX className="size-8" aria-hidden="true" />
      </span>
      <h1 className="mt-5 text-2xl font-bold">{t("الصفحة غير موجودة")}</h1>
      <p className="mt-2 max-w-md text-sm leading-7 text-muted-foreground">
        {t(
          "ربما تغيّر الرابط أو أن الصفحة لم تُنشأ بعد. يمكنك العودة للرئيسية أو تصفح الأطباء.",
        )}
      </p>
      <div className="mt-6 flex gap-2">
        <Button asChild>
          <Link href="/">{t("العودة للرئيسية")}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/doctors">{t("تصفح الأطباء")}</Link>
        </Button>
      </div>
    </div>
  );
}
