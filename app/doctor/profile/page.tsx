import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";

import { DoctorBlockedState } from "@/components/doctor/doctor-blocked-state";
import { ProfileEditor } from "@/components/doctor/profile-editor";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requirePageRole } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n/server";
import { getDoctorProfile } from "@/lib/services/doctor-profile";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    title: t("الملف الشخصي"),
    robots: { index: false, follow: false },
  };
}

export default async function DoctorProfilePage() {
  const user = await requirePageRole(["doctor"]);
  const { t } = await getI18n();
  if (!user.doctorId) return <DoctorBlockedState />;
  const profile = await getDoctorProfile(user);
  if (!profile) return <DoctorBlockedState />;
  const { doctor, phone } = profile;

  return (
    <div>
      <PageHeader
        eyebrow={t("مساحة الطبيب")}
        title={t("الملف الشخصي")}
        description={t(
          "حدّث بياناتك التي تظهر للمراجعين في صفحة الطبيب.",
        )}
        actions={
          <Button asChild variant="outline">
            <Link href={`/doctors/${doctor.id}`}>
              <ExternalLink className="size-4" aria-hidden="true" />
              {t("عرض الصفحة العامة")}
            </Link>
          </Button>
        }
      />
      <Card>
        <CardContent className="pt-5">
          <ProfileEditor
            initialProfile={{
              name: doctor.name,
              title: doctor.title,
              bio: doctor.bio,
              phone,
              languages: doctor.languages,
              sessionTypes: doctor.sessionTypes,
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
