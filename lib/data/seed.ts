import type {
  Appointment,
  AvailabilityException,
  AvailabilityRule,
  Department,
  Doctor,
  Role,
  Service,
} from "@/lib/domain/types";
import {
  addDaysToDateString,
  getWeekday,
  todayInClinic,
  zonedDateTimeToDate,
} from "@/lib/time";

export interface SeedUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  isGuest: boolean;
  doctorId?: string;
  password: string;
  createdAt?: string;
}

export interface SeedDoctorService {
  doctorId: string;
  serviceId: string;
}

export interface SeedData {
  departments: Department[];
  doctors: Doctor[];
  services: Service[];
  doctorServices: SeedDoctorService[];
  availabilityRules: AvailabilityRule[];
  availabilityExceptions: AvailabilityException[];
  appointments: Appointment[];
  users: SeedUser[];
}

export const DEMO_CREDENTIALS = {
  patient: { email: "patient@demo.com", password: "patient123" },
  doctor: { email: "doctor@demo.com", password: "doctor123" },
  admin: { email: "admin@demo.com", password: "admin123" },
} as const;

const WEEKDAYS_SUNDAY_TO_THURSDAY = [0, 1, 2, 3, 4];

function buildWeeklyRules(
  doctorId: string,
  startTime: string,
  endTime: string,
): AvailabilityRule[] {
  return WEEKDAYS_SUNDAY_TO_THURSDAY.map((weekday) => ({
    doctorId,
    weekday,
    startTime,
    endTime,
    slotMinutes: 30,
    bufferMinutes: 10,
  }));
}

/** Moves a date forward to the next Sun–Thu working day. */
function upcomingWorkingDate(daysAhead: number, today: string): string {
  let date = addDaysToDateString(today, daysAhead);
  while (getWeekday(date) === 5 || getWeekday(date) === 6) {
    date = addDaysToDateString(date, 1);
  }
  return date;
}

/** Moves a date backward to the previous Sun–Thu working day. */
function pastWorkingDate(daysAgo: number, today: string): string {
  let date = addDaysToDateString(today, -daysAgo);
  while (getWeekday(date) === 5 || getWeekday(date) === 6) {
    date = addDaysToDateString(date, -1);
  }
  return date;
}

function instant(date: string, time: string): string {
  return zonedDateTimeToDate(date, time).toISOString();
}

/**
 * Deterministic seed for the in-memory store, computed relative to `now`
 * so the demo always shows relevant upcoming dates.
 */
export function createSeedData(now: Date = new Date()): SeedData {
  const today = todayInClinic(now);
  const nowIso = now.toISOString();
  const daysAgoIso = (days: number) =>
    new Date(now.getTime() - days * 86_400_000).toISOString();

  const departments: Department[] = [
    {
      id: "dep1",
      name: "القلق والاضطرابات المرتبطة به",
      description:
        "تقييم وعلاج نوبات الهلع، الرهاب الاجتماعي، والقلق العام في بيئة آمنة وداعمة.",
    },
    {
      id: "dep2",
      name: "الاكتئاب واضطرابات المزاج",
      description:
        "رعاية متكاملة لاضطرابات المزاج والاكتئاب، مع خطة علاجية تُبنى بالتعاون مع المريض.",
    },
    {
      id: "dep3",
      name: "الأسرة والعلاقات",
      description:
        "جلسات للأزواج والأسرة لتحسين التواصل وحل الخلافات بأساليب علمية.",
    },
    {
      id: "dep4",
      name: "الإدمان والتعافي",
      description:
        "برامج تقييم ومتابعة للتعافي من الإدمان، بسرّية تامة واحترام كامل.",
    },
    {
      id: "dep5",
      name: "الأطفال والمراهقون",
      description:
        "دعم نفسي للأطفال والمراهقين وأسرهم، يراعي احتياجات النمو والبيئة المدرسية.",
    },
  ];

  const doctors: Doctor[] = [
    {
      id: "d1",
      name: "د. سارة العتيبي",
      title: "استشارية الطب النفسي",
      departmentId: "dep1",
      bio: "استشارية في اضطرابات القلق والهلع، تتبنى نهجًا علاجيًا معرفيًا سلوكيًا يركز على بناء المهارات واستعادة الثقة.",
      image: "/images/doctor-1.jpg",
      languages: ["العربية", "الإنجليزية"],
      sessionTypes: ["in_person", "online"],
      gender: "female",
      yearsExperience: 12,
      isActive: true,
    },
    {
      id: "d2",
      name: "د. آرجون ميهتا",
      title: "أخصائي العلاج المعرفي السلوكي",
      departmentId: "dep1",
      bio: "أخصائي في العلاج المعرفي السلوكي، تدرّب في الهند والمملكة المتحدة، ويركز على القلق والوسواس القهري.",
      image: "/images/doctor-2.jpg",
      languages: ["العربية", "الإنجليزية", "الهندية"],
      sessionTypes: ["in_person", "online"],
      gender: "male",
      yearsExperience: 10,
      isActive: true,
    },
    {
      id: "d3",
      name: "د. مريم القحطاني",
      title: "أخصائية العلاج الأسري والزواجي",
      departmentId: "dep3",
      bio: "أخصائية في علاج الأزواج والأسرة، تساعد على تحسين التواصل وبناء علاقات أكثر صحة واستقرارًا.",
      image: "/images/doctor-3.jpg",
      languages: ["العربية", "الإنجليزية"],
      sessionTypes: ["in_person", "online"],
      gender: "female",
      yearsExperience: 9,
      isActive: true,
    },
    {
      id: "d4",
      name: "د. أمين ديالو",
      title: "أخصائي التعافي من الإدمان",
      departmentId: "dep4",
      bio: "أخصائي في تقييم وعلاج الإدمان، عمل في برامج تعافٍ في السنغال وفرنسا، ويبني خطة فردية تحترم الخصوصية.",
      image: "/images/doctor-4.jpg",
      languages: ["العربية", "الإنجليزية", "الفرنسية"],
      sessionTypes: ["in_person", "online"],
      gender: "male",
      yearsExperience: 11,
      isActive: true,
    },
    {
      id: "d5",
      name: "د. لوكاس مولر",
      title: "استشاري الطب النفسي",
      departmentId: "dep2",
      bio: "استشاري في الاكتئاب واضطرابات المزاج، تدرّب في ألمانيا، ويعمل على خطط علاجية متكاملة ومتابعة منظمة.",
      image: "/images/doctor-5.jpg",
      languages: ["العربية", "الإنجليزية", "الألمانية"],
      sessionTypes: ["in_person", "online"],
      gender: "male",
      yearsExperience: 14,
      isActive: true,
    },
    {
      id: "d6",
      name: "د. نورة الحربي",
      title: "أخصائية نفسية للأطفال والمراهقين",
      departmentId: "dep5",
      bio: "متخصصة في الصحة النفسية للأطفال والمراهقين، وتعمل مع الأسرة والمدرسة لبناء بيئة داعمة.",
      image: "/images/doctor-6.jpg",
      languages: ["العربية", "الإنجليزية"],
      sessionTypes: ["in_person", "online"],
      gender: "female",
      yearsExperience: 8,
      isActive: true,
    },
  ];

  const services: Service[] = [
    {
      id: "s1",
      name: "الاستشارة الأولى",
      description: "تقييم أولي شامل مع الطبيب ووضع خطة مبدئية للخطوات القادمة.",
      durationMin: 50,
      isActive: true,
    },
    {
      id: "s2",
      name: "جلسة علاج فردي",
      description: "جلسة فردية للمتابعة العلاجية وبناء المهارات الشخصية.",
      durationMin: 50,
      isActive: true,
    },
    {
      id: "s3",
      name: "جلسة للأزواج",
      description: "جلسة مشتركة لتحسين التواصل وحل الخلافات بين الشريكين.",
      durationMin: 60,
      isActive: true,
    },
    {
      id: "s4",
      name: "جلسة أسرية",
      description: "جلسة تجمع أفراد الأسرة لمعالجة ديناميكيات العلاقة ودعم التوازن الأسري.",
      durationMin: 60,
      isActive: true,
    },
    {
      id: "s5",
      name: "جلسة للطفل والمراهق",
      description: "تقييم ودعم نفسي يناسب عمر الطفل أو المراهق واحتياجاته.",
      durationMin: 45,
      isActive: true,
    },
    {
      id: "s6",
      name: "تقييم واستشارة الإدمان",
      description: "تقييم متخصص وخطة تعافٍ أولية بسرّية تامة.",
      durationMin: 60,
      isActive: true,
    },
    {
      id: "s7",
      name: "متابعة عن بُعد",
      description: "جلسة متابعة قصيرة عبر الإنترنت لمن سبق له الحضور.",
      durationMin: 30,
      isActive: true,
    },
    {
      id: "s8",
      name: "تقييم نفسي شامل",
      description: "تقييم موسّع يشمل أدوات قياس ومقابلة تفصيلية وخطة توصيات.",
      durationMin: 90,
      isActive: true,
    },
  ];

  const doctorServices: SeedDoctorService[] = [
    { doctorId: "d1", serviceId: "s1" },
    { doctorId: "d1", serviceId: "s2" },
    { doctorId: "d1", serviceId: "s7" },
    { doctorId: "d2", serviceId: "s1" },
    { doctorId: "d2", serviceId: "s2" },
    { doctorId: "d2", serviceId: "s8" },
    { doctorId: "d3", serviceId: "s2" },
    { doctorId: "d3", serviceId: "s3" },
    { doctorId: "d3", serviceId: "s4" },
    { doctorId: "d4", serviceId: "s1" },
    { doctorId: "d4", serviceId: "s2" },
    { doctorId: "d4", serviceId: "s6" },
    { doctorId: "d5", serviceId: "s2" },
    { doctorId: "d5", serviceId: "s4" },
    { doctorId: "d5", serviceId: "s5" },
    { doctorId: "d6", serviceId: "s1" },
    { doctorId: "d6", serviceId: "s2" },
    { doctorId: "d6", serviceId: "s7" },
    { doctorId: "d6", serviceId: "s8" },
  ];

  const availabilityRules: AvailabilityRule[] = [
    ...buildWeeklyRules("d1", "09:00", "17:00"),
    ...buildWeeklyRules("d2", "10:00", "18:00"),
    ...buildWeeklyRules("d3", "09:00", "17:00"),
    ...buildWeeklyRules("d4", "10:00", "18:00"),
    ...buildWeeklyRules("d5", "09:00", "17:00"),
    ...buildWeeklyRules("d6", "10:00", "18:00"),
  ];

  const availabilityExceptions: AvailabilityException[] = [
    {
      id: "ex1",
      doctorId: "d2",
      date: upcomingWorkingDate(6, today),
      isClosed: true,
      note: "إجازة يوم واحد",
    },
    {
      id: "ex2",
      doctorId: "d1",
      date: upcomingWorkingDate(4, today),
      isClosed: false,
      startTime: "09:00",
      endTime: "12:00",
      note: "اجتماع صباحي",
    },
    {
      id: "ex3",
      doctorId: "d5",
      date: upcomingWorkingDate(3, today),
      isClosed: true,
      note: "مؤتمر تخصصي",
    },
  ];

  const users: SeedUser[] = [
    {
      id: "u-patient",
      name: "ليان العتيبي",
      email: DEMO_CREDENTIALS.patient.email,
      role: "patient",
      isGuest: false,
      password: DEMO_CREDENTIALS.patient.password,
      createdAt: daysAgoIso(40),
    },
    {
      id: "u-doctor",
      name: "د. سارة العتيبي",
      email: DEMO_CREDENTIALS.doctor.email,
      role: "doctor",
      isGuest: false,
      doctorId: "d1",
      password: DEMO_CREDENTIALS.doctor.password,
      createdAt: daysAgoIso(60),
    },
    {
      id: "u-admin",
      name: "أحمد المدير",
      email: DEMO_CREDENTIALS.admin.email,
      role: "admin",
      isGuest: false,
      password: DEMO_CREDENTIALS.admin.password,
      createdAt: daysAgoIso(90),
    },
    {
      id: "u-patient-2",
      name: "سعد الغامدي",
      email: "saad@demo.com",
      role: "patient",
      isGuest: false,
      password: "saad1234",
      createdAt: daysAgoIso(20),
    },
    {
      id: "u-patient-3",
      name: "هند المطيري",
      email: "hind@demo.com",
      role: "patient",
      isGuest: false,
      password: "hind1234",
      createdAt: daysAgoIso(12),
    },
  ];

  const appointments: Appointment[] = [
    {
      id: "apt-seed-1",
      patientId: "u-patient",
      patientName: "ليان العتيبي",
      patientEmail: "patient@demo.com",
      patientPhone: "0550000001",
      doctorId: "d1",
      serviceId: "s1",
      startAt: instant(upcomingWorkingDate(2, today), "10:00"),
      endAt: instant(upcomingWorkingDate(2, today), "10:50"),
      status: "pending",
      sessionType: "in_person",
      genderPreference: "female",
      reason: "أشعر بقلق متكرر وأرغب في تقييم أولي.",
      version: 1,
      createdAt: daysAgoIso(1),
      updatedAt: daysAgoIso(1),
    },
    {
      id: "apt-seed-2",
      patientId: "u-patient",
      patientName: "ليان العتيبي",
      patientEmail: "patient@demo.com",
      patientPhone: "0550000001",
      doctorId: "d2",
      serviceId: "s2",
      startAt: instant(upcomingWorkingDate(3, today), "11:00"),
      endAt: instant(upcomingWorkingDate(3, today), "11:50"),
      status: "confirmed",
      sessionType: "online",
      genderPreference: "any",
      version: 2,
      createdAt: daysAgoIso(3),
      updatedAt: daysAgoIso(2),
    },
    {
      id: "apt-seed-3",
      patientId: "u-patient",
      patientName: "ليان العتيبي",
      patientEmail: "patient@demo.com",
      patientPhone: "0550000001",
      doctorId: "d1",
      serviceId: "s2",
      startAt: instant(pastWorkingDate(7, today), "09:00"),
      endAt: instant(pastWorkingDate(7, today), "09:50"),
      status: "completed",
      sessionType: "in_person",
      genderPreference: "female",
      version: 2,
      createdAt: daysAgoIso(14),
      updatedAt: daysAgoIso(7),
    },
    {
      id: "apt-seed-4",
      patientId: "u-patient-2",
      patientName: "سعد الغامدي",
      patientEmail: "saad@demo.com",
      patientPhone: "0550000002",
      doctorId: "d3",
      serviceId: "s2",
      startAt: instant(upcomingWorkingDate(1, today), "15:00"),
      endAt: instant(upcomingWorkingDate(1, today), "15:50"),
      status: "pending",
      sessionType: "in_person",
      genderPreference: "any",
      reason: "أرغب في جلسة فردية لمتابعة الضغط اليومي.",
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "apt-seed-5",
      patientId: "u-patient-3",
      patientName: "هند المطيري",
      patientEmail: "hind@demo.com",
      patientPhone: "0550000003",
      doctorId: "d4",
      serviceId: "s2",
      startAt: instant(upcomingWorkingDate(5, today), "12:00"),
      endAt: instant(upcomingWorkingDate(5, today), "12:50"),
      status: "cancelled",
      sessionType: "in_person",
      genderPreference: "any",
      version: 2,
      createdAt: daysAgoIso(4),
      updatedAt: daysAgoIso(1),
      cancelledBy: "u-patient-3",
      cancellationReason: "تغير في الظروف",
    },
  ];

  return {
    departments,
    doctors,
    services,
    doctorServices,
    availabilityRules,
    availabilityExceptions,
    appointments,
    users,
  };
}
