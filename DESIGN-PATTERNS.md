# Software Design & Design Patterns — Smart Appointments

> This document is the public reference for the software design of the project.
> It explains the chosen architecture, the four GoF patterns, where each one
> lives in the codebase, why it exists, and how it is tested.
>
> Arabic is used for explanation; code identifiers stay in English.

---

## 1. The architectural pattern: Layered Architecture + MVC

The project follows the layered architecture required by the course brief and
maps MVC principles onto Next.js App Router:

| MVC layer | Next.js / project layer | Location |
|---|---|---|
| **View** | React Server Components, pages, UI components | `app/**/page.tsx`, `components/**` |
| **Controller** | Server Actions (and Route Handlers when needed) | `app/_actions/*.ts` |
| **Model / Service** | Business rules, policies, state transitions | `lib/services/**`, `lib/domain/**` |
| **Data Access** | Repository ports and adapters | `lib/repositories/**` |

### 1.1 Dependency rule

```
View  →  Controller  →  Service / Domain  →  Repository Port  →  Adapter
```

- Outer layers depend on inner layers, never the reverse.
- `lib/domain/**` has no React, Next.js, Supabase, or browser imports.
- `lib/services/**` depends on repository **ports**, not on a concrete adapter.
- `components/**` never imports services, repositories, or `lib/supabase/admin`.
- Only the repository layer may touch the in-memory store or Supabase.
- All mutations go through: **Action → Service → Repository**.

### 1.2 Composition Root

`lib/container.ts` is the only place that chooses an adapter:

```ts
const source = env.DATA_SOURCE; // "static" | "supabase"
const repositories = source === "supabase"
  ? createSupabaseRepositories()
  : createStaticRepositories();
```

The booking service never knows which database is active. Switching from the
static demo to Supabase is a configuration change, not a rewrite.

### 1.3 Validation at the boundary

Server Actions validate their input with Zod schemas from
`lib/validation/schemas.ts` before calling a service. Services still enforce
domain rules, so a missing controller check can never bypass booking policy.

---

## 2. Repository Pattern (supporting pattern)

**Problem:** the UI and services must not depend on how data is stored, and the
race condition for double-booking must be owned by the data layer.

**Solution:** define ports in `lib/repositories/ports.ts`:

| Port | Responsibility |
|---|---|
| `CatalogRepository` | departments, doctors, services, doctor-service links |
| `AvailabilityRepository` | weekly rules and date exceptions |
| `AppointmentRepository` | read models + `createIfSlotFree` + save |
| `UserRepository` | demo users / profiles |
| `NotificationRepository` | notification outbox |
| `AuditRepository` | append-only appointment events |
| `IdempotencyRepository` | request replay protection |

**Atomic booking:** the single write operation is
`AppointmentRepository.createIfSlotFree(command)`.

- Static adapter: per-doctor lock + synchronous check-and-insert.
- Supabase adapter: `book_appointment` RPC + PostgreSQL exclusion constraint.

The service performs policy checks, but the adapter owns the final race
decision. This prevents the classic `SELECT` then `INSERT` double-booking bug.

---

## 3. The four GoF patterns

| Pattern | Category | Target interface | Implementations | Runtime owner | Test |
|---|---|---|---|---|---|
| **Factory Method** | Creational | `NotificationFactory` | one factory per appointment event | `NotificationObserver` | `tests/unit/patterns/factory-method.test.ts` |
| **Strategy** | Behavioral | `NotificationChannel` | Email, SMS, In-App, Fake | `NotificationDispatcher` | `tests/unit/patterns/strategy.test.ts` |
| **Observer** | Behavioral | `AppointmentObserver` | Audit, Notification | `AppointmentEventBus` | `tests/unit/patterns/observer.test.ts` |
| **Adapter** | Structural | `AIProvider` | OpenAI, Gemini, Mock | `AIService` | `tests/unit/patterns/adapter.test.ts` |

---

### 3.1 Factory Method — notification creation

**Problem:** each appointment event needs a different notification draft
(template, channels, priority). A growing `switch` makes every new event a
modification of central code.

**Participants:**

- `NotificationFactory` — abstract creator with
  `create(event: AppointmentEvent): NotificationDraft[]`.
- Concrete factories:
  - `AppointmentCreatedNotificationFactory`
  - `AppointmentApprovedNotificationFactory`
  - `AppointmentCancelledNotificationFactory`
  - `AppointmentRescheduledNotificationFactory`
  - `AppointmentRejectedNotificationFactory`
  - `AppointmentCompletedNotificationFactory`
  - `AppointmentNoShowNotificationFactory`
- `NotificationFactoryRegistry` — maps `event.type` to a factory.
- `NotificationObserver` — subscribes to the event bus and calls the factory.

**Where it lives:**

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

**Why it is a real Factory Method, not a simple factory:** the client depends on
the abstract creator and the registry, and each event family has its own
creator class. Adding a new event means adding a factory and a registry entry,
not editing a central `switch`.

**Test:** every registered event type produces at least one draft with the
expected channel/template; an unknown event returns `[]`; no notification
contains clinical detail.

---

### 3.2 Strategy — delivery channels

**Problem:** delivery mechanisms (email, SMS, in-app) must be interchangeable,
and tests must run without network access.

**Participants:**

- `NotificationChannel` — strategy interface:
  ```ts
  interface NotificationChannel {
    readonly id: "email" | "sms" | "in_app";
    send(message: NotificationMessage): Promise<NotificationResult>;
  }
  ```
- `EmailChannel`, `SmsChannel`, `InAppChannel` — concrete strategies.
- `FakeChannel` — test strategy.
- `NotificationDispatcher` — context; receives `NotificationChannel[]` through
  its constructor and selects by `message.channel`.

**Where it lives:**

```
lib/notifications/channel.ts
lib/notifications/channels/email.channel.ts
lib/notifications/channels/sms.channel.ts
lib/notifications/channels/in-app.channel.ts
lib/notifications/dispatcher.ts
```

**Why it is Strategy, not Factory:** the factory decides **what** to create; the
strategy decides **how** to deliver. The dispatcher can swap a mock channel for
a real provider without touching the factory or the observer.

**Test:** a fake channel records the message; a failing channel is recorded as
`failed` while the appointment remains committed; channels are injected, not
imported as a hard-coded singleton map.

---

### 3.3 Observer — appointment events

**Problem:** creating, rescheduling, or cancelling an appointment must notify
several side-effect handlers (audit, notifications, future analytics) without
coupling the booking service to each one.

**Participants:**

- `AppointmentEvent` — typed union of all appointment events.
- `AppointmentObserver` — `handle(event): Promise<void>`.
- `AppointmentEventBus` — Subject with `subscribe(observer)` and
  `publish(event)`; uses `Promise.allSettled` so one observer cannot roll back
  the appointment.
- `AuditObserver` — appends the audit record.
- `NotificationObserver` — delegates to the notification factory/dispatcher.

**Where it lives:**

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

**Why it is Observer, not a direct call:** the subject does not know the
concrete observers. Adding a new side effect is a new subscriber, not an edit to
`BookingService`.

**Supabase nuance:** the RPCs append to `appointment_events` inside the same
transaction, so the Supabase composition registers only the
`NotificationObserver`. Static mode registers both the audit and notification
observers. This avoids duplicate audit rows without weakening the seam.

**Test:** one publish calls every subscriber exactly once; a throwing observer
does not reject `publish` and does not undo the appointment; no duplicate events
on repeated cancellation.

---

### 3.4 Adapter — AI providers

**Problem:** OpenAI and Gemini expose different HTTP request/response shapes.
The domain must depend on one stable interface.

**Participants:**

- `AIProvider` — target interface:
  ```ts
  interface AIProvider {
    readonly id: string;
    chat(input: AIInput): Promise<AIReply>;
  }
  ```
- `OpenAIAdapter` — adapts the OpenAI chat-completions API.
- `GeminiAdapter` — adapts the Gemini generateContent API.
- `MockAdapter` — deterministic local replies.
- `AIService` — runs guardrails, selects an adapter, applies fallback.
- `guardrails.ts` — emergency short-circuit, diagnosis refusal, PII redaction.

**Where it lives:**

```
lib/ai/provider.ts
lib/ai/adapters/openai.adapter.ts
lib/ai/adapters/gemini.adapter.ts
lib/ai/adapters/mock.adapter.ts
lib/ai/guardrails.ts
lib/ai/service.ts
```

**Why it is Adapter, not Strategy:** Strategy chooses between interchangeable
algorithms behind one interface; Adapter translates an incompatible external
interface into the interface the domain expects. OpenAI/Gemini are external
shapes, so an Adapter is the correct structural pattern.

**Test:** a fake `fetch` verifies request mapping and response parsing; a failed
provider falls back to the next provider and then to `MockAdapter`; emergency
and diagnosis guardrails short-circuit before any network call; PII is redacted.

---

## 4. Pattern interaction map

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
        ├── OpenAIAdapter
        ├── GeminiAdapter
        └── MockAdapter
```

---

## 5. Extension recipes

### Add a new appointment event

1. Add the event type to `AppointmentEvent` and the audit enum.
2. Create a concrete factory in `lib/notifications/factories/`.
3. Register it in `NotificationFactoryRegistry`.
4. Add a unit test for the new draft.
5. No change to `BookingService` or `NotificationDispatcher`.

### Add a new delivery channel

1. Implement `NotificationChannel` in `lib/notifications/channels/`.
2. Inject it into `NotificationDispatcher` where channels are composed.
3. Add a test with a fake transport.

### Add a new AI provider

1. Implement `AIProvider` in `lib/ai/adapters/`.
2. Add it to the provider chain in `AIService`.
3. Add a contract test with a fake `fetch`.

### Add a new appointment side effect

1. Implement `AppointmentObserver`.
2. Subscribe it in the event bus composition.
3. Add one test proving failure isolation.

---

## 6. Pattern Theater checklist

A pattern is rejected if any answer is "no":

- Does it have a real caller in production code?
- Does it remove a concrete pain (switch, hard-coded map, tight coupling)?
- Does it have at least two implementations or a test double?
- Is there a test that fails if the seam is removed?
- Is the abstraction smaller than the code it replaces?

The project does not use a pattern just to list it in the report.

---

## 7. Supabase mapping

| Application concept | Supabase object |
|---|---|
| `AppointmentRepository.createIfSlotFree` | `public.book_appointment` RPC |
| `AppointmentRepository.save` | `reschedule_appointment` / `cancel_appointment` / status RPCs |
| `CatalogRepository` | `departments`, `doctors`, `services`, `doctor_services` |
| `AvailabilityRepository` | `availability_rules`, `availability_exceptions` |
| `UserRepository` | `profiles` + Supabase Auth |
| `NotificationRepository` | `notifications` |
| `AuditRepository` | `appointment_events` |
| Double-booking prevention | `appointments_no_overlap` exclusion constraint |
| RLS | policies in `supabase/migrations/0005_rls.sql` |

The service layer and the four patterns are identical in both modes. Only the
repository adapter changes.

---

## 8. Why this design

- **Testability:** every seam can be replaced by a fake; no network or database
  is required for unit tests.
- **Correctness:** the booking race is decided atomically by the repository.
- **Replaceability:** static and Supabase adapters share the same ports.
- **Open/Closed:** new events, channels, and AI providers are extensions.
- **Security:** authorization is enforced in services and again in RLS.
- **Honesty:** the project documents what is mock (email/SMS, AI without keys)
  and what is real (booking invariants, RLS, audit trail).
