import type { ZodType } from "zod";

import { fail, type ActionResult } from "@/lib/contracts/action-result";

export type ActionFailure = Extract<ActionResult<never>, { ok: false }>;

export type ParsedAction<T> =
  | { ok: true; data: T }
  | { ok: false; result: ActionFailure };

/**
 * Validates controller input with a Zod schema and maps issues to the
 * `ActionResult` error shape. Keeps the Arabic surface messages at the
 * controller boundary instead of leaking schema internals.
 */
export function parseAction<T>(
  schema: ZodType<T>,
  input: unknown,
  message = "راجع الحقول المطلوبة.",
): ParsedAction<T> {
  const parsed = schema.safeParse(input);
  if (parsed.success) return { ok: true, data: parsed.data };

  const fieldErrors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key =
      issue.path.length > 0 ? issue.path.map(String).join(".") : "form";
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return {
    ok: false,
    result: fail("INVALID_INPUT", message, fieldErrors) as ActionFailure,
  };
}
