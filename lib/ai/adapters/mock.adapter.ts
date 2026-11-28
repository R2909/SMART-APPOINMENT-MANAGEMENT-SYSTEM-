import type { AIInput, AIProvider, AIReply } from "@/lib/ai/provider";
import { translate } from "@/lib/i18n/messages";

/**
 * Adapter: deterministic local provider used in tests and when no API key is
 * configured. It never performs network I/O and never mutates appointments.
 */
export class MockAdapter implements AIProvider {
  readonly id = "mock";

  async chat(input: AIInput): Promise<AIReply> {
    return { text: mockReply(input.question, input.locale), provider: this.id };
  }
}

function mockReply(question: string, locale: AIInput["locale"]): string {
  const q = question.toLowerCase();

  if (/قلق|توتر|هلع|anxiety|anxious|stress|kaygı|endişe|stres/.test(q)) {
    return translate(
      locale,
      "القلق والتوتر من أكثر الأسباب شيوعًا لطلب الدعم، وليس تشخيصًا بحد ذاته. أقترح البدء بخدمة «استشارة أولى» أو «علاج معرفي سلوكي». يمكنك الحجز من صفحة الأطباء، واختيار حضوري أو عن بعد.",
    );
  }
  if (/اكتئاب|مزاج|حزن|دافعية|depress|mood|sad|depresyon|üzgün/.test(q)) {
    return translate(
      locale,
      "إذا كان المزاج المنخفض يؤثر على يومك، فالبداية المناسبة غالبًا «استشارة أولى» مع مختص في الاكتئاب والمزاج. إن كانت لديك أفكار لإيذاء نفسك، فهذه حالة طوارئ — اتصل 997 أو 911 فورًا.",
    );
  }
  if (/طفل|مراهق|ابني|ابنتي|child|teen|adolescent|çocuk|ergen/.test(q)) {
    return translate(
      locale,
      "لدعم الطفل أو المراهق، أنصح بخدمة «تقييم نفسي شامل» أو «جلسة أسرية» مع أخصائي الأطفال. يمكن حضور ولي الأمر في الجلسة الأولى.",
    );
  }
  if (/إدمان|تعافي|انتكاس|addiction|recovery|relapse|bağımlılık|iyileşme|nüks/.test(q)) {
    return translate(
      locale,
      "دعم التعافي يبدأ عادة بجلسة تقييم ثم خطة متابعة. لدينا خدمة «دعم التعافي». يمكنك الحجز مباشرة، والخصوصية محفوظة.",
    );
  }
  if (/إلغاء|ألغي|تعديل|أعيد جدولة|cancel|reschedule|change|iptal|yeniden plan/.test(q)) {
    return translate(
      locale,
      "يمكنك إلغاء الموعد أو إعادة جدولته من صفحة «مواعيدي» حتى 24 ساعة قبل الموعد. بعد ذلك تواصل مع فريق الرعاية. إعادة الجدولة تعيد الطلب لحالة الانتظار حتى يوافق فريق الإدارة.",
    );
  }
  if (/حجز|كيف أحجز|موعد|book|appointment|randevu/.test(q)) {
    return translate(
      locale,
      "خطوات الحجز: 1) اختر الخدمة، 2) اختر الطبيب والوقت، 3) أدخل بياناتك، 4) راجع وأكد. بعد الإرسال يبقى الموعد «بانتظار الموافقة» حتى يراجعه فريق الإدارة. الخدمات المتاحة تظهر في صفحة الأطباء.",
    );
  }
  return translate(
    locale,
    "أستطيع مساعدتك في اختيار الخدمة أو الطبيب أو شرح خطوات الحجز والإلغاء. أخبرني بما تشعر به أو ما تحتاجه، مثل: قلق، اكتئاب، دعم أسري، أو دعم للأطفال. تذكّر أن هذا إرشاد للحجز وليس تشخيصًا طبيًا.",
  );
}
