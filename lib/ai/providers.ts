import "server-only";

import { GeminiAdapter } from "@/lib/ai/adapters/gemini.adapter";
import type { AIProvider } from "@/lib/ai/provider";
import { env } from "@/lib/config/env";

/**
 * Provider factory (Gemini-only).
 *
 * Returns `null` when no Gemini key is configured so the service can answer
 * with the deterministic booking/appointments fallback without network I/O.
 */
export function buildProviders(): AIProvider | null {
  if (!env.GEMINI_API_KEY) return null;
  return new GeminiAdapter(env.GEMINI_API_KEY, env.GEMINI_MODEL);
}
