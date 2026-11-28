import "server-only";

import { env } from "@/lib/config/env";
import type { AIProvider, AIReply } from "@/lib/ai/provider";
import { guardrailReply, redact } from "@/lib/ai/guardrails";
import { GeminiAdapter } from "@/lib/ai/adapters/gemini.adapter";
import { MockAdapter } from "@/lib/ai/adapters/mock.adapter";
import { OpenAIAdapter } from "@/lib/ai/adapters/openai.adapter";
import type { Locale } from "@/lib/i18n/config";
import {
  localizeDepartmentName,
  localizeDoctor,
  localizeService,
} from "@/lib/i18n/data";
import { translate } from "@/lib/i18n/messages";
import type { CatalogRepository } from "@/lib/repositories/ports";

function languageName(locale: Locale): string {
  if (locale === "ar") return "Arabic";
  if (locale === "tr") return "Turkish";
  return "English";
}

async function buildContext(
  locale: Locale,
  catalog: CatalogRepository,
): Promise<string> {
  const doctors = (await catalog.listDoctors())
    .slice(0, 6)
    .map((rawDoctor) => {
      const doctor = localizeDoctor(rawDoctor, locale);
      const department = localizeDepartmentName(
        rawDoctor.departmentId,
        locale,
      );
      const session = rawDoctor.sessionTypes.includes("online")
        ? translate(locale, "حضوري/عن بعد")
        : translate(locale, "حضوري");
      return `- ${doctor.name} (${doctor.title}) — ${department} — ${session}`;
    })
    .join("\n");

  const services = (await catalog.listServices())
    .map((rawService) => {
      const service = localizeService(rawService, locale);
      return `- ${service.name} (${rawService.durationMin} ${translate(locale, "دقيقة")})`;
    })
    .join("\n");

  return `${translate(locale, "الأطباء المتاحون:")}\n${doctors}\n\n${translate(locale, "الخدمات")}:\n${services}\n\n${translate(locale, "سياسة الإلغاء: حتى 24 ساعة قبل الموعد. الحجز يحتاج موافقة الإدارة.")}`;
}

function buildProviders(): AIProvider[] {
  const providers: AIProvider[] = [];
  if (env.OPENAI_API_KEY) {
    providers.push(new OpenAIAdapter(env.OPENAI_API_KEY, env.OPENAI_MODEL));
  }
  if (env.GEMINI_API_KEY) {
    providers.push(new GeminiAdapter(env.GEMINI_API_KEY, env.GEMINI_MODEL));
  }
  providers.push(new MockAdapter());
  return providers;
}

/**
 * Domain-facing assistant service.
 *
 * Guardrails run before any provider. Providers are tried in order and the
 * deterministic mock is the final fallback, so the assistant never takes the
 * booking page down when an external provider is unavailable.
 */
export async function askAssistant(
  question: string,
  locale: Locale,
  catalog: CatalogRepository,
): Promise<AIReply> {
  const cleaned = redact(question.trim()).slice(0, 1200);
  if (!cleaned) {
    return {
      text: translate(
        locale,
        "اكتب سؤالك حول الخدمة أو الطبيب أو خطوات الحجز.",
      ),
      provider: "guardrail",
    };
  }

  const blocked = guardrailReply(cleaned, locale);
  if (blocked) return blocked;

  const context = await buildContext(locale, catalog);
  const language = languageName(locale);
  const providers = buildProviders();

  for (const provider of providers) {
    try {
      return await provider.chat({
        question: cleaned,
        context,
        language,
        locale,
      });
    } catch (error) {
      console.error(`${provider.id} provider failed`, error);
    }
  }

  // The mock adapter is always last and never throws, so this is defensive.
  return {
    text: translate(
      locale,
      "المساعد غير متاح مؤقتًا. يمكنك تصفح الأطباء أو المتابعة إلى صفحة الحجز.",
    ),
    provider: "unavailable",
  };
}
