-- =============================================================================
-- 0006 — Catalog seed (idempotent)
--
-- Mirrors lib/data/seed.ts: 5 departments, 6 doctors, 8 services, 19 links,
-- Sun–Thu weekly rules, and the single clinic_settings row. Arabic copy is
-- kept verbatim. Safe to re-run: upserts update copy but never null out
-- doctor profile_id or reactivate a rule an operator disabled.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- clinic_settings
-- ---------------------------------------------------------------------------
insert into public.clinic_settings (
  id, timezone, secondary_timezone, locale,
  cancellation_cutoff_hours, lead_time_hours
)
values (1, 'Asia/Riyadh', 'Europe/Istanbul', 'ar', 24, 2)
on conflict (id) do update
  set timezone = excluded.timezone,
      secondary_timezone = excluded.secondary_timezone,
      locale = excluded.locale,
      cancellation_cutoff_hours = excluded.cancellation_cutoff_hours,
      lead_time_hours = excluded.lead_time_hours;

-- ---------------------------------------------------------------------------
-- departments
-- ---------------------------------------------------------------------------
insert into public.departments (id, name, description, sort_order, is_active)
values
  (
    'dep1',
    'القلق والاضطرابات المرتبطة به',
    'تقييم وعلاج نوبات الهلع، الرهاب الاجتماعي، والقلق العام في بيئة آمنة وداعمة.',
    1,
    true
  ),
  (
    'dep2',
    'الاكتئاب واضطرابات المزاج',
    'رعاية متكاملة لاضطرابات المزاج والاكتئاب، مع خطة علاجية تُبنى بالتعاون مع المريض.',
    2,
    true
  ),
  (
    'dep3',
    'الأسرة والعلاقات',
    'جلسات للأزواج والأسرة لتحسين التواصل وحل الخلافات بأساليب علمية.',
    3,
    true
  ),
  (
    'dep4',
    'الإدمان والتعافي',
    'برامج تقييم ومتابعة للتعافي من الإدمان، بسرّية تامة واحترام كامل.',
    4,
    true
  ),
  (
    'dep5',
    'الأطفال والمراهقون',
    'دعم نفسي للأطفال والمراهقين وأسرهم، يراعي احتياجات النمو والبيئة المدرسية.',
    5,
    true
  )
on conflict (id) do update
  set name = excluded.name,
      description = excluded.description,
      sort_order = excluded.sort_order,
      is_active = true;

-- ---------------------------------------------------------------------------
-- doctors (profile_id intentionally omitted so seeds never unlink accounts)
-- ---------------------------------------------------------------------------
insert into public.doctors (
  id, department_id, name, title, bio, image, languages,
  session_types, gender, years_experience, is_active
)
values
  (
    'd1',
    'dep1',
    'د. سارة العتيبي',
    'استشارية الطب النفسي',
    'استشارية في اضطرابات القلق والهلع، تتبنى نهجًا علاجيًا معرفيًا سلوكيًا يركز على بناء المهارات واستعادة الثقة.',
    '/images/doctor-1.jpg',
    array['العربية', 'الإنجليزية'],
    array['in_person', 'online']::public.session_type[],
    'female',
    12,
    true
  ),
  (
    'd2',
    'dep1',
    'د. آرجون ميهتا',
    'أخصائي العلاج المعرفي السلوكي',
    'أخصائي في العلاج المعرفي السلوكي، تدرّب في الهند والمملكة المتحدة، ويركز على القلق والوسواس القهري.',
    '/images/doctor-2.jpg',
    array['العربية', 'الإنجليزية', 'الهندية'],
    array['in_person', 'online']::public.session_type[],
    'male',
    10,
    true
  ),
  (
    'd3',
    'dep3',
    'د. مريم القحطاني',
    'أخصائية العلاج الأسري والزواجي',
    'أخصائية في علاج الأزواج والأسرة، تساعد على تحسين التواصل وبناء علاقات أكثر صحة واستقرارًا.',
    '/images/doctor-3.jpg',
    array['العربية', 'الإنجليزية'],
    array['in_person', 'online']::public.session_type[],
    'female',
    9,
    true
  ),
  (
    'd4',
    'dep4',
    'د. أمين ديالو',
    'أخصائي التعافي من الإدمان',
    'أخصائي في تقييم وعلاج الإدمان، عمل في برامج تعافٍ في السنغال وفرنسا، ويبني خطة فردية تحترم الخصوصية.',
    '/images/doctor-4.jpg',
    array['العربية', 'الإنجليزية', 'الفرنسية'],
    array['in_person', 'online']::public.session_type[],
    'male',
    11,
    true
  ),
  (
    'd5',
    'dep2',
    'د. لوكاس مولر',
    'استشاري الطب النفسي',
    'استشاري في الاكتئاب واضطرابات المزاج، تدرّب في ألمانيا، ويعمل على خطط علاجية متكاملة ومتابعة منظمة.',
    '/images/doctor-5.jpg',
    array['العربية', 'الإنجليزية', 'الألمانية'],
    array['in_person', 'online']::public.session_type[],
    'male',
    14,
    true
  ),
  (
    'd6',
    'dep5',
    'د. نورة الحربي',
    'أخصائية نفسية للأطفال والمراهقين',
    'متخصصة في الصحة النفسية للأطفال والمراهقين، وتعمل مع الأسرة والمدرسة لبناء بيئة داعمة.',
    '/images/doctor-6.jpg',
    array['العربية', 'الإنجليزية'],
    array['in_person', 'online']::public.session_type[],
    'female',
    8,
    true
  )
on conflict (id) do update
  set department_id = excluded.department_id,
      name = excluded.name,
      title = excluded.title,
      bio = excluded.bio,
      image = excluded.image,
      languages = excluded.languages,
      session_types = excluded.session_types,
      gender = excluded.gender,
      years_experience = excluded.years_experience,
      is_active = true;

-- ---------------------------------------------------------------------------
-- services
-- ---------------------------------------------------------------------------
insert into public.services (id, name, description, duration_min, is_active)
values
  ('s1', 'الاستشارة الأولى',
    'تقييم أولي شامل مع الطبيب ووضع خطة مبدئية للخطوات القادمة.', 50, true),
  ('s2', 'جلسة علاج فردي',
    'جلسة فردية للمتابعة العلاجية وبناء المهارات الشخصية.', 50, true),
  ('s3', 'جلسة للأزواج',
    'جلسة مشتركة لتحسين التواصل وحل الخلافات بين الشريكين.', 60, true),
  ('s4', 'جلسة أسرية',
    'جلسة تجمع أفراد الأسرة لمعالجة ديناميكيات العلاقة ودعم التوازن الأسري.', 60, true),
  ('s5', 'جلسة للطفل والمراهق',
    'تقييم ودعم نفسي يناسب عمر الطفل أو المراهق واحتياجاته.', 45, true),
  ('s6', 'تقييم واستشارة الإدمان',
    'تقييم متخصص وخطة تعافٍ أولية بسرّية تامة.', 60, true),
  ('s7', 'متابعة عن بُعد',
    'جلسة متابعة قصيرة عبر الإنترنت لمن سبق له الحضور.', 30, true),
  ('s8', 'تقييم نفسي شامل',
    'تقييم موسّع يشمل أدوات قياس ومقابلة تفصيلية وخطة توصيات.', 90, true)
on conflict (id) do update
  set name = excluded.name,
      description = excluded.description,
      duration_min = excluded.duration_min,
      is_active = true;

-- ---------------------------------------------------------------------------
-- doctor_services
-- ---------------------------------------------------------------------------
insert into public.doctor_services (doctor_id, service_id)
values
  ('d1', 's1'), ('d1', 's2'), ('d1', 's7'),
  ('d2', 's1'), ('d2', 's2'), ('d2', 's8'),
  ('d3', 's2'), ('d3', 's3'), ('d3', 's4'),
  ('d4', 's1'), ('d4', 's2'), ('d4', 's6'),
  ('d5', 's2'), ('d5', 's4'), ('d5', 's5'),
  ('d6', 's1'), ('d6', 's2'), ('d6', 's7'), ('d6', 's8')
on conflict (doctor_id, service_id) do nothing;

-- ---------------------------------------------------------------------------
-- availability_rules — Sunday..Thursday (weekday 0..4), 30-minute grid,
-- 10-minute buffer, matching lib/data/seed.ts buildWeeklyRules().
-- ---------------------------------------------------------------------------
insert into public.availability_rules (
  doctor_id, weekday, start_time, end_time, slot_minutes, buffer_minutes
)
select
  d.doctor_id,
  w.weekday::smallint,
  d.start_time,
  d.end_time,
  30,
  10
from (
  values
    ('d1', time '09:00', time '17:00'),
    ('d2', time '10:00', time '18:00'),
    ('d3', time '09:00', time '17:00'),
    ('d4', time '10:00', time '18:00'),
    ('d5', time '09:00', time '17:00'),
    ('d6', time '10:00', time '18:00')
) as d(doctor_id, start_time, end_time)
cross join generate_series(0, 4) as w(weekday)
on conflict on constraint availability_rules_unique do nothing;
