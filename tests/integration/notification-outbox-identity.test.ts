import { describe, expect, it } from "vitest";

import type {
  Appointment,
  AuditEvent,
  NotificationRecord,
} from "@/lib/domain/types";
import type { AppointmentEventType } from "@/lib/events/appointment-event";
import {
  createAppointmentEventBus,
  publishAppointmentEvent,
} from "@/lib/events";
import type {
  AuditRepository,
  NotificationRepository,
} from "@/lib/repositories/ports";
import { makeAppointment } from "../helpers/fixtures";

/**
 * H6 integration: appointment event -> NotificationObserver -> dispatcher ->
 * outbox repository (issue #3).
 *
 * `tests/unit/notification-outbox.test.ts` proves the mapper and the Supabase
 * insert payload in isolation. This file proves the *wiring*: the composition
 * root (`createAppointmentEventBus`, the same one `lib/services/booking.ts`
 * publishes through) must stamp the appointment owner onto every record it
 * hands to the repository, because `notifications.patient_id` is what the
 * patient RLS policy matches (`supabase/migrations/0005_rls.sql:253`). A record
 * persisted without `patientId` is invisible to its owner and, worse, the RLS
 * policy must never be fed another patient's id.
 *
 * Everything is in-memory: no network, no clock-dependent assertion, and a
 * fresh repository per test (no shared mutable state).
 */

/** Fake outbox that keeps exactly what the dispatcher handed over. */
function makeNotificationRepository(): NotificationRepository & {
  records: NotificationRecord[];
} {
  const records: NotificationRecord[] = [];
  return {
    records,
    async append(record) {
      // Structurally mimic the Supabase adapter's row mapping so an assertion
      // on `patientId` is the same field the database insert uses.
      records.push({ ...record });
    },
    async list() {
      return [...records];
    },
    async listByPatient(patientId) {
      return records.filter((record) => record.patientId === patientId);
    },
    async claimBatch() {
      return [];
    },
    async update() {},
    async findByDedupeKey() {
      return undefined;
    },
  };
}

/** Audit fake: the real bus subscribes AuditObserver by default. */
function makeAuditRepository(): AuditRepository & { events: AuditEvent[] } {
  const events: AuditEvent[] = [];
  return {
    events,
    async append(event) {
      events.push(event);
    },
    async list(appointmentId) {
      return appointmentId
        ? events.filter((event) => event.appointmentId === appointmentId)
        : [...events];
    },
  };
}

/**
 * Simulates a legacy `appointments` row that predates the patient identity on
 * the notification path: `Appointment.patientId` is typed as required, but a row
 * read back from an older database can carry `null`/`""` at runtime.
 */
function appointmentWithOwner(patientId: string | null | undefined): Appointment {
  return makeAppointment({ patientId: patientId as unknown as string });
}

const EVENT_TYPES: AppointmentEventType[] = [
  "appointment.created",
  "appointment.approved",
  "appointment.cancelled",
];

describe("outbox identity through the real event bus (H6)", () => {
  it.each(EVENT_TYPES)(
    "stamps the appointment owner onto every record for %s",
    async (type) => {
      const notifications = makeNotificationRepository();
      const audit = makeAuditRepository();
      const bus = createAppointmentEventBus({
        audit,
        notifications,
        includeAudit: false,
      });
      const appointment = appointmentWithOwner("u-patient-owner");

      await publishAppointmentEvent(bus, {
        type,
        appointment,
        actorId: "u-admin-1",
        actorName: "إدارة الاختبار",
      });

      // Every factory for these types emits at least one draft; a zero-length
      // outbox would make the rest of the assertions vacuous.
      expect(notifications.records.length).toBeGreaterThan(0);
      for (const record of notifications.records) {
        expect(record.patientId).toBe(appointment.patientId);
        expect(record.appointmentId).toBe(appointment.id);
        // The dispatcher owns persistence of every channel record, so the
        // identity must be present regardless of channel or delivery status.
        // #16: the request path only enqueues durable pending rows.
        expect(record.status).toBe("pending");
        expect(record.attempts).toBe(0);
        expect(record.attemptsRemaining).toBe(5);
        expect(Number.isNaN(Date.parse(record.createdAt))).toBe(false);
      }
    },
  );

  it("handles a legacy appointment whose owner is null, empty, or absent", async () => {
    for (const owner of [null, "", undefined]) {
      const notifications = makeNotificationRepository();
      const audit = makeAuditRepository();
      const bus = createAppointmentEventBus({
        audit,
        notifications,
        includeAudit: false,
      });

      await publishAppointmentEvent(bus, {
        type: "appointment.approved",
        appointment: appointmentWithOwner(owner),
        actorId: "u-admin-1",
        actorName: "إدارة الاختبار",
      });

      // The outbox still receives every record (a missing owner must degrade to
      // "no patient identity", never to a dropped notification or a crash) ...
      expect(notifications.records.length).toBeGreaterThan(0);
      for (const record of notifications.records) {
        // ... and the key is omitted so the Supabase insert writes NULL rather
        // than the literal string "undefined"/"".
        expect("patientId" in record).toBe(false);
        expect(record.appointmentId).toBe("a-test-0001");
      }
    }
  });

  it("never leaks one patient's identity onto another patient's records", async () => {
    const notifications = makeNotificationRepository();
    const bus = createAppointmentEventBus({
      audit: makeAuditRepository(),
      notifications,
      includeAudit: false,
    });

    await publishAppointmentEvent(bus, {
      type: "appointment.created",
      appointment: makeAppointment({
        id: "a-first",
        patientId: "u-patient-first",
      }),
      actorId: "u-patient-first",
      actorName: "مريض أول",
    });
    await publishAppointmentEvent(bus, {
      type: "appointment.created",
      appointment: makeAppointment({
        id: "a-second",
        patientId: "u-patient-second",
      }),
      actorId: "u-patient-second",
      actorName: "مريض ثانٍ",
    });

    const first = notifications.records.filter((r) => r.appointmentId === "a-first");
    const second = notifications.records.filter((r) => r.appointmentId === "a-second");

    expect(first.length).toBeGreaterThan(0);
    expect(second.length).toBeGreaterThan(0);
    expect(first.every((r) => r.patientId === "u-patient-first")).toBe(true);
    expect(second.every((r) => r.patientId === "u-patient-second")).toBe(true);
  });
});
