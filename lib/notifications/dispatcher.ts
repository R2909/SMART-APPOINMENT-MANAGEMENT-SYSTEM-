import { randomUUID } from "node:crypto";

import type { NotificationRecord } from "@/lib/domain/types";
import type { AppointmentEvent } from "@/lib/events/appointment-event";
import type { NotificationChannel } from "@/lib/notifications/channel";
import { getNotificationFactory } from "@/lib/notifications/registry";
import type {
  NotificationChannelId,
  NotificationMessage,
} from "@/lib/notifications/types";
import type { NotificationRepository } from "@/lib/repositories/ports";

/**
 * Context of the Strategy pattern.
 *
 * Channels are injected, not imported as a hard-coded map. The dispatcher
 * builds the persisted record, so every channel returns only a delivery result.
 */
export class NotificationDispatcher {
  private readonly channels: Map<NotificationChannelId, NotificationChannel>;

  constructor(
    private readonly repository: NotificationRepository,
    channels: NotificationChannel[],
  ) {
    this.channels = new Map(channels.map((channel) => [channel.id, channel]));
  }

  async dispatch(event: AppointmentEvent): Promise<NotificationRecord[]> {
    const factory = getNotificationFactory(event.type);
    if (!factory) return [];

    const records: NotificationRecord[] = [];
    for (const draft of factory.create(event)) {
      const message: NotificationMessage = {
        ...draft,
        appointmentId: event.appointment.id,
      };
      const record = await this.deliver(message, event.appointment.patientId);
      await this.repository.append(record);
      records.push(record);
    }
    return records;
  }

  private async deliver(
    message: NotificationMessage,
    patientId?: string,
  ): Promise<NotificationRecord> {
    const channel = this.channels.get(message.channel);
    const base: NotificationRecord = {
      id: `n-${randomUUID()}`,
      appointmentId: message.appointmentId,
      ...(patientId ? { patientId } : {}),
      channel: message.channel,
      recipient: message.recipient,
      template: message.template,
      status: "failed",
      createdAt: new Date().toISOString(),
    };

    if (!channel) {
      return { ...base, error: `No channel registered for ${message.channel}` };
    }

    try {
      const delivery = await channel.send(message);
      return {
        ...base,
        status: delivery.status,
        ...(delivery.error ? { error: delivery.error } : {}),
      };
    } catch (error) {
      return {
        ...base,
        error: error instanceof Error ? error.message : "unknown error",
      };
    }
  }
}
