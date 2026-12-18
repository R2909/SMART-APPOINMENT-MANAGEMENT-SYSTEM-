#!/usr/bin/env node
/**
 * scripts/seed-supabase.mjs
 *
 * Idempotent seed for the Supabase project:
 *   1. catalog (departments, doctors, services, links, availability rules),
 *   2. demo auth users (patient@demo.com / doctor@demo.com / admin@demo.com),
 *   3. profile roles + doctors.profile_id links.
 *
 * Requires the service-role key; bypasses RLS by design and is server-only.
 * NEVER run this in a browser or commit the key.
 *
 * Usage:
 *   node scripts/seed-supabase.mjs
 *   node scripts/seed-supabase.mjs --env=.env.local
 *
 * Dependency note: `dotenv` is optional. If it is not installed the script
 * falls back to a minimal .env parser so the repo works before `npm i dotenv`.
 */

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { createClient } from "@supabase/supabase-js";

const ROOT = process.cwd();

/* ------------------------------------------------------------------------- */
/* Env loading                                                               */
/* ------------------------------------------------------------------------- */
function parseEnvFile(path) {
  const content = readFileSync(path, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const [, key, rawValue] = match;
    if (process.env[key] !== undefined) continue; // never override real env
    let value = rawValue.trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

async function loadEnv(file = ".env.local") {
  const envPath = resolve(ROOT, file);
  if (!existsSync(envPath)) {
    return { mode: "missing", path: envPath };
  }
  try {
    const dotenv = await import("dotenv");
    dotenv.config({ path: envPath });
    return { mode: "dotenv", path: envPath };
  } catch {
    parseEnvFile(envPath);
    return { mode: "fallback-parser", path: envPath };
  }
}

/* ------------------------------------------------------------------------- */
/* Catalog (mirrors lib/data/seed.ts)                                        */
/* ------------------------------------------------------------------------- */
const DEPARTMENTS = [
  {
    id: "dep1",
    name: "القلق والاضطرابات المرتبطة به",
    description:
      "تقييم وعلاج نوبات الهلع، الرهاب الاجتماعي، والقلق العام في بيئة آمنة وداعمة.",
    sort_order: 1,
    is_active: true,
  },
  {
    id: "dep2",
    name: "الاكتئاب واضطرابات المزاج",
    description:
      "رعاية متكاملة لاضطرابات المزاج والاكتئاب، مع خطة علاجية تُبنى بالتعاون مع المريض.",
    sort_order: 2,
    is_active: true,
  },
  {
    id: "dep3",
    name: "الأسرة والعلاقات",
    description: "جلسات للأزواج والأسرة لتحسين التواصل وحل الخلافات بأساليب علمية.",
    sort_order: 3,
    is_active: true,
  },
  {
    id: "dep4",
    name: "الإدمان والتعافي",
    description: "برامج تقييم ومتابعة للتعافي من الإدمان، بسرّية تامة واحترام كامل.",
    sort_order: 4,
    is_active: true,
  },
  {
    id: "dep5",
    name: "الأطفال والمراهقون",
    description:
      "دعم نفسي للأطفال والمراهقين وأسرهم، يراعي احتياجات النمو والبيئة المدرسية.",
    sort_order: 5,
    is_active: true,
  },
];

const DOCTORS = [
  {
    id: "d1",
    department_id: "dep1",
    name: "د. سارة العتيبي",
    title: "استشارية الطب النفسي",
    bio: "استشارية في اضطرابات القلق والهلع، تتبنى نهجًا علاجيًا معرفيًا سلوكيًا يركز على بناء المهارات واستعادة الثقة.",
    image: "/images/doctor-1.jpg",
    languages: ["العربية", "الإنجليزية"],
    session_types: ["in_person", "online"],
    gender: "female",
    years_experience: 12,
    is_active: true,
  },
  {
    id: "d2",
    department_id: "dep1",
    name: "د. آرجون ميهتا",
    title: "أخصائي العلاج المعرفي السلوكي",
    bio: "أخصائي في العلاج المعرفي السلوكي، تدرّب في الهند والمملكة المتحدة، ويركز على القلق والوسواس القهري.",
    image: "/images/doctor-2.jpg",
    languages: ["العربية", "الإنجليزية", "الهندية"],
    session_types: ["in_person", "online"],
    gender: "male",
    years_experience: 10,
    is_active: true,
  },
  {
    id: "d3",
    department_id: "dep3",
    name: "د. مريم القحطاني",
    title: "أخصائية العلاج الأسري والزواجي",
    bio: "أخصائية في علاج الأزواج والأسرة، تساعد على تحسين التواصل وبناء علاقات أكثر صحة واستقرارًا.",
    image: "/images/doctor-3.jpg",
    languages: ["العربية", "الإنجليزية"],
    session_types: ["in_person", "online"],
    gender: "female",
    years_experience: 9,
    is_active: true,
  },
  {
    id: "d4",
    department_id: "dep4",
    name: "د. أمين ديالو",
    title: "أخصائي التعافي من الإدمان",
    bio: "أخصائي في تقييم وعلاج الإدمان، عمل في برامج تعافٍ في السنغال وفرنسا، ويبني خطة فردية تحترم الخصوصية.",
    image: "/images/doctor-4.jpg",
    languages: ["العربية", "الإنجليزية", "الفرنسية"],
    session_types: ["in_person", "online"],
    gender: "male",
    years_experience: 11,
    is_active: true,
  },
  {
    id: "d5",
    department_id: "dep2",
    name: "د. لوكاس مولر",
    title: "استشاري الطب النفسي",
    bio: "استشاري في الاكتئاب واضطرابات المزاج، تدرّب في ألمانيا، ويعمل على خطط علاجية متكاملة ومتابعة منظمة.",
    image: "/images/doctor-5.jpg",
    languages: ["العربية", "الإنجليزية", "الألمانية"],
    session_types: ["in_person", "online"],
    gender: "male",
    years_experience: 14,
    is_active: true,
  },
  {
    id: "d6",
    department_id: "dep5",
    name: "د. نورة الحربي",
    title: "أخصائية نفسية للأطفال والمراهقين",
    bio: "متخصصة في الصحة النفسية للأطفال والمراهقين، وتعمل مع الأسرة والمدرسة لبناء بيئة داعمة.",
    image: "/images/doctor-6.jpg",
    languages: ["العربية", "الإنجليزية"],
    session_types: ["in_person", "online"],
    gender: "female",
    years_experience: 8,
    is_active: true,
  },
];

const SERVICES = [
  {
    id: "s1",
    name: "الاستشارة الأولى",
    description: "تقييم أولي شامل مع الطبيب ووضع خطة مبدئية للخطوات القادمة.",
    duration_min: 50,
    is_active: true,
  },
  {
    id: "s2",
    name: "جلسة علاج فردي",
    description: "جلسة فردية للمتابعة العلاجية وبناء المهارات الشخصية.",
    duration_min: 50,
    is_active: true,
  },
  {
    id: "s3",
    name: "جلسة للأزواج",
    description: "جلسة مشتركة لتحسين التواصل وحل الخلافات بين الشريكين.",
    duration_min: 60,
    is_active: true,
  },
  {
    id: "s4",
    name: "جلسة أسرية",
    description:
      "جلسة تجمع أفراد الأسرة لمعالجة ديناميكيات العلاقة ودعم التوازن الأسري.",
    duration_min: 60,
    is_active: true,
  },
  {
    id: "s5",
    name: "جلسة للطفل والمراهق",
    description: "تقييم ودعم نفسي يناسب عمر الطفل أو المراهق واحتياجاته.",
    duration_min: 45,
    is_active: true,
  },
  {
    id: "s6",
    name: "تقييم واستشارة الإدمان",
    description: "تقييم متخصص وخطة تعافٍ أولية بسرّية تامة.",
    duration_min: 60,
    is_active: true,
  },
  {
    id: "s7",
    name: "متابعة عن بُعد",
    description: "جلسة متابعة قصيرة عبر الإنترنت لمن سبق له الحضور.",
    duration_min: 30,
    is_active: true,
  },
  {
    id: "s8",
    name: "تقييم نفسي شامل",
    description: "تقييم موسّع يشمل أدوات قياس ومقابلة تفصيلية وخطة توصيات.",
    duration_min: 90,
    is_active: true,
  },
];

const DOCTOR_SERVICES = [
  ["d1", "s1"], ["d1", "s2"], ["d1", "s7"],
  ["d2", "s1"], ["d2", "s2"], ["d2", "s8"],
  ["d3", "s2"], ["d3", "s3"], ["d3", "s4"],
  ["d4", "s1"], ["d4", "s2"], ["d4", "s6"],
  ["d5", "s2"], ["d5", "s4"], ["d5", "s5"],
  ["d6", "s1"], ["d6", "s2"], ["d6", "s7"], ["d6", "s8"],
];

// doctor_id -> [start, end] on Sunday..Thursday (0..4)
const WEEKLY_HOURS = [
  ["d1", "09:00", "17:00"],
  ["d2", "10:00", "18:00"],
  ["d3", "09:00", "17:00"],
  ["d4", "10:00", "18:00"],
  ["d5", "09:00", "17:00"],
  ["d6", "10:00", "18:00"],
];

const CLINIC_SETTINGS = {
  id: 1,
  timezone: "Asia/Riyadh",
  secondary_timezone: "Europe/Istanbul",
  locale: "ar",
  cancellation_cutoff_hours: 24,
  lead_time_hours: 2,
};

const DEMO_USERS = [
  {
    email: "patient@demo.com",
    password: "patient123",
    role: "patient",
    display_name: "ليان العتيبي",
    phone: "0550000001",
  },
  {
    email: "doctor@demo.com",
    password: "doctor123",
    role: "doctor",
    display_name: "د. سارة العتيبي",
    phone: null,
    doctor_id: "d1",
  },
  {
    email: "admin@demo.com",
    password: "admin123",
    role: "admin",
    display_name: "أحمد المدير",
    phone: null,
  },
];

/* ------------------------------------------------------------------------- */
/* Helpers                                                                   */
/* ------------------------------------------------------------------------- */
function requireEnv(names) {
  const missing = names.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing required env keys: ${missing.join(", ")}`);
  }
}

async function upsertRows(supabase, table, rows, onConflict) {
  if (rows.length === 0) return;
  const { error } = await supabase.from(table).upsert(rows, { onConflict });
  if (error) throw new Error(`${table}: ${error.message}`);
  console.log(`  ✓ ${table}: ${rows.length} row(s) upserted`);
}

async function insertMissingRows(supabase, table, rows) {
  if (rows.length === 0) return;
  const { error } = await supabase.from(table).insert(rows);
  if (error) throw new Error(`${table}: ${error.message}`);
  console.log(`  ✓ ${table}: ${rows.length} row(s) inserted`);
}

function timeKey(value) {
  return String(value).slice(0, 5);
}

function ruleKey(doctorId, weekday, start, end) {
  return `${doctorId}|${weekday}|${timeKey(start)}|${timeKey(end)}`;
}

async function listAllUsers(supabase) {
  const all = [];
  const perPage = 1000;
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
    if (error) throw new Error(`auth.admin.listUsers: ${error.message}`);
    all.push(...data.users);
    if (data.users.length < perPage) break;
  }
  return all;
}

/* ------------------------------------------------------------------------- */
/* Main                                                                      */
/* ------------------------------------------------------------------------- */
async function main() {
  const envArg = process.argv.find((arg) => arg.startsWith("--env="));
  const envFile = envArg ? envArg.slice("--env=".length) : ".env.local";
  const env = await loadEnv(envFile);
  console.log(`Env: ${env.path} (${env.mode})`);

  requireEnv(["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (
    (anonKey && serviceKey === anonKey) ||
    (publishableKey && serviceKey === publishableKey)
  ) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY must differ from the public Supabase keys " +
        "(NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY or legacy NEXT_PUBLIC_SUPABASE_ANON_KEY); " +
        "refusing to seed with a public key.",
    );
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  console.log("Seeding catalog…");
  await upsertRows(supabase, "departments", DEPARTMENTS, "id");
  await upsertRows(supabase, "services", SERVICES, "id");
  await upsertRows(supabase, "doctors", DOCTORS, "id");
  await upsertRows(
    supabase,
    "doctor_services",
    DOCTOR_SERVICES.map(([doctor_id, service_id]) => ({ doctor_id, service_id })),
    "doctor_id,service_id",
  );
  await upsertRows(supabase, "clinic_settings", [CLINIC_SETTINGS], "id");

  // Availability rules: insert only the missing (doctor, weekday, window)
  // tuples so operator edits are preserved across runs.
  const { data: existingRules, error: rulesError } = await supabase
    .from("availability_rules")
    .select("doctor_id,weekday,start_time,end_time");
  if (rulesError) throw new Error(`availability_rules: ${rulesError.message}`);

  const existingKeys = new Set(
    (existingRules ?? []).map((row) =>
      ruleKey(row.doctor_id, row.weekday, row.start_time, row.end_time),
    ),
  );

  const missingRules = [];
  for (const [doctorId, start, end] of WEEKLY_HOURS) {
    for (let weekday = 0; weekday <= 4; weekday += 1) {
      if (existingKeys.has(ruleKey(doctorId, weekday, start, end))) continue;
      missingRules.push({
        doctor_id: doctorId,
        weekday,
        start_time: start,
        end_time: end,
        slot_minutes: 30,
        buffer_minutes: 10,
      });
    }
  }
  await insertMissingRows(supabase, "availability_rules", missingRules);
  if (missingRules.length === 0) {
    console.log("  ✓ availability_rules: already up to date");
  }

  console.log("Ensuring demo auth users…");
  const users = await listAllUsers(supabase);
  const byEmail = new Map(
    users.map((user) => [String(user.email ?? "").toLowerCase(), user]),
  );

  for (const demo of DEMO_USERS) {
    const email = demo.email.toLowerCase();
    let user = byEmail.get(email);

    if (!user) {
      const { data, error } = await supabase.auth.admin.createUser({
        email,
        password: demo.password,
        email_confirm: true,
        user_metadata: {
          display_name: demo.display_name,
          ...(demo.phone ? { phone: demo.phone } : {}),
        },
      });
      if (error) throw new Error(`createUser(${email}): ${error.message}`);
      user = data.user;
      console.log(`  + created ${email}`);
    } else {
      console.log(`  = existing ${email}`);
    }

    const { error: profileError } = await supabase.from("profiles").upsert(
      {
        id: user.id,
        role: demo.role,
        display_name: demo.display_name,
        email,
        phone: demo.phone,
        is_guest: false,
      },
      { onConflict: "id" },
    );
    if (profileError) throw new Error(`profiles(${email}): ${profileError.message}`);

    if (demo.doctor_id) {
      const { error: linkError } = await supabase
        .from("doctors")
        .update({ profile_id: user.id })
        .eq("id", demo.doctor_id);
      if (linkError) throw new Error(`doctors(${demo.doctor_id}): ${linkError.message}`);
      console.log(`  ↳ linked ${demo.doctor_id} -> ${email}`);
    }
  }

  console.log("Done. Demo logins are documented in lib/data/seed.ts (DEMO_CREDENTIALS).");
}

main().catch((error) => {
  console.error(`Seed failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
