import "server-only";

import type { AIInput, AIProvider, AIReply } from "@/lib/ai/provider";
import { buildProviderPrompt } from "@/lib/ai/prompt";

const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models";

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
}

/**
 * Adapter: Gemini generateContent API → AIProvider.
 *
 * The API key travels in the `x-goog-api-key` header (never in the URL) and
 * errors report only the HTTP status so credentials cannot leak into logs.
 */
export class GeminiAdapter implements AIProvider {
  readonly id = "gemini";
  private readonly apiKey: string;
  private readonly model: string;

  constructor(apiKey: string, model: string) {
    if (!apiKey || !apiKey.trim()) {
      throw new Error("Gemini API key is required.");
    }
    if (!model || !model.trim()) {
      throw new Error("Gemini model is required.");
    }
    this.apiKey = apiKey.trim();
    this.model = model.trim();
  }

  async chat(input: AIInput): Promise<AIReply> {
    const response = await fetch(
      `${GEMINI_ENDPOINT}/${encodeURIComponent(this.model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": this.apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [{ text: buildProviderPrompt(input) }],
            },
          ],
          generationConfig: { temperature: 0.3, maxOutputTokens: 450 },
        }),
        signal: AbortSignal.timeout(12_000),
      },
    );

    if (!response.ok) throw new Error(`Gemini ${response.status}`);

    const data = (await response.json()) as GeminiResponse;
    const text = data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim();
    if (!text) throw new Error("Gemini empty response");
    return { text, provider: this.id };
  }
}
