# Assignment 2 — Extending Sakina with Singleton and Command

## Selected patterns and the features added

The project already implements Factory Method, Strategy, Observer, and Adapter. For this assignment we added **two new GoF patterns** with concrete features and tests, rather than re-labelling existing code.

### 1. Singleton — `AppRuntime`

**Feature added:** one process-wide application runtime that owns the repository adapter set and the appointment event bus.

- `lib/runtime/app-runtime.ts` defines `AppRuntime` with a **private constructor**, a lazy `static getInstance()`, and `getRepositories()` / `getAppointmentEventBus()` / `reset()`.
- The unique instance is stored on `globalThis` under `Symbol.for("sakina.app.runtime.v1")`. Next.js may evaluate server modules more than once (hot reload, route bundles); anchoring the instance on a global symbol prevents two event buses from being created in the same process.
- This directly prevents a real defect: duplicate `NotificationObserver`/`AuditObserver` subscriptions (duplicate notification records) when the module is re-evaluated.
- `lib/container.ts` becomes a thin composition-root facade that delegates to `getAppRuntime()`, keeping existing service imports unchanged; `resetContainer()` resets the singleton for tests.
- Tests: `tests/unit/patterns/singleton.test.ts` cover identity, shared repositories/bus, reset, and persistence across `vi.resetModules()`.

**Why Singleton:** the runtime is a genuinely shared, expensive composition result that must be unique per server process. The Singleton makes that lifecycle explicit and testable with a reset hook.

**Distinguishing it from similar approaches:** a *static utility class* cannot be reset cleanly, hides state, and is hard to test; a *module-level `let`* fails across HMR/bundles (the problem here, solved by `globalThis` + symbol). *Dependency injection* is still used inside services for repositories, but the process composition root itself needs one managed instance. The Singleton holds no patient domain data; it only holds the composition objects.

### 2. Command — Admin Bulk Appointment Actions

**Feature added:** bulk approve/reject of pending appointments with per-item results and failure isolation.

- `lib/commands/command.ts` defines `Command<TResult>` (`id`, `execute()`), `CommandOutcome`, and `CommandInvoker` (`execute`, `executeAll` sequential in order, catches failures, never throws). A JSDoc note distinguishes this from the repository input DTO `CreateAppointmentCommand` in `lib/repositories/ports.ts`, which is only a parameter object for `createIfSlotFree`.
- `lib/commands/appointment-commands.ts` implements `ApproveAppointmentCommand`, `RejectAppointmentCommand`, and `CancelAppointmentCommand`. Each command encapsulates the receiver call (`approveAppointment` / `rejectAppointment` / `cancelAppointment`), actor, appointment id, and optional reason; handlers are injectable for testing.
- `app/_actions/admin.ts` adds `bulkReviewPendingAppointmentsAction({ appointmentIds, decision, reason? })`: Zod validation (`bulkReviewAppointmentsSchema` — 1..50 ids, dedupe, decision enum, optional reason ≤300), authentication + admin check, creates one Command per id, runs them through `CommandInvoker`, returns per-item `{ appointmentId, ok, status?, code?, message? }` outcomes, and revalidates admin paths. An invalid item does not abort the rest; unexpected command failures map to `UNAVAILABLE` without leaking raw errors.
- `components/admin/bulk-pending-actions.tsx` adds confirmation dialogs (with optional reject reason) and summary toasts on `/admin` next to pending requests.
- Tests: `tests/unit/patterns/command.test.ts`, `tests/integration/admin-bulk-review.test.ts`.

**Why Command:** the admin workflow consists of discrete, parameterized actions that should be uniformly invoked, ordered, and reported. Wrapping each action as an object lets the invoker execute a batch sequentially, aggregate results, and later support features like queuing, logging, or undo without changing the caller.

**Distinguishing it from similar patterns:** *Strategy* swaps an algorithm behind a stable context; Command encapsulates a **request** (receiver + parameters) as an object handed to an invoker, enabling batch/queue/logging. *Factory* creates objects; Command executes requests. *Adapter* changes an interface; Command does not translate a vendor interface. *Observer* broadcasts events that already happened; Command represents an action to be performed.

## Evidence summary

- Singleton caller: `lib/container.ts` → `lib/runtime/app-runtime.ts`; tests verify no duplicate runtime/event bus across module reload.
- Command caller: `bulkReviewPendingAppointmentsAction` → `CommandInvoker` → booking services; UI on `/admin`.
- No existing booking, auth, notification, or AI behavior was changed.
