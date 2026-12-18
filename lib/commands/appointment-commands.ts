import "server-only";

import type { ActionResult } from "@/lib/contracts/action-result";
import type { Appointment, SessionUser } from "@/lib/domain/types";
import {
  approveAppointment,
  cancelAppointment,
  rejectAppointment,
} from "@/lib/services/booking";

import type { Command } from "./command";

export type ApproveAppointmentHandler = (
  appointmentId: string,
  actor: SessionUser,
) => Promise<ActionResult<Appointment>>;

export type ReasonedAppointmentHandler = (
  appointmentId: string,
  actor: SessionUser,
  reason?: string,
) => Promise<ActionResult<Appointment>>;

export interface ApproveAppointmentCommandInput {
  appointmentId: string;
  actor: SessionUser;
}

export interface RejectAppointmentCommandInput
  extends ApproveAppointmentCommandInput {
  reason?: string;
}

export interface CancelAppointmentCommandInput
  extends ApproveAppointmentCommandInput {
  reason?: string;
}

/** Command: approve a pending appointment as an administrator. */
export class ApproveAppointmentCommand
  implements Command<ActionResult<Appointment>>
{
  readonly id: string;
  private readonly appointmentId: string;
  private readonly actor: SessionUser;
  private readonly handler: ApproveAppointmentHandler;

  constructor(
    input: ApproveAppointmentCommandInput,
    handler: ApproveAppointmentHandler = approveAppointment,
  ) {
    this.id = `approve:${input.appointmentId}`;
    this.appointmentId = input.appointmentId;
    this.actor = input.actor;
    this.handler = handler;
  }

  execute(): Promise<ActionResult<Appointment>> {
    return this.handler(this.appointmentId, this.actor);
  }
}

/** Command: reject a pending appointment as an administrator. */
export class RejectAppointmentCommand
  implements Command<ActionResult<Appointment>>
{
  readonly id: string;
  private readonly appointmentId: string;
  private readonly actor: SessionUser;
  private readonly reason: string | undefined;
  private readonly handler: ReasonedAppointmentHandler;

  constructor(
    input: RejectAppointmentCommandInput,
    handler: ReasonedAppointmentHandler = rejectAppointment,
  ) {
    this.id = `reject:${input.appointmentId}`;
    this.appointmentId = input.appointmentId;
    this.actor = input.actor;
    this.reason = input.reason;
    this.handler = handler;
  }

  execute(): Promise<ActionResult<Appointment>> {
    return this.handler(this.appointmentId, this.actor, this.reason);
  }
}

/** Command: cancel an appointment as an administrator. */
export class CancelAppointmentCommand
  implements Command<ActionResult<Appointment>>
{
  readonly id: string;
  private readonly appointmentId: string;
  private readonly actor: SessionUser;
  private readonly reason: string | undefined;
  private readonly handler: ReasonedAppointmentHandler;

  constructor(
    input: CancelAppointmentCommandInput,
    handler: ReasonedAppointmentHandler = cancelAppointment,
  ) {
    this.id = `cancel:${input.appointmentId}`;
    this.appointmentId = input.appointmentId;
    this.actor = input.actor;
    this.reason = input.reason;
    this.handler = handler;
  }

  execute(): Promise<ActionResult<Appointment>> {
    return this.handler(this.appointmentId, this.actor, this.reason);
  }
}
