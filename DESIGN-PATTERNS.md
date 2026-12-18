# Software Design and Design Pattern Report — Smart Appointment Management System

**Document type:** Formal software design report  
**Project:** Sakina — Smart Appointment Management System  
**Stack:** Next.js 15 App Router, React 19, TypeScript, Supabase, Vercel  
**Architectural Style:** Layered Architecture with MVC mapping and Repository abstraction  
**Design Patterns:** Factory Method, Strategy, Observer, Adapter, Facade, Template Method, Singleton, Command (GoF)

---

## 1. Executive Summary

The system is organized as a layered application with a strict dependency rule:

```
View → Controller → Service/Domain → Repository Port → Adapter
```

The design separates presentation, request handling, business policy, and data access. A composition root selects either an in-memory static adapter or a Supabase adapter without changing the service layer or the design patterns.

Eight GoF patterns are implemented as real seams with production callers and automated tests:

| Pattern | Category | Primary Responsibility |
|---------|----------|------------------------|
| Factory Method | Creational | Create notification drafts per appointment event |
| Strategy | Behavioral | Deliver notifications through interchangeable channels |
| Observer | Behavioral | Publish appointment events to audit and notification observers |
| Adapter | Structural | Normalize external AI provider interfaces |
| Facade | Structural | Single service-layer entry point for the booking flow read model |
| Template Method | Behavioral | Fixed admin CSV report algorithm with subclass hooks |
| Singleton | Creational | One process-wide composition root for repositories and event bus |
| Command | Behavioral | Encapsulate admin appointment actions as invocable objects with per-item outcomes |

The design intentionally avoids pattern theater: every abstraction has a real caller, at least two implementations or a test double, and a test that would fail if the seam were removed.

---

## 2. Architectural Pattern: Layered Architecture and MVC

The course brief requires a layered architecture with MVC principles. In Next.js, the mapping is:

| MVC Layer | Project Layer | Location |
|-----------|---------------|----------|
| View | React Server Components, pages, UI components | `app/**/page.tsx`, `components/**` |
| Controller | Server Actions and Route Handlers | `app/_actions/*.ts` |
| Model / Service | Business rules, policies, state transitions | `lib/services/**`, `lib/domain/**` |
| Data Access | Repository ports and adapters | `lib/repositories/**` |

### 2.1 Dependency Rule

```
View  →  Controller  →  Service / Domain  →  Repository Port  →  Adapter
```

- Outer layers depend on inner layers, never the reverse.
- `lib/domain/**` contains no React, Next.js, Supabase, or browser imports.
- `lib/services/**` depends on repository ports, not on a concrete adapter.
- `components/**` never imports services, repositories, the container, or the Supabase admin client.
- Only the repository layer accesses the in-memory store or Supabase.
- All mutations follow **Action → Service → Repository**.
- Server Components read the booking flow through the service-layer facade `lib/facades/booking-flow.facade.ts`, which depends inward on services, i18n data helpers, and clinic-time utilities; pages never import repositories or the container.

### 2.2 Composition Root

`lib/container.ts` is the only component that selects an adapter, delegating to the process-wide `AppRuntime` singleton in `lib/runtime/app-runtime.ts`:

```ts
const source = env.DATA_SOURCE; // "static" | "supabase"
const repositories = source === "supabase"
  ? createSupabaseRepositories()
  : createStaticRepositories();
```

The booking service is unaware of the active adapter. Switching from the static demo to Supabase is a configuration change, not a rewrite.

### 2.3 Boundary Validation

Server Actions validate input with Zod schemas from `lib/validation/schemas.ts` before invoking a service. Services still enforce domain rules, so a missing controller check cannot bypass booking policy.

---

## 3. Repository Pattern

### 3.1 Problem

The presentation layer and services must not depend on how data is stored. The double-booking race must be resolved by the data layer, not by a `SELECT` followed by an `INSERT` in a service.

### 3.2 Ports

Repository ports are defined in `lib/repositories/ports.ts`:

| Port | Responsibility |
|------|----------------|
| `CatalogRepository` | Departments, doctors, services, doctor-service links |
| `AvailabilityRepository` | Weekly rules, date exceptions, time-only busy ranges |
| `AppointmentRepository` | Read models, `createIfSlotFree`, and `save` |
| `UserRepository` | Static sample users and profiles |
| `NotificationRepository` | Notification outbox |
| `AuditRepository` | Append-only appointment events |
| `IdempotencyRepository` | Request replay protection |

### 3.3 Atomic Booking

The single booking write is:

```ts
AppointmentRepository.createIfSlotFree(command)
```

- Static adapter: per-doctor lock and a synchronous check-and-insert critical section.
- Supabase adapter: `book_appointment` RPC with a PostgreSQL exclusion constraint.
- The service performs policy checks; the adapter owns the final race decision.

This prevents the classic check-then-insert double-booking defect.

---

## 4. GoF Design Patterns

### 4.1 Pattern Map

| Pattern | Target Interface | Implementations | Runtime Owner | Test |
|---------|------------------|-----------------|---------------|------|
| Factory Method | `NotificationFactory` | One factory per appointment event | `NotificationObserver` | `tests/unit/patterns/factory-method.test.ts` |
| Strategy | `NotificationChannel` | Email, SMS, In-App, fake channel | `NotificationDispatcher` | `tests/unit/patterns/strategy.test.ts` |
| Observer | `AppointmentObserver` | Audit, Notification | `AppointmentEventBus` | `tests/unit/patterns/observer.test.ts` |
| Adapter | `AIProvider` | Gemini (`GeminiAdapter`) + test doubles | `AIService` | `tests/unit/patterns/adapter.test.ts` |
| Facade | `bookingFlowFacade` (module object) | Booking wizard data, doctor booking context | `app/book/page.tsx`, `app/doctors/[id]/page.tsx` | `tests/unit/patterns/facade.test.ts` |
| Template Method | `ReportTemplate<TRow>` | `AppointmentsReport`, `OutboxReport` | `getReportTemplate` → `generateAdminReport` | `tests/unit/patterns/template-method.test.ts`, `tests/unit/reports.test.ts` |
| Singleton | `AppRuntime` | One process-wide instance on `globalThis` | `lib/container.ts` composition root | `tests/unit/patterns/singleton.test.ts` |
| Command | `Command<TResult>` | `ApproveAppointmentCommand`, `RejectAppointmentCommand`, `CancelAppointmentCommand` | `CommandInvoker` in `bulkReviewPendingAppointmentsAction` | `tests/unit/patterns/command.test.ts`, `tests/integration/admin-bulk-review.test.ts` |

---

### 4.2 Factory Method — Notification Creation

**Intent:** Define an interface for creating notification objects, but let subclasses decide which object to create.

**Problem:** Each appointment event requires a different notification draft (template, channels, priority). A growing `switch` statement makes every new event a modification of central code.

**Participants:**

- `NotificationFactory` — abstract creator with `create(event): NotificationDraft[]`.
- Concrete factories:
  - `AppointmentCreatedNotificationFactory`
  - `AppointmentApprovedNotificationFactory`
  - `AppointmentCancelledNotificationFactory`
  - `AppointmentRescheduledNotificationFactory`
  - `AppointmentRejectedNotificationFactory`
  - `AppointmentCompletedNotificationFactory`
  - `AppointmentNoShowNotificationFactory`
- `NotificationFactoryRegistry` — maps event type to factory.
- `NotificationObserver` — subscribes to the event bus and invokes the factory.

**Location:**

```
lib/notifications/factory.ts
lib/notifications/factories/created.factory.ts
lib/notifications/factories/approved.factory.ts
lib/notifications/factories/cancelled.factory.ts
lib/notifications/factories/rescheduled.factory.ts
lib/notifications/factories/rejected.factory.ts
lib/notifications/factories/completed.factory.ts
lib/notifications/factories/no-show.factory.ts
lib/notifications/registry.ts
```

**Runtime flow:**

```
AppointmentEvent
  → NotificationObserver
    → NotificationFactoryRegistry.for(event.type)
      → ConcreteFactory.create(event)
        → NotificationDraft[]
```

**Why this is a Factory Method:** The client depends on the abstract creator and the registry. Each event family has its own creator class. Adding a new event requires a new factory and a registry entry, not a central `switch` edit.

**Test evidence:** Every registered event type produces at least one draft with the expected channel and template. An unknown event returns an empty list. No notification contains clinical detail.

---

### 4.3 Strategy — Delivery Channels

**Intent:** Define a family of interchangeable algorithms, encapsulate each one, and make them interchangeable at runtime.

**Problem:** Delivery mechanisms (email, SMS, in-app) must be interchangeable, and tests must run without network access.

**Participants:**

- `NotificationChannel` — strategy interface.
- `EmailChannel`, `SmsChannel`, `InAppChannel` — concrete strategies.
- `NotificationDispatcher` — context; receives channels through constructor injection.
- Test doubles implement the same interface.

**Location:**

```
lib/notifications/channel.ts
lib/notifications/channels/email.channel.ts
lib/notifications/channels/sms.channel.ts
lib/notifications/channels/in-app.channel.ts
lib/notifications/dispatcher.ts
```

**Why this is Strategy, not Factory:** The factory decides **what** to create; the strategy decides **how** to deliver. The dispatcher can replace a mock channel with a real provider without touching the factory or the observer.

**Test evidence:** A fake channel records the message. A failing channel is recorded as `failed` while the appointment remains committed. Missing channels are recorded as failures. Channels are injected, not imported as a hard-coded singleton map.

---

### 4.4 Observer — Appointment Events

**Intent:** Define a one-to-many dependency so that when one object changes state, all dependents are notified automatically.

**Problem:** Creating, rescheduling, or cancelling an appointment must notify several side-effect handlers (audit, notifications, future analytics) without coupling the booking service to each one.

**Participants:**

- `AppointmentEvent` — typed union of appointment events.
- `AppointmentObserver` — `handle(event): Promise<void>`.
- `AppointmentEventBus` — subject with `subscribe` and `publish`; uses `Promise.allSettled` so one observer cannot roll back the appointment.
- `AuditObserver` — appends the audit record.
- `NotificationObserver` — delegates to the notification factory and dispatcher.

**Location:**

```
lib/events/appointment-event.ts
lib/events/observer.ts
lib/events/bus.ts
lib/events/observers/audit.observer.ts
lib/events/observers/notification.observer.ts
```

**Runtime flow:**

```
BookingService.create()
  → repository.createIfSlotFree()   // transaction commits first
  → eventBus.publish(AppointmentCreated)
       ├── AuditObserver.handle()
       └── NotificationObserver.handle()
```

**Supabase nuance:** The booking RPCs append to `appointment_events` inside the same transaction. The Supabase composition therefore registers only the `NotificationObserver`; static mode registers both observers. This prevents duplicate audit rows without weakening the seam.

**Why this is Observer, not a direct call:** The subject does not know the concrete observers. Adding a new side effect is a new subscriber, not an edit to `BookingService`.

**Test evidence:** One publish invokes every subscriber exactly once. A throwing observer does not reject `publish` and does not undo the appointment. Unsubscribing removes the observer.

---

### 4.5 Adapter — AI Provider (Gemini)

**Intent:** Convert the interface of a class into another interface that clients expect.

**Problem:** Gemini exposes its own HTTP request and response shape (`generateContent`). The domain must depend on one stable interface and remain isolated from vendor-specific payloads and API details.

**Participants:**

- `AIProvider` — target interface (`chat(input): Promise<AIReply>`).
- `GeminiAdapter` — the only concrete provider adapter; adapts the Gemini `generateContent` API. A future provider can be added behind the same interface.
- `providers.ts` — provider factory; returns `GeminiAdapter` when `GEMINI_API_KEY` is configured, or `null` so the service can answer with a deterministic unavailable fallback.
- `AIService` — orchestrates redaction, conversation limits, guardrails, context building, provider selection, and output verification.
- `guardrails.ts` — emergency short-circuiting, diagnosis refusal, and PII redaction.
- `prompt.ts` — single source of truth for system rules and provider prompt construction.
- `policy.ts` — pure conversation-limit policy (message length, question count, handoff thresholds, history cap).
- `context.ts` — builds localized centre context from the catalog repository so the model cannot invent doctors, services, or policies.
- `verify.ts` — deterministic post-provider output verification that rejects unsafe booking/cancellation claims and oversized replies.

**Location:**

```
lib/ai/provider.ts
lib/ai/providers.ts
lib/ai/adapters/gemini.adapter.ts
lib/ai/guardrails.ts
lib/ai/prompt.ts
lib/ai/policy.ts
lib/ai/context.ts
lib/ai/verify.ts
lib/ai/service.ts
```

**Why this is Adapter, not Strategy:** Strategy selects between interchangeable algorithms behind one interface. Adapter translates an incompatible external interface into the interface the domain expects. Gemini's HTTP shape is external to the domain, so Adapter is the correct structural pattern; test doubles can substitute for the provider in tests.

**Test evidence:** A fake `fetch` verifies request mapping and response parsing for Gemini. Emergency and diagnosis guardrails short-circuit before any provider call. Conversation limits, prompt construction, and output verification are tested without network access. Email addresses and phone numbers are redacted.

---

### 4.6 Facade — Booking Flow Read Model

**Intent:** Provide a unified, higher-level interface to a set of interfaces in the service layer.

**Problem:** `/book` and `/doctors/[id]` need localized catalog data, doctor-service links, booking availability, and a clinic-timezone calendar strip. Calling the underlying services and i18n/time helpers directly from each page would spread orchestration across the presentation layer and couple pages to the service composition.

**Participants:**

- `bookingFlowFacade` — facade object exposing `getBookingWizardData` and `getDoctorBookingContext` (also available as thin named exports).
- `BookingWizardData`, `BookingCalendarDay`, `DoctorBookingService`, `DoctorBookingContext` — stable page-facing result types.
- Underlying services: `listServices`, `listDoctors`, `listDoctorServiceLinks`, `getDoctor` (`lib/services/catalog.ts`), `getDoctorPublicDetails` (`lib/services/queries.ts`), `getAvailability` (`lib/services/availability.ts`).
- Helpers orchestrated behind the facade: localization (`lib/i18n/data.ts`) and clinic-time utilities (`lib/time.ts`).

**Location:**

```
lib/facades/booking-flow.facade.ts
app/book/page.tsx
app/doctors/[id]/page.tsx
```

**Runtime flow:**

```
app/book/page.tsx           → getBookingWizardData(locale)
app/doctors/[id]/page.tsx   → getDoctorBookingContext(id, locale)
     └── bookingFlowFacade
           ├── catalog services (parallel reads + localization)
           ├── queries.getDoctorPublicDetails
           ├── availability.getAvailability (primary offered service)
           └── lib/time (clinic-localized calendar strip)
```

**Why this is Facade, not Adapter/Mediator/Strategy:** The underlying services already expose the project's interfaces, so nothing is being translated (Adapter); no peer objects communicate through it (Mediator); and no interchangeable algorithm is selected (Strategy). The facade only simplifies and consolidates the service-layer reads a page needs. It is the service-layer entry point for these pages — pages still do not import repositories, the container, or the Supabase admin client — and it returns `undefined` for missing or deactivated doctors so callers map directly to `notFound()`.

**Test evidence:** `facade.test.ts` verifies wizard aggregation and localization (Arabic/Turkish, custom day count), doctor booking context with availability, `undefined` for missing or deactivated doctors, and empty availability when a doctor has no offered services.

---

### 4.7 Template Method — Admin CSV Reports

**Intent:** Define the skeleton of an algorithm in a base class, letting subclasses supply specific steps without changing the algorithm's structure.

**Problem:** Two admin reports (appointments and notification outbox) share one CSV pipeline: validate/normalize clinic-date filters, fetch rows, resolve columns, map rows, derive a safe filename, guard against spreadsheet formula injection, escape RFC 4180 fields, and emit UTF-8 with BOM and CRLF. They differ only in data source, columns, row mapping, and filename prefix. Duplicating the pipeline would risk inconsistent validation or escaping.

**Participants:**

- `ReportTemplate<TRow>` — abstract base; `generate()` is the template method; hooks `fetchRows`, `columns`, `mapRow`, and optional `filename`.
- `AppointmentsReport`, `OutboxReport` — concrete templates filtering by inclusive clinic-local date.
- Shared helpers in `report-template.ts`: `normalizeReportFilters`, `sanitizeCsvCell`, `escapeCsvCell`, `formatReportCsv`, `sanitizeReportFilename`, `InvalidReportFiltersError`.
- `getReportTemplate(kind)` in `lib/reports/registry.ts` — report-kind dispatch.
- `generateAdminReport` in `lib/services/reports.ts` — authorization before template dispatch; maps invalid filters to `INVALID_INPUT` and hides internals.
- `app/api/admin/reports/[report]/route.ts` — admin-only CSV response with `nosniff`, `no-store`, and safe `Content-Disposition`; `app/admin/reports/page.tsx` and `components/admin/admin-nav.tsx` provide the UI.

**Location:**

```
lib/reports/report-template.ts
lib/reports/appointments-report.ts
lib/reports/outbox-report.ts
lib/reports/registry.ts
lib/services/reports.ts
app/api/admin/reports/[report]/route.ts
app/admin/reports/page.tsx
```

**Runtime flow:**

```
GET /api/admin/reports/:report?from&to
  → route → generateAdminReport (session, admin, kind)
    → getReportTemplate(kind).generate(filters)
      → normalizeReportFilters
      → fetchRows → columns → mapRow → filename → formatReportCsv
```

**Why this is Template Method, not Strategy/Factory/Chain:** The base class owns the fixed algorithm; subclasses supply only hooks and cannot skip or reorder validation, BOM, quoting, or the formula-injection guard. Unlike Strategy, callers do not swap whole algorithms; unlike Factory, the registry only selects a template subclass; there is no handler chain. Formula-like strings (`=`, `+`, `-`, `@`, ignoring leading whitespace) are prefixed with an apostrophe, while genuine numeric values are emitted unchanged.

**Test evidence:** `template-method.test.ts` verifies hook order, validation before hooks, BOM/header/CRLF output, filename sanitization, CSV quoting, the formula guard (including numeric-string vs number), and date-filter normalization. `reports.test.ts` and `reports-route.test.ts` cover both reports, authorization, error mapping, and safe response headers.

---

### 4.8 Singleton — Process-Wide Composition Root

**Intent:** Ensure a class has exactly one instance and provide a global point of access to it.

**Problem:** Next.js can evaluate server modules more than once (HMR, separate route bundles). A module-local repository set or event bus could create duplicate adapters and split event subscribers. The composition root must be process-wide and survive module reloads while remaining resettable for tests.

**Participants:**

- `AppRuntime` — private constructor, `getInstance()`, memoized `getRepositories()` and `getAppointmentEventBus()`, and `reset()`.
- `globalThis[Symbol.for("sakina.app.runtime.v1")]` — the process-wide storage anchor.
- `lib/container.ts` — delegates `getRepositories`, `getAppointmentEventBus`, and `resetContainer` to `getAppRuntime()`.
- `env.DATA_SOURCE` selects static or Supabase repositories once; static mode registers audit and notification observers, Supabase mode registers notification only.

**Location:**

```
lib/runtime/app-runtime.ts
lib/container.ts
```

**Runtime flow:**

```
lib/container.ts getRepositories()
  → getAppRuntime() → AppRuntime.getInstance()
    → globalThis[Symbol.for("sakina.app.runtime.v1")] (create once)
      → memoized repositories (static | supabase)
      └── memoized AppointmentEventBus (Observers)
```

**Why this is Singleton, not a module `let` or a DI framework:** A module-local variable is re-created when Next.js re-evaluates a module; anchoring on `globalThis` under a Symbol avoids that. The singleton only owns composition — services still receive repository ports and remain independently testable, and `reset()` isolates tests. A DI framework is unnecessary at this size, and the runtime is never imported by Client Components.

**Test evidence:** `singleton.test.ts` verifies the same process-wide instance, memoized repositories and event bus through the container facade, reset clearing state, and survival across a module reload via `globalThis`.

---

### 4.9 Command — Admin Appointment Actions

**Intent:** Encapsulate a request as an object, allowing callers to parameterize, order, and invoke actions without knowing how each is performed.

**Problem:** Admins can approve, reject, or cancel appointments individually or in bulk. A batch review must report a per-appointment outcome and must not abort the rest of the batch when one item fails (partial success), while still validating input and enforcing authorization.

**Participants:**

- `Command<TResult>` — interface with `id` and `execute()`; `CommandInvoker` — `execute` and sequential `executeAll` that capture failures as outcomes instead of throwing.
- `ApproveAppointmentCommand`, `RejectAppointmentCommand`, `CancelAppointmentCommand` (`lib/commands/appointment-commands.ts`) — concrete commands delegating to booking service functions (handler injectable for tests).
- `bulkReviewPendingAppointmentsAction` (`app/_actions/admin.ts`) — authorizes and validates, builds commands, runs the invoker, maps outcomes to per-appointment results.
- `bulkReviewAppointmentsSchema` (`lib/validation/schemas.ts`) — 1–50 deduplicated ids, `approve`/`reject`, optional ≤300-character reason.
- `BulkPendingActions` (`components/admin/bulk-pending-actions.tsx`) — bulk approve/reject dialog mounted on `app/admin/page.tsx`.

**Location:**

```
lib/commands/command.ts
lib/commands/appointment-commands.ts
app/_actions/admin.ts
lib/validation/schemas.ts
components/admin/bulk-pending-actions.tsx
app/admin/page.tsx
```

**Runtime flow:**

```
app/admin/page.tsx → BulkPendingActions → bulkReviewPendingAppointmentsAction
  → session + admin + schema validation
  → appointmentIds.map(id => ApproveAppointmentCommand | RejectAppointmentCommand)
  → new CommandInvoker().executeAll(commands)
  → per-item { appointmentId, ok, status | code, message }
```

**Why this is Command, not Strategy/Factory/Adapter/Observer:** Each command is a deferred request carrying identity and parameters, executed later by an invoker that controls order and failure isolation; it does not select an interchangeable algorithm (Strategy), create objects (Factory), translate an external interface (Adapter), or broadcast an event (Observer). It is also distinct from the repository `CreateAppointmentCommand` DTO in `lib/repositories/ports.ts`, which is a parameter data object for `createIfSlotFree`, not an executable command object.

**Test evidence:** `command.test.ts` covers command delegation (approve/reject/cancel with actor and reason) and invoker behavior (success/failure mapping, never throwing on rejection, sequential order, continuing after failures, empty list). `admin-bulk-review.test.ts` covers approval/rejection in order, validated reason, per-appointment failures not aborting the batch, unexpected error mapping to `UNAVAILABLE` without detail leaks, and auth/role/schema rejection.

---

## 5. Pattern Interaction Map

```
BookingService
  └── AppointmentEventBus            (Observer — Subject)
        ├── AuditObserver
        └── NotificationObserver
              ├── NotificationFactoryRegistry   (Factory Method)
              └── NotificationDispatcher        (Strategy)
                    ├── EmailChannel
                    ├── SmsChannel
                    └── InAppChannel

AIService
  └── AIProvider                     (Adapter target)
        └── GeminiAdapter            (only external provider; deterministic fallback when unconfigured)

Book / Doctor pages
  └── bookingFlowFacade              (Facade)
        ├── catalog services
        ├── queries.getDoctorPublicDetails
        └── availability.getAvailability

Admin reports route
  └── generateAdminReport
        └── getReportTemplate        (registry dispatch)
              ├── AppointmentsReport (Template Method)
              └── OutboxReport       (Template Method)
                    └── ReportTemplate.generate() → sanitize/format CSV

lib/container.ts
  └── AppRuntime                     (Singleton, anchored on globalThis)
        ├── repositories             (static | supabase)
        └── AppointmentEventBus      (Observer)

Admin bulk review action
  └── CommandInvoker                 (Command)
        ├── ApproveAppointmentCommand
        ├── RejectAppointmentCommand
        └── CancelAppointmentCommand → booking service functions
```

---

## 6. Extension Recipes

### 6.1 Add a New Appointment Event

1. Add the event type to `AppointmentEvent` and the audit enum.
2. Create a concrete factory in `lib/notifications/factories/`.
3. Register it in `NotificationFactoryRegistry`.
4. Add a unit test for the new draft.
5. No change to `BookingService` or `NotificationDispatcher`.

### 6.2 Add a New Delivery Channel

1. Implement `NotificationChannel` in `lib/notifications/channels/`.
2. Inject it into `NotificationDispatcher` where channels are composed.
3. Add a test with a fake transport.

### 6.3 Add a New AI Provider

1. Implement `AIProvider` in `lib/ai/adapters/`, building requests with `buildProviderPrompt` from `lib/ai/prompt.ts`.
2. Register selection in `lib/ai/providers.ts` (keep `GEMINI_API_KEY`/Gemini as the default; return `null` or the chosen adapter when unconfigured).
3. Add a contract test with a fake `fetch` and cover guardrails/output verification; `AIService` and `policy.ts` stay provider-agnostic.

### 6.4 Add a New Appointment Side Effect

1. Implement `AppointmentObserver`.
2. Subscribe it in the event bus composition.
3. Add a test proving failure isolation.

---

## 7. Pattern Selection Rationale

| Decision | Alternative Considered | Reason for Rejection |
|----------|------------------------|----------------------|
| Layered architecture with ports | Direct Supabase calls from components | Bypasses authorization, validation, and booking invariants |
| Manual composition root | Dependency injection framework | Unnecessary weight for this project size |
| Repository-owned atomic write | Service-level check then insert | Race condition allows double booking |
| Factory Method per event | Central `switch` | Every new event modifies central code |
| Constructor-injected strategies | Hard-coded channel map | Prevents testing and provider replacement |
| Observer event bus | Direct service calls | Couples booking to every side effect |
| Adapter for AI providers | Provider classes implementing the domain interface directly | Leaks vendor-specific mapping into the domain |
| Facade for booking page reads | Pages call services/i18n/time directly, or Adapter/Mediator | Scatters orchestration and couples presentation to service composition |
| Template Method for CSV reports | Duplicate pipeline per report or per-call Strategy | Validation, BOM, escaping, and injection guard must stay invariant across reports |
| Singleton for `AppRuntime` | Module-local `let` or a DI framework | Re-evaluated modules would duplicate adapters/event bus; DI framework is unnecessary weight |
| Command for bulk admin review | Inline loop over service calls in the action | Needs deferred requests, ordering, failure isolation, and per-item outcomes |

---

## 8. Pattern Theater Checklist

A pattern is rejected if any answer is negative:

- Does it have a real caller in production code?
- Does it remove a concrete pain such as a switch, hard-coded map, or tight coupling?
- Does it have at least two implementations or a test double?
- Is there a test that fails if the seam is removed?
- Is the abstraction smaller than the code it replaces?

The project does not use a pattern solely to list it in the report.

---

## 9. Supabase Mapping

| Application Concept | Supabase Object |
|---------------------|-----------------|
| `AppointmentRepository.createIfSlotFree` | `public.book_appointment` RPC |
| `AppointmentRepository.save` | Reschedule, cancel, approve, reject, complete, and no-show RPCs |
| `AvailabilityRepository.listBusyRanges` | `public.busy_ranges` security-definer function |
| `CatalogRepository` | `departments`, `doctors`, `services`, `doctor_services` |
| `AvailabilityRepository` | `availability_rules`, `availability_exceptions` |
| `UserRepository` | `profiles` and Supabase Auth |
| `NotificationRepository` | `notifications` |
| `AuditRepository` | `appointment_events` |
| Double-booking prevention | `appointments_no_overlap` exclusion constraint |
| Row-level security | `supabase/migrations/0005_rls.sql` |
| Atomic schedule replacement | `public.replace_doctor_schedule` RPC |

The service layer and the eight patterns are identical in both modes. Only the repository adapter changes.

---

## 10. Quality Attributes

| Attribute | Design Mechanism |
|-----------|------------------|
| Correctness | Atomic repository write, exclusion constraint, idempotency |
| Testability | Ports, constructor injection, adapters, fake `fetch`/test doubles, deterministic output verification |
| Replaceability | Composition root and interchangeable adapters |
| Extensibility | Factory registry, observer subscription, channel injection |
| Security | Service authorization, RLS, RPC-only writes, server-only admin client |
| Maintainability | Strict dependency rule and single write path |
| Reproducibility | Self-hosted fonts, lockfile, validated environment |

---

## 11. Conclusion

The design satisfies the architectural and pattern requirements of the project brief. The layered structure is enforced by dependency rules, the repository abstraction isolates persistence, and the eight GoF patterns solve concrete problems with tested seams. The Supabase adapter preserves the same service contracts while adding database-level conflict prevention and row-level security.

The result is a design that is testable, replaceable, secure, and honest about its simulated components.
