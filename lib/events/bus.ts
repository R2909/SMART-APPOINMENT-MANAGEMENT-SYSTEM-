import type { AppointmentEvent } from "@/lib/events/appointment-event";
import type { AppointmentObserver } from "@/lib/events/observer";

/**
 * Subject of the Observer pattern.
 *
 * Observers run concurrently with `Promise.allSettled`: one failing observer
 * must never roll back a committed appointment or block the others.
 */
export class AppointmentEventBus {
  private readonly observers = new Map<string, AppointmentObserver>();

  subscribe(observer: AppointmentObserver): this {
    this.observers.set(observer.id, observer);
    return this;
  }

  unsubscribe(observerId: string): this {
    this.observers.delete(observerId);
    return this;
  }

  async publish(event: AppointmentEvent): Promise<void> {
    const observers = [...this.observers.values()];
    const results = await Promise.allSettled(
      observers.map((observer) => observer.handle(event)),
    );

    results.forEach((result, index) => {
      if (result.status === "rejected") {
        console.error(
          `[event] observer "${observers[index]?.id}" failed for ${event.type}`,
          result.reason,
        );
      }
    });
  }
}
