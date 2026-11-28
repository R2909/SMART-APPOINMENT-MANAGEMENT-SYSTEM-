# سكينة — Smart Appointments

نظام مواعيد لمستشفى/مركز **صحة نفسية**، مبني بـ **Next.js 15 App Router + React 19 + TypeScript**، بواجهة عربية RTL، وطبقة بيانات قابلة للتبديل بين **Static** (تجريبي) و**Supabase** (إنتاجي مع RLS).

> هذا مشروع جامعي/تجريبي. في الوضع Static تكون البيانات في الذاكرة وتُعاد عند إعادة التشغيل. في وضع Supabase تكون البيانات دائمة ومحمية بـ Row Level Security.

---

## التشغيل السريع (Static)

```bash
npm ci
cp .env.example .env.local
# ضع AUTH_SECRET طويلًا وعشوائيًا في .env.local
npm run dev
```

افتح `http://localhost:3000`.

### حسابات تجريبية

| الدور | البريد | كلمة المرور |
|------|--------|-------------|
| مريض | `patient@demo.com` | `patient123` |
| طبيب | `doctor@demo.com` | `doctor123` |
| إدارة | `admin@demo.com` | `admin123` |

- الوضع Static يدعم إنشاء حساب، الدخول، والمتابعة **كضيف**.
- مبدّل الأدوار يظهر في وضع التطوير فقط.
- في وضع Supabase تُدار المصادقة عبر **Supabase Auth**، ويُلغى الضيف ومبدّل الأدوار.

---

## أوضاع التشغيل

| الوضع | البيانات | المصادقة | الاستخدام |
|------|---------|----------|-----------|
| `DATA_SOURCE=static` | In-memory seed | JWT تجريبي + ضيف | العرض السريع والاختبارات |
| `DATA_SOURCE=supabase` | PostgreSQL + RLS | Supabase Auth | الإنتاج |

التبديل يتم من `lib/container.ts` فقط؛ الخدمات والأنماط لا تتغير.

---

## المسارات

| المسار | الوصف |
|--------|-------|
| `/` | الصفحة الرئيسية |
| `/doctors` | كتالوج الأطباء مع فلاتر |
| `/doctors/[id]` | ملف الطبيب وأقرب الأوقات |
| `/book` | معالج الحجز (4 خطوات) |
| `/appointments` | مواعيدي (قادمة/سابقة) |
| `/appointments/[id]` | تفاصيل الموعد + إلغاء/إعادة جدولة |
| `/login` / `/register` | الدخول/التسجيل/الضيف (Static) |
| `/doctor` | لوحة الطبيب (اليوم) |
| `/doctor/appointments` | كل مواعيد الطبيب |
| `/doctor/schedule` | قواعد التوفر والاستثناءات |
| `/admin` | لوحة الإدارة (مؤشرات + طلبات معلّقة) |
| `/admin/appointments` | كل المواعيد + موافقة/رفض/إلغاء |
| `/admin/doctors` | تفعيل/تعطيل الأطباء |
| `/admin/services` | تفعيل/تعطيل الخدمات |
| `/admin/outbox` | صندوق الإشعارات الصادر (محاكاة) |
| `/admin/users` | المستخدمون |
| `/assistant` | المساعد الذكي (إرشادي فقط) |

---

## المعمارية

```
View          app/**/page.tsx + components/**
Controller    app/_actions/*.ts        (Zod + session + ActionResult)
Service       lib/services/**          (business rules)
Domain        lib/domain/**
Ports         lib/repositories/ports.ts
Adapters      lib/repositories/static/**  |  lib/repositories/supabase/**
Composition   lib/container.ts
```

- كل الكتابات تمر عبر: **Action → Service → Repository**.
- لا كتابة مباشرة إلى المتجر أو Supabase من المكوّنات.
- `lib/domain/**` لا يعرف React أو Next أو Supabase.
- `components/**` لا تستورد الخدمات أو الـ repositories.

### الأنماط الأربعة وأماكنها

| النمط | المكان |
|------|--------|
| **Factory Method** | `lib/notifications/factory.ts`, `lib/notifications/factories/*`, `lib/notifications/registry.ts` |
| **Strategy** | `lib/notifications/channel.ts`, `lib/notifications/channels/*`, `lib/notifications/dispatcher.ts` |
| **Observer** | `lib/events/bus.ts`, `lib/events/observer.ts`, `lib/events/observers/*` |
| **Adapter** | `lib/ai/provider.ts`, `lib/ai/adapters/*`, `lib/ai/service.ts` |

التفاصيل الكاملة في [`DESIGN-PATTERNS.md`](./DESIGN-PATTERNS.md).

---

## الميزات

- واجهة RTL/LTR، تصميم «Clinical Calm»، خطوط IBM Plex Sans/Arabic **self-hosted** في `app/fonts/`، تباين AA.
- حجز بموافقة إدارة: `pending` → `confirmed`، وإلغاء حتى **24 ساعة**.
- منع تعارض المواعيد بفترات نصف مفتوحة + قفل على مستوى الكتابة + idempotency.
- في Supabase: `exclusion constraint` + RPCs + RLS.
- جلسات حضورية/عن بعد، وتفضيل جنس المعالج اختياري.
- توقيت مكة أساسي (`Asia/Riyadh`) مع توقيت تركيا كتوقيت ثانوي.
- مساعد AI مع Guardrails (طوارئ/رفض تشخيص/تنقية PII)، ومزوّدو OpenAI + Gemini مع Mock.
- إشعارات محاكاة + صندوق صادر (Factory Method + Strategy).
- صور محلية في `public/images/`.
- اختبارات Unit/Contract/Integration + pgTAP لـ Supabase.

---

## الأوامر

```bash
npm run dev              # تطوير
npm run build            # بناء إنتاجي
npm run start            # تشغيل البناء
npm run typecheck        # TypeScript
npm run test:run         # Vitest
npm run test:coverage    # تغطية
npm run verify           # typecheck + tests + build
npm run test:db          # pgTAP (يتطلب Supabase محلي)
npm run env:check        # تحقق من متغيرات البيئة
npm run db:start         # تشغيل Supabase محلي
npm run db:stop          # إيقاف Supabase محلي
npm run db:push          # تطبيق migrations
npm run db:reset         # إعادة بناء قاعدة محلية
npm run db:seed          # seed بيانات Supabase
```

---

## متغيرات البيئة

| المتغير | الوصف |
|---------|-------|
| `DATA_SOURCE` | `static` أو `supabase` |
| `AUTH_SECRET` | سر توقيع الجلسة في الوضع Static (مطلوب في الإنتاج) |
| `NEXT_PUBLIC_SUPABASE_URL` | رابط مشروع Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | المفتاح العام (آمن مع RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | سيرفر فقط: seeds/إدارة، لا يُعرّض للمتصفح |
| `SUPABASE_PROJECT_ID` | مرجع المشروع للـ CLI |
| `DATABASE_URL` / `DIRECT_URL` | اتصال Postgres للـ migrations |
| `CLINIC_TIMEZONE` | `Asia/Riyadh` افتراضيًا |
| `SECONDARY_TIMEZONE` | `Europe/Istanbul` افتراضيًا |
| `CANCELLATION_CUTOFF_HOURS` | `24` افتراضيًا |
| `LEAD_TIME_HOURS` | `2` افتراضيًا |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | اختياري؛ بدونها يعمل Mock |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | اختياري؛ بدونها يعمل Mock |

---

## التوثيق

- [`INSTALLATION.md`](./INSTALLATION.md) — التثبيت والتشغيل خطوة بخطوة (Static + Supabase).
- [`TESTING.md`](./TESTING.md) — الاختبارات والنتائج ومصفوفة المتطلبات.
- [`DESIGN-PATTERNS.md`](./DESIGN-PATTERNS.md) — التصميم والأنماط الأربعة وأماكنها.

---

## المستودع العام

هذا المستودع عام ويحتوي **الكود والتوثيق العام فقط**. الملفات التالية محلية ولا تُرفع:

- `.env`, `.env.*`
- `.agents/`, `.opencode/`, `.codegraph/`, `.github/`, `openspec/`, `opencode.json`
- `info/`, `docs/`, `PIPELINE.md`
- `.supabase/`, `supabase/.temp/`

لا ترفع مفاتيح حقيقية أو بيانات شخصية أو ملفات المتطلبات الداخلية.

---

## قيود معروفة

- الوضع Static يفقد البيانات عند إعادة التشغيل.
- البريد/SMS محاكاة ولا تُرسل فعليًا.
- AI بدون مفاتيح يستخدم ردود Mock حتمية.
- اختبارات pgTAP تتطلب Supabase محليًا.
- `.github/` مستثنى من المستودع العام، لذا استخدم `npm run verify` محليًا أو Vercel Git integration.
