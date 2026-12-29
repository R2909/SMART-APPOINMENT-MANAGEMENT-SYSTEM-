import type {
  Department,
  Doctor,
  DoctorWithDepartment,
  Service,
} from "@/lib/domain/types";
import type { Locale } from "@/lib/i18n/config";
import { translate } from "@/lib/i18n/messages";

type Pair = { en: string; tr: string };

const departments: Record<string, { name: Pair; description: Pair }> = {
  dep1: {
    name: {
      en: "Anxiety & Related Disorders",
      tr: "Kaygı ve İlgili Bozukluklar",
    },
    description: {
      en: "Assessment and treatment for panic attacks, social phobia, and general anxiety in a safe, supportive space.",
      tr: "Panik atak, sosyal fobi ve yaygın kaygı için güvenli ve destekleyici bir ortamda değerlendirme ve tedavi.",
    },
  },
  dep2: {
    name: {
      en: "Depression & Mood Disorders",
      tr: "Depresyon ve Duygudurum Bozuklukları",
    },
    description: {
      en: "Integrated care for mood disorders and depression, with a treatment plan built together with the patient.",
      tr: "Duygudurum bozuklukları ve depresyon için hasta ile birlikte oluşturulan tedavi planıyla bütüncül bakım.",
    },
  },
  dep3: {
    name: { en: "Family & Relationships", tr: "Aile ve İlişkiler" },
    description: {
      en: "Couples and family sessions to improve communication and resolve conflicts with evidence-based methods.",
      tr: "İletişimi geliştirmek ve çatışmaları bilimsel yöntemlerle çözmek için çift ve aile seansları.",
    },
  },
  dep4: {
    name: { en: "Addiction & Recovery", tr: "Bağımlılık ve İyileşme" },
    description: {
      en: "Assessment and recovery programs with complete confidentiality and respect.",
      tr: "Tam gizlilik ve saygıyla değerlendirme ve iyileşme programları.",
    },
  },
  dep5: {
    name: { en: "Children & Adolescents", tr: "Çocuklar ve Ergenler" },
    description: {
      en: "Psychological support for children, adolescents, and their families, respecting development and school context.",
      tr: "Çocuklar, ergenler ve aileleri için gelişimi ve okul bağlamını dikkate alan psikolojik destek.",
    },
  },
};

const services: Record<string, { name: Pair; description: Pair }> = {
  s1: {
    name: { en: "First Consultation", tr: "İlk Konsültasyon" },
    description: {
      en: "An initial assessment to understand your needs and agree on a plan.",
      tr: "İhtiyaçlarınızı anlamak ve bir plan üzerinde anlaşmak için ilk değerlendirme.",
    },
  },
  s2: {
    name: { en: "Individual Therapy", tr: "Bireysel Terapi" },
    description: {
      en: "A one-to-one session with a specialist for ongoing support.",
      tr: "Süregelen destek için bir uzmanla bire bir seans.",
    },
  },
  s3: {
    name: {
      en: "Cognitive Behavioural Therapy",
      tr: "Bilişsel Davranışçı Terapi",
    },
    description: {
      en: "A structured session addressing thinking and behaviour patterns.",
      tr: "Düşünce ve davranış kalıplarını ele alan yapılandırılmış bir seans.",
    },
  },
  s4: {
    name: { en: "Family Session", tr: "Aile Seansı" },
    description: {
      en: "A space for family dialogue and healthier communication.",
      tr: "Aile diyaloğu ve daha sağlıklı iletişim için bir alan.",
    },
  },
  s5: {
    name: { en: "Couples Session", tr: "Çift Seansı" },
    description: {
      en: "Support for the couple relationship and conflict resolution.",
      tr: "Çift ilişkisi ve çatışma çözümü için destek.",
    },
  },
  s6: {
    name: {
      en: "Comprehensive Psychological Assessment",
      tr: "Kapsamlı Psikolojik Değerlendirme",
    },
    description: {
      en: "A deeper assessment to define the treatment plan.",
      tr: "Tedavi planını belirlemek için daha derin bir değerlendirme.",
    },
  },
  s7: {
    name: { en: "Online Follow-up", tr: "Çevrimiçi Takip" },
    description: {
      en: "A short follow-up through a secure video session.",
      tr: "Güvenli bir görüntülü görüşme ile kısa takip.",
    },
  },
  s8: {
    name: { en: "Recovery Support", tr: "İyileşme Desteği" },
    description: {
      en: "A specialist session supporting addiction recovery.",
      tr: "Bağımlılık iyileşmesini destekleyen uzman seansı.",
    },
  },
};

const doctors: Record<
  string,
  { name: Pair; title: Pair; bio: Pair; base: { name: string; title: string; bio: string } }
> = {
  d1: {
    base: {
      name: "د. سارة العتيبي",
      title: "استشارية الطب النفسي",
      bio: "استشارية في اضطرابات القلق والهلع، تتبنى نهجًا علاجيًا معرفيًا سلوكيًا يركز على بناء المهارات واستعادة الثقة.",
    },
    name: { en: "Dr. Sarah Al-Otaibi", tr: "Dr. Sarah Al-Otaibi" },
    title: { en: "Consultant Psychiatrist", tr: "Psikiyatri Uzmanı" },
    bio: {
      en: "A consultant in anxiety and panic disorders who uses a cognitive-behavioural approach focused on skills and confidence.",
      tr: "Kaygı ve panik bozukluklarında uzman; beceri ve güven odaklı bilişsel davranışçı bir yaklaşım kullanır.",
    },
  },
  d2: {
    base: {
      name: "د. آرجون ميهتا",
      title: "أخصائي العلاج المعرفي السلوكي",
      bio: "أخصائي في العلاج المعرفي السلوكي، تدرّب في الهند والمملكة المتحدة، ويركز على القلق والوسواس القهري.",
    },
    name: { en: "Dr. Arjun Mehta", tr: "Dr. Arjun Mehta" },
    title: {
      en: "Cognitive Behavioural Therapist",
      tr: "Bilişsel Davranışçı Terapist",
    },
    bio: {
      en: "A CBT specialist trained in India and the UK, focusing on anxiety and obsessive-compulsive patterns.",
      tr: "Hindistan ve İngiltere'de eğitim almış, kaygı ve obsesif-kompulsif kalıplara odaklanan bir BDT uzmanı.",
    },
  },
  d3: {
    base: {
      name: "د. مريم القحطاني",
      title: "أخصائية العلاج الأسري والزواجي",
      bio: "أخصائية في علاج الأزواج والأسرة، تساعد على تحسين التواصل وبناء علاقات أكثر صحة واستقرارًا.",
    },
    name: { en: "Dr. Mariam Al-Qahtani", tr: "Dr. Mariam Al-Qahtani" },
    title: {
      en: "Family & Couples Therapist",
      tr: "Aile ve Çift Terapisti",
    },
    bio: {
      en: "A family and couples therapist helping improve communication and build healthier, more stable relationships.",
      tr: "İletişimi geliştirmeye ve daha sağlıklı, istikrarlı ilişkiler kurmaya yardımcı olan bir aile ve çift terapisti.",
    },
  },
  d4: {
    base: {
      name: "د. أمين ديالو",
      title: "أخصائي التعافي من الإدمان",
      bio: "أخصائي في تقييم وعلاج الإدمان، عمل في برامج تعافٍ في السنغال وفرنسا، ويبني خطة فردية تحترم الخصوصية.",
    },
    name: { en: "Dr. Amine Diallo", tr: "Dr. Amine Diallo" },
    title: {
      en: "Addiction Recovery Specialist",
      tr: "Bağımlılık İyileşme Uzmanı",
    },
    bio: {
      en: "An addiction specialist who has worked in recovery programmes in Senegal and France, building individual plans that respect privacy.",
      tr: "Senegal ve Fransa'da iyileşme programlarında çalışmış, gizliliğe saygılı bireysel planlar oluşturan bir bağımlılık uzmanı.",
    },
  },
  d5: {
    base: {
      name: "د. لوكاس مولر",
      title: "استشاري الطب النفسي",
      bio: "استشاري في الاكتئاب واضطرابات المزاج، تدرّب في ألمانيا، ويعمل على خطط علاجية متكاملة ومتابعة منظمة.",
    },
    name: { en: "Dr. Lucas Müller", tr: "Dr. Lucas Müller" },
    title: { en: "Consultant Psychiatrist", tr: "Psikiyatri Uzmanı" },
    bio: {
      en: "A consultant in depression and mood disorders trained in Germany, focused on integrated plans and consistent follow-up.",
      tr: "Almanya'da eğitim almış, bütüncül planlar ve düzenli takibe odaklanan depresyon ve duygudurum uzmanı.",
    },
  },
  d6: {
    base: {
      name: "د. نورة الحربي",
      title: "أخصائية نفسية للأطفال والمراهقين",
      bio: "متخصصة في الصحة النفسية للأطفال والمراهقين، وتعمل مع الأسرة والمدرسة لبناء بيئة داعمة.",
    },
    name: { en: "Dr. Noura Al-Harbi", tr: "Dr. Noura Al-Harbi" },
    title: {
      en: "Child & Adolescent Psychologist",
      tr: "Çocuk ve Ergen Psikoloğu",
    },
    bio: {
      en: "A child and adolescent psychologist working with families and schools to build a supportive environment.",
      tr: "Destekleyici bir ortam oluşturmak için aileler ve okullarla çalışan bir çocuk ve ergen psikoloğu.",
    },
  },
};

const languages: Record<string, Pair> = {
  العربية: { en: "Arabic", tr: "Arapça" },
  الإنجليزية: { en: "English", tr: "İngilizce" },
  الهندية: { en: "Hindi", tr: "Hintçe" },
  الفرنسية: { en: "French", tr: "Fransızca" },
  الألمانية: { en: "German", tr: "Almanca" },
  الكورية: { en: "Korean", tr: "Korece" },
  الروسية: { en: "Russian", tr: "Rusça" },
  الأردية: { en: "Urdu", tr: "Urduca" },
};

function pick(pair: Pair | undefined, locale: Locale, fallback: string): string {
  if (!pair || locale === "ar") return fallback;
  return pair[locale] ?? fallback;
}

export function localizeDepartment(
  department: Department,
  locale: Locale,
): Department {
  const entry = departments[department.id];
  return {
    ...department,
    name: pick(entry?.name, locale, department.name),
    description: pick(entry?.description, locale, department.description),
  };
}

export function localizeDepartmentName(
  departmentId: string,
  locale: Locale,
): string {
  return pick(departments[departmentId]?.name, locale, departmentId);
}

const doctorDepartments: Record<string, string> = {
  d1: "dep1",
  d2: "dep1",
  d3: "dep3",
  d4: "dep4",
  d5: "dep2",
  d6: "dep5",
};

export function localizeDoctorDepartmentName(
  doctorId: string,
  locale: Locale,
): string {
  return localizeDepartmentName(doctorDepartments[doctorId] ?? "", locale);
}

export function localizeDoctorName(doctorId: string, locale: Locale): string {
  return pick(doctors[doctorId]?.name, locale, doctorId);
}

export function localizeDoctorTitle(doctorId: string, locale: Locale): string {
  return pick(doctors[doctorId]?.title, locale, doctorId);
}

export function localizeServiceName(
  serviceId: string,
  locale: Locale,
): string {
  return pick(services[serviceId]?.name, locale, serviceId);
}

export function localizeServiceDescription(
  serviceId: string,
  locale: Locale,
): string {
  return pick(services[serviceId]?.description, locale, serviceId);
}

export function localizeService(service: Service, locale: Locale): Service {
  const entry = services[service.id];
  return {
    ...service,
    name: pick(entry?.name, locale, service.name),
    description: pick(entry?.description, locale, service.description),
  };
}

export function localizeLanguage(language: string, locale: Locale): string {
  return pick(languages[language], locale, language);
}

function localizeDoctorField(
  pair: Pair | undefined,
  base: string,
  current: string,
  locale: Locale,
): string {
  if (!pair || locale === "ar") return current;
  // A value edited in the dashboard/profile no longer matches the seed base,
  // so it wins over the static fixture translation (D8 review finding).
  // An intentionally cleared value ("") is also an edit (#55).
  if (current !== base) return current;
  return pair[locale] ?? current;
}

export function localizeDoctor<T extends Doctor>(doctor: T, locale: Locale): T {
  const entry = doctors[doctor.id];
  return {
    ...doctor,
    name: entry
      ? localizeDoctorField(entry.name, entry.base.name, doctor.name, locale)
      : doctor.name,
    title: entry
      ? localizeDoctorField(
          entry.title,
          entry.base.title,
          doctor.title,
          locale,
        )
      : doctor.title,
    bio: entry
      ? localizeDoctorField(entry.bio, entry.base.bio, doctor.bio, locale)
      : doctor.bio,
    languages: doctor.languages.map((language) =>
      localizeLanguage(language, locale),
    ),
  };
}

export function localizeDoctorWithDepartment(
  doctor: DoctorWithDepartment,
  locale: Locale,
): DoctorWithDepartment {
  return localizeDoctor(doctor, locale);
}

export function localizeNotificationTemplate(
  template: string,
  locale: Locale,
): string {
  const key =
    template === "appointment.pending"
      ? "طلب بانتظار الموافقة"
      : template === "appointment.confirmed"
        ? "تم تأكيد الموعد"
        : template === "appointment.cancelled"
          ? "تم إلغاء الموعد"
          : template === "appointment.rescheduled"
            ? "تمت إعادة جدولة الموعد"
            : template === "appointment.reminder" ||
                template === "appointment.reminder.24h" ||
                template === "appointment.reminder.1h"
              ? "تذكير بالموعد"
              : template === "appointment.completed"
                ? "تم إكمال الموعد"
                : template === "appointment.no_show"
                  ? "تم تسجيل عدم الحضور"
                  : template === "appointment.rejected"
                    ? "تم رفض الطلب"
                    : template;
  return translate(locale, key);
}

export function localizeChannel(channel: string, locale: Locale): string {
  if (channel === "email") return locale === "ar" ? "بريد" : "Email";
  if (channel === "sms") return "SMS";
  if (channel === "in_app") {
    return locale === "ar" ? "داخل التطبيق" : "In-app";
  }
  return channel;
}

export function localizeAuditSummary(
  type: string,
  locale: Locale,
): string {
  const key =
    type === "appointment.created"
      ? "تم إنشاء طلب موعد بانتظار الموافقة."
      : type === "appointment.approved"
        ? "تم تأكيد الموعد بعد المراجعة."
        : type === "appointment.rejected"
          ? "تم رفض طلب الموعد."
          : type === "appointment.rescheduled"
            ? "تمت إعادة جدولة الموعد."
            : type === "appointment.cancelled"
              ? "تم إلغاء الموعد."
              : type === "appointment.completed"
                ? "تم إكمال الموعد."
                : type === "appointment.no_show"
                  ? "تم تسجيل عدم حضور الموعد."
                  : type;
  return translate(locale, key);
}

export function localizeStatus(locale: Locale, status: string): string {
  const key =
    status === "pending"
      ? "بانتظار الموافقة"
      : status === "confirmed"
        ? "مؤكد"
        : status === "completed"
          ? "مكتمل"
          : status === "cancelled"
            ? "ملغى"
            : status === "no_show"
              ? "لم يحضر"
              : status;
  return translate(locale, key);
}

export function localizeSessionType(locale: Locale, type: string): string {
  return translate(locale, type === "online" ? "عن بعد" : "حضوري");
}

export function localizeGenderPreference(
  locale: Locale,
  preference: string,
): string {
  const key =
    preference === "female"
      ? "معالجة"
      : preference === "male"
        ? "معالج"
        : "لا يهم";
  return translate(locale, key);
}
