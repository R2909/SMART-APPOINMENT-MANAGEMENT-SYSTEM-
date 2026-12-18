"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Bot, CalendarCheck, CalendarPlus, Send, Sparkles, UserRound, ShieldAlert } from "lucide-react";

import { askAssistantAction } from "@/app/_actions/ai";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  MAX_HISTORY_MESSAGE_CHARS,
  MAX_HISTORY_MESSAGES,
  MAX_MESSAGE_CHARS,
} from "@/lib/ai/policy";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

type Handoff = "book" | "appointments" | "both";

type Message = {
  role: "user" | "assistant";
  content: string;
  handoff?: Handoff;
  provider?: string;
};

export function ChatPanel() {
  const { t, tError } = useI18n();
  const greeting = t(
    "أهلًا بك في سكينة. أنا هنا لأساعدك في الوصول للخدمة أو الطبيب المناسب، وشرح خطوات الحجز. كيف أقدر أساعدك اليوم؟",
  );
  const suggestions = [
    t("أي خدمة تناسبني إذا كنت أشعر بقلق مستمر؟"),
    t("كيف أختار الطبيب المناسب؟"),
    t("ما الفرق بين الجلسة الحضورية وعن بعد؟"),
    t("كيف ألغي أو أعدل موعدي؟"),
  ];
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [limitReached, setLimitReached] = useState(false);
  const [isPending, startTransition] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);
  const renderedMessages: Message[] = [
    { role: "assistant", content: greeting },
    ...messages,
  ];
  const tooLong = input.length > MAX_MESSAGE_CHARS;

  function send(question: string) {
    const trimmed = question.trim();
    if (
      !trimmed ||
      trimmed.length > MAX_MESSAGE_CHARS ||
      isPending ||
      limitReached
    ) {
      return;
    }
    const history = renderedMessages
      .slice(-MAX_HISTORY_MESSAGES)
      .map(({ role, content }) => ({
        role,
        content: content.slice(0, MAX_HISTORY_MESSAGE_CHARS),
      }));
    setInput("");
    setMessages((current) => [...current, { role: "user", content: trimmed }]);
    startTransition(async () => {
      const result = await askAssistantAction({ message: trimmed, history });
      if (result.ok) {
        const { text, provider, handoff } = result.data;
        if (provider === "limit") setLimitReached(true);
        setMessages((current) => [
          ...current,
          { role: "assistant", content: text, provider, handoff },
        ]);
      } else {
        const validationMessage =
          result.error.fieldErrors?.message ?? result.error.message?.trim();
        setMessages((current) => [
          ...current,
          {
            role: "assistant",
            content: validationMessage
              ? tError(result.error.code, validationMessage)
              : t(
                  "تعذّر الوصول للمساعد حاليًا. جرّب مرة أخرى أو تصفح الأطباء.",
                ),
          },
        ]);
      }
      requestAnimationFrame(() =>
        endRef.current?.scrollIntoView({ behavior: "smooth" }),
      );
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <Card className="overflow-hidden">
        <div className="flex items-center gap-3 border-b border-border bg-muted/40 px-4 py-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Bot className="size-5" />
          </span>
          <div>
            <p className="text-sm font-bold">{t("مساعد سكينة")}</p>
            <p className="text-xs text-muted-foreground">
              {t("إرشاد للحجز · لا يقدم تشخيصًا")}
            </p>
          </div>
        </div>
        <CardContent
          role="log"
          aria-live="polite"
          aria-relevant="additions text"
          aria-label={t("مساعد سكينة")}
          className="flex h-[28rem] flex-col gap-4 overflow-y-auto p-4"
        >
          {renderedMessages.map((message, index) => (
            <div
              key={index}
              className={cn(
                "flex items-start gap-2.5",
                message.role === "user" && "flex-row-reverse",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full",
                  message.role === "assistant"
                    ? "bg-primary/10 text-primary"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {message.role === "assistant" ? (
                  <Bot className="size-4" />
                ) : (
                  <UserRound className="size-4" />
                )}
              </span>
              <div className="flex max-w-[82%] flex-col gap-2">
                <div
                  className={cn(
                    "rounded-2xl px-3.5 py-2.5 text-sm leading-7",
                    message.role === "assistant"
                      ? "bg-muted text-foreground"
                      : "bg-primary text-primary-foreground",
                  )}
                >
                  {message.content}
                </div>
                {message.role === "assistant" && message.handoff ? (
                  <div className="flex flex-wrap gap-2">
                    {message.handoff === "book" ||
                    message.handoff === "both" ? (
                      <Button asChild variant="outline" size="sm">
                        <Link href="/book">
                          <CalendarPlus className="size-3.5" aria-hidden="true" />
                          {t("احجز موعدًا")}
                        </Link>
                      </Button>
                    ) : null}
                    {message.handoff === "appointments" ||
                    message.handoff === "both" ? (
                      <Button asChild variant="outline" size="sm">
                        <Link href="/appointments">
                          <CalendarCheck className="size-3.5" aria-hidden="true" />
                          {t("مواعيدي")}
                        </Link>
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          ))}
          {isPending ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Bot className="size-4" />
              </span>
              {t("يكتب الآن...")}
            </div>
          ) : null}
          <div ref={endRef} />
        </CardContent>
        <div className="border-t border-border p-3">
          {limitReached ? (
            <p
              role="status"
              className="mb-2 rounded-lg bg-warning/10 px-3 py-2 text-xs font-medium leading-6 text-warning"
            >
              {t("6 أسئلة كحد أقصى لكل محادثة")}
            </p>
          ) : null}
          <div className="mb-2 flex flex-wrap gap-1.5">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => send(suggestion)}
                disabled={isPending || limitReached}
                className="rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
              >
                {suggestion}
              </button>
            ))}
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              send(input);
            }}
            className="flex items-end gap-2"
          >
            <Textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={t("اكتب سؤالك عن الحجز أو الخدمات...")}
              aria-label={t("اكتب سؤالك عن الحجز أو الخدمات...")}
              aria-invalid={tooLong || undefined}
              maxLength={MAX_MESSAGE_CHARS}
              className="min-h-11 resize-none"
              rows={1}
              disabled={limitReached}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  send(input);
                }
              }}
            />
            <Button
              type="submit"
              size="icon-lg"
              disabled={
                isPending || limitReached || tooLong || !input.trim()
              }
              aria-label={t("إرسال")}
            >
              <Send className="size-4" />
            </Button>
          </form>
        </div>
      </Card>
      <aside className="space-y-4">
        <Card>
          <CardContent className="space-y-2 pt-4 text-sm">
            <p className="flex items-center gap-2 font-semibold">
              <ShieldAlert className="size-4 text-warning" />
              {t("حدود المساعد")}
            </p>
            <p className="text-xs leading-6 text-muted-foreground">
              {t(
                "هذا مساعد إرشادي للحجز فقط، وليس تشخيصًا أو علاجًا طبيًا. في حال وجود خطر فوري، تواصل مع الطوارئ.",
              )}
            </p>
            <ul className="list-inside list-disc space-y-1 text-xs leading-6 text-muted-foreground">
              <li>{t("6 أسئلة كحد أقصى لكل محادثة")}</li>
              <li>{t("توجيه مباشر للحجز والمواعيد")}</li>
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-2 pt-4 text-sm">
            <p className="flex items-center gap-2 font-semibold">
              <Sparkles className="size-4 text-primary" />
              {t("ماذا يستطيع؟")}
            </p>
            <ul className="list-inside list-disc space-y-1 text-xs leading-6 text-muted-foreground">
              <li>{t("اقتراح خدمة أو تخصص مناسب.")}</li>
              <li>{t("شرح خطوات الحجز والإلغاء.")}</li>
              <li>{t("توجيهك للطبيب أو الأوقات المتاحة.")}</li>
              <li>{t("إظهار أرقام الطوارئ عند الحاجة.")}</li>
            </ul>
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}
