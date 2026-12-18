/**
 * GoF Command pattern.
 *
 * Encapsulates a request as an object (`id` + `execute()`) so callers can
 * queue, order, and invoke actions without knowing how each one is performed.
 *
 * Note: this is distinct from the repository `CreateAppointmentCommand` input
 * DTO in `lib/repositories/ports.ts`, which is a data-transfer object for
 * `createIfSlotFree` and not an executable command object.
 */
export interface Command<TResult> {
  readonly id: string;
  execute(): Promise<TResult>;
}

export interface CommandOutcome<TResult> {
  id: string;
  ok: boolean;
  value?: TResult;
  error?: unknown;
}

/**
 * Invoker for `Command` objects. Individual failures are captured as outcomes
 * instead of thrown, and `executeAll` runs commands sequentially in order.
 */
export class CommandInvoker {
  async execute<TResult>(
    command: Command<TResult>,
  ): Promise<CommandOutcome<TResult>> {
    let id = "";
    try {
      id = command.id;
      const value = await command.execute();
      return { id, ok: true, value };
    } catch (error) {
      return { id, ok: false, error };
    }
  }

  async executeAll<TResult>(
    commands: readonly Command<TResult>[],
  ): Promise<CommandOutcome<TResult>[]> {
    const outcomes: CommandOutcome<TResult>[] = [];
    for (const command of commands) {
      outcomes.push(await this.execute(command));
    }
    return outcomes;
  }
}
