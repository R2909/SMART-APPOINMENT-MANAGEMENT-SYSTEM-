import "server-only";

import type { AIInput, AIProvider, AIReply } from "@/lib/ai/provider";

/**
 * Adapter: OpenAI Chat Completions API → AIProvider.
 *
 * The vendor request/response shape is private to this class. The rest of the
 * application only sees `AIInput` and `AIReply`.
 */
export class OpenAIAdapter implements AIProvider {
  readonly id = "openai";

  constructor(
    private readonly apiKey: string,
    private readonly model: string,
  ) {}

  async chat(input: AIInput): Promise<AIReply> {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        temperature: 0.3,
        max_tokens: 450,
        messages: [
          {
            role: "system",
            content: `You are a booking assistant at a mental health centre. Guide the user only to a service, doctor, or booking steps. Do not diagnose, prescribe medication, or set doses. If there is immediate danger, ask them to contact emergency services. Answer in ${input.language}, briefly and kindly. Never book an appointment on the user's behalf.`,
          },
          {
            role: "user",
            content: `Centre context:\n${input.context}\n\nUser question:\n${input.question}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(12_000),
    });

    if (!response.ok) throw new Error(`OpenAI ${response.status}`);

    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error("OpenAI empty response");
    return { text, provider: this.id };
  }
}
