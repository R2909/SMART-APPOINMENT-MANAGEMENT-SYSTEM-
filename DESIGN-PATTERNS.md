# Software Design and Design Pattern Report — Smart Appointment Management System

**Document type:** Formal software design report  
**Project:** Sakina — Smart Appointment Management System  
**Stack:** Next.js 15 App Router, React 19, TypeScript, Supabase, Vercel  
**Architectural Style:** Layered Architecture with MVC mapping and Repository abstraction  
**Design Patterns:** Factory Method, Strategy, Observer, Adapter (GoF)

---

## 1. Executive Summary

The system is organized as a layered application with a strict dependency rule:

```
View → Controller → Service/Domain → Repository Port → Adapter
```

The design separates presentation, request handling, business policy, and data access. A composition root selects either an in-memory static adapter or a Supabase adapter without changing the service layer or the design patterns.

Four GoF patterns are implemented as real seams with production callers and automated tests:

| Pattern | Category | Primary Responsibility |
|---------|----------|------------------------|
| Factory Method | Creational | Create notification drafts per appointment event |
| Strategy | Behavioral | Deliver notifications through interchangeable channels |
| Observer | Behavioral | Publish appointment events to audit and notification observers |
| Adapter | Structural | Normalize external AI provider interfaces |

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

### 2.2 Composition Root

`lib/container.ts` is the only component that selects an adapter:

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

The service layer and the four patterns are identical in both modes. Only the repository adapter changes.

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

The design satisfies the architectural and pattern requirements of the project brief. The layered structure is enforced by dependency rules, the repository abstraction isolates persistence, and the four GoF patterns solve concrete problems with tested seams. The Supabase adapter preserves the same service contracts while adding database-level conflict prevention and row-level security.

The result is a design that is testable, replaceable, secure, and honest about its simulated components.
