"use server";

import { ok, type ActionResult } from "@/lib/contracts/action-result";
import { getLocale } from "@/lib/i18n/server";
import { askAssistant, type AIReply } from "@/lib/services/ai";
import { askAssistantSchema } from "@/lib/validation/schemas";
import { parseAction } from "@/lib/validation/action";

export async function askAssistantAction(
  question: string,
): Promise<ActionResult<AIReply>> {
  const parsed = parseAction(askAssistantSchema, { message: question });
  if (!parsed.ok) return parsed.result;

  const locale = await getLocale();
  const reply = await askAssistant(parsed.data.message, locale);
  return ok(reply);
}
