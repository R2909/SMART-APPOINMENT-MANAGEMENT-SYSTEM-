"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Power } from "lucide-react";
import { toast } from "sonner";

import {
  toggleDoctorActiveAction,
  toggleServiceActiveAction,
} from "@/app/_actions/admin";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/client";

export function ToggleActiveButton({
  id,
  isActive,
  kind,
}: {
  id: string;
  isActive: boolean;
  kind: "doctor" | "service";
}) {
  const router = useRouter();
  const { t, tError } = useI18n();
  const [isPending, startTransition] = useTransition();

  function toggle() {
    startTransition(async () => {
      const result =
        kind === "doctor"
          ? await toggleDoctorActiveAction(id)
          : await toggleServiceActiveAction(id);
      if (result.ok) {
        toast.success(result.data.isActive ? t("تم التفعيل") : t("تم التعطيل"));
        router.refresh();
      } else {
        toast.error(tError(result.error.code, result.error.message));
      }
    });
  }

  return (
    <Button
      size="sm"
      variant={isActive ? "outline" : "default"}
      onClick={toggle}
      disabled={isPending}
    >
      {isPending ? (
        <Loader2 className="size-3.5 animate-spin" />
      ) : (
        <Power className="size-3.5" />
      )}
      {isActive ? t("تعطيل") : t("تفعيل")}
    </Button>
  );
}
