# Assignment 1 — Extending Sakina with Facade and Template Method

## Selected patterns and the features added

This project already uses Factory Method (notification drafts), Strategy (delivery channels), Observer (appointment event bus), and Adapter (Gemini AI provider). For this assignment we added **two new GoF patterns**, each backed by a real feature and automated tests.

### 1. Facade — `BookingFlowFacade`

**Feature added:** a single, simplified read interface for the booking subsystem.

- `lib/facades/booking-flow.facade.ts` exposes `getBookingWizardData(locale, calendarDays?)` and `getDoctorBookingContext(doctorId, locale)`.
- `getBookingWizardData` hides the orchestration of `listServices`, `listDoctors`, `listDoctorServiceLinks`, Arabic/English/Turkish localization (`lib/i18n/data.ts`), and the clinic-localized calendar strip (`lib/time.ts`). It returns `{ services, doctors, links, days }`.
- `getDoctorBookingContext` combines the public doctor profile, localized offered services, the primary bookable service, and public availability for the next 10 clinic days; it returns `undefined` for unknown/inactive doctors so pages call `notFound()`.
- Real callers: `app/book/page.tsx` and `app/doctors/[id]/page.tsx` now depend on the facade instead of importing many catalog, availability, query, time, and localization modules directly.
- Tests: `tests/unit/patterns/facade.test.ts`.

**Why Facade:** the booking page was a textbook complex subsystem: several services plus timezone/localization rules had to be combined on every render. The facade reduces coupling, removes duplicated orchestration, and gives the view one stable contract. It belongs to the service boundary, keeping the View → Controller → Service → Repository direction intact.

**Distinguishing it from similar patterns:** an *Adapter* converts one incompatible interface into another (as `GeminiAdapter` does for the HTTP API); the Facade does not change any subsystem interface — it provides a simpler entry point to several cooperating modules. A *Mediator* adds two-way coordination between peer colleagues; the Facade is one-way simplification for callers and does not make the subsystem aware of it. A *Strategy* selects interchangeable algorithms; the Facade merely orchestrates existing services without swapping algorithms.

### 2. Template Method — Admin CSV Reports

**Feature added:** admin-only CSV export with a shared hardened pipeline.

- `lib/reports/report-template.ts` defines `abstract class ReportTemplate<TRow>` with a fixed `generate(filters)` template method. The invariant algorithm is: validate/normalize inclusive clinic date filters (default: last 30 days) → `fetchRows(filters)` → `columns()` → `mapRow(row)` → shared CSV formatting (UTF-8 BOM, CRLF, RFC-4180 quoting/escaping, formula-injection guard for string cells starting with `= + - @`) → safe filename and row count.
- Subclasses only implement hooks: `AppointmentsReport` (`lib/reports/appointments-report.ts`) and `OutboxReport` (`lib/reports/outbox-report.ts`), resolved by `lib/reports/registry.ts`.
- `lib/services/reports.ts` enforces authentication and the admin role before generating anything; `app/api/admin/reports/[report]/route.ts` serves `GET /api/admin/reports/appointments|outbox?from=YYYY-MM-DD&to=YYYY-MM-DD` as a `text/csv` attachment (`no-store`, `nosniff`), mapping errors to 400/401/403/404/500 without leaking details.
- `app/admin/reports/page.tsx` and the admin navigation provide date-range forms for both reports.
- Tests: `tests/unit/patterns/template-method.test.ts`, `tests/unit/reports.test.ts`, `tests/unit/reports-route.test.ts`.

**Why Template Method:** both reports share the same steps and the same security-sensitive formatting rules, while their data source, columns, and row mapping differ. A single base class guarantees that every report gets the same validation, CSV escaping, BOM, and injection protection; adding a third report only requires a subclass and a registry entry.

**Distinguishing it from similar patterns:** a *Strategy* replaces the whole algorithm through composition; Template Method fixes the algorithm skeleton in a base class and lets subclasses override only specific steps (inheritance). A *Factory Method* is creational (deciding which object to instantiate); this class is behavioral (defining the order of an algorithm). A *Chain of Responsibility* lets handlers pass a request along until one handles it; here one object always executes the complete fixed sequence.

## Evidence summary

- Real callers for both patterns: `app/book/page.tsx`, `app/doctors/[id]/page.tsx`, `app/admin/reports/page.tsx`, `app/api/admin/reports/[report]/route.ts`.
- New tests cover facade aggregation/localization, fixed template call order, CSV escaping/injection prevention, admin authorization, and route responses.
- No existing Factory Method, Strategy, Observer, or Adapter behavior was changed.
