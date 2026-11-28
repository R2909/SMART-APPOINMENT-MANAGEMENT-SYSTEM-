import "server-only";

import type { AIInput, AIProvider, AIReply } from "@/lib/ai/provider";

/**
 * Adapter: Gemini generateContent API → AIProvider.
 */
export class GeminiAdapter implements AIProvider {
  readonly id = "gemini";

  constructor(
    private readonly apiKey: string,
    private readonly model: string,
  ) {}

  async chat(input: AIInput): Promise<AIReply> {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${this.apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `You are a booking assistant at a mental health centre. Guide only to a service, doctor, or booking steps. Do not diagnose or prescribe. Answer in ${input.language}, briefly. Never book on the user's behalf.\n\nCentre context:\n${input.context}\n\nUser question:\n${input.question}`,
                },
              ],
            },
          ],
          generationConfig: { temperature: 0.3, maxOutputTokens: 450 },
        }),
        signal: AbortSignal.timeout(12_000),
      },
    );

    if (!response.ok) throw new Error(`Gemini ${response.status}`);

    const data = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) throw new Error("Gemini empty response");
    return { text, provider: this.id };
  }
}
