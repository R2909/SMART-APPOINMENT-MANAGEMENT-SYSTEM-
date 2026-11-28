import type { NotificationRecord } from "@/lib/domain/types";

export type NotificationChannelId = "email" | "sms" | "in_app";

/** A message ready for a delivery channel. */
export interface NotificationMessage {
  appointmentId: string;
  channel: NotificationChannelId;
  recipient: string;
  template: string;
  subject: string;
  body: string;
}

/**
 * What a concrete notification factory produces. The dispatcher turns a draft
 * into a persisted `NotificationRecord`.
 */
export type NotificationDraft = Omit<NotificationMessage, "appointmentId">;

export interface NotificationDelivery {
  status: NotificationRecord["status"];
  error?: string;
}
