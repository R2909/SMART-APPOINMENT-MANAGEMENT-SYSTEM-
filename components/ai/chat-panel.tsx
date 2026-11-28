"use client";

import { useRef, useState, useTransition } from "react";
import { Bot, Send, Sparkles, UserRound, ShieldAlert } from "lucide-react";

import { askAssistantAction } from "@/app/_actions/ai";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

type Message = { role: "user" | "assistant"; content: string };

export function ChatPanel() {
  const { t } = useI18n();
  const suggestions = [
    t("أي خدمة تناسبني إذا كنت أشعر بقلق مستمر؟"),
    t("كيف أختار الطبيب المناسب؟"),
    t("ما الفرق بين الجلسة الحضورية وعن بعد؟"),
    t("كيف ألغي أو أعدل موعدي؟"),
  ];
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: t(
        "أهلًا بك في سكينة. أنا هنا لأساعدك في الوصول للخدمة أو الطبيب المناسب، وشرح خطوات الحجز. كيف أقدر أساعدك اليوم؟",
      ),
    },
  ]);
  const [input, setInput] = useState("");
  const [isPending, startTransition] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);

  function send(question: string) {
    const trimmed = question.trim();
    if (!trimmed || isPending) return;
    setInput("");
    setMessages((current) => [...current, { role: "user", content: trimmed }]);
    startTransition(async () => {
      const result = await askAssistantAction(trimmed);
      const reply = result.ok
        ? result.data.text
        : t("تعذّر الوصول للمساعد حاليًا. جرّب مرة أخرى أو تصفح الأطباء.");
      setMessages((current) => [
        ...current,
        { role: "assistant", content: reply },
      ]);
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
          <span className="ms-auto inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-1 text-[11px] font-semibold text-success">
            <span className="size-1.5 rounded-full bg-success" />
            {t("متصل")}
          </span>
        </div>
        <CardContent className="flex h-[28rem] flex-col gap-4 overflow-y-auto p-4">
          {messages.map((message, index) => (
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
              <div
                className={cn(
                  "max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm leading-7",
                  message.role === "assistant"
                    ? "bg-muted text-foreground"
                    : "bg-primary text-primary-foreground",
                )}
              >
                {message.content}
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
          <div className="mb-2 flex flex-wrap gap-1.5">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => send(suggestion)}
                className="rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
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
              className="min-h-11 resize-none"
              rows={1}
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
              disabled={isPending || !input.trim()}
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
