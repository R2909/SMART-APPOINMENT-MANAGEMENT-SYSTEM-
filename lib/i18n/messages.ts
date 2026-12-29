import type { Locale } from "@/lib/i18n/config";

type Translation = { en: string; tr: string };

/**
 * Source strings are Arabic keys so components can be wrapped incrementally
 * without inventing a second identifier layer. Missing translations fall back
 * to the Arabic source.
 */
export const messages: Record<string, Translation> = {
  // Brand / chrome
  "سكينة": { en: "Sakina", tr: "Sakina" },
  "للصحة النفسية": { en: "Mental Health", tr: "Ruh Sağlığı" },
  "سكينة للصحة النفسية": {
    en: "Sakina Mental Health",
    tr: "Sakina Ruh Sağlığı",
  },
  "الرئيسية": { en: "Home", tr: "Ana Sayfa" },
  "الأطباء": { en: "Doctors", tr: "Doktorlar" },
  "المساعد الذكي": { en: "AI Assistant", tr: "Akıllı Asistan" },
  "مواعيدي": { en: "My Appointments", tr: "Randevularım" },
  "لوحة الطبيب": { en: "Doctor Dashboard", tr: "Doktor Paneli" },
  "لوحة الإدارة": { en: "Admin Dashboard", tr: "Yönetim Paneli" },
  "دخول": { en: "Log in", tr: "Giriş" },
  "خروج": { en: "Log out", tr: "Çıkış" },
  "تسجيل الدخول": { en: "Log in", tr: "Giriş yap" },
  "تسجيل الخروج": { en: "Log out", tr: "Çıkış yap" },
  "احجز الآن": { en: "Book now", tr: "Şimdi randevu al" },
  "احجز موعدًا": { en: "Book appointment", tr: "Randevu al" },
  "احجز موعدك الآن": {
    en: "Book your appointment now",
    tr: "Randevunuzu şimdi alın",
  },
  "احجز موعدك": { en: "Book your appointment", tr: "Randevunuzu alın" },
  "حجز جديد": { en: "New booking", tr: "Yeni randevu" },
  "حجز سريع": { en: "Quick booking", tr: "Hızlı randevu" },
  "حجز موعد": { en: "Book appointment", tr: "Randevu al" },
  "عرض الكل": { en: "View all", tr: "Tümünü gör" },
  "كل الأطباء": { en: "All doctors", tr: "Tüm doktorlar" },
  "الكل": { en: "All", tr: "Tümü" },
  "تنقّل سريع": { en: "Quick links", tr: "Hızlı bağlantılar" },
  "تواصل معنا": { en: "Contact us", tr: "Bize ulaşın" },
  "جميع الحقوق محفوظة.": {
    en: "All rights reserved.",
    tr: "Tüm hakları saklıdır.",
  },
  "صُمم بعناية للصحة النفسية · بيانات تجريبية": {
    en: "Thoughtfully designed for mental health · Demo data",
    tr: "Ruh sağlığı için özenle tasarlandı · Demo veriler",
  },
  "مساحة آمنة ودافئة لحجز مواعيد الرعاية النفسية. نرافقك بخطوات واضحة وبخصوصية تامة، دون وصمة ودون تعقيد.":
    {
      en: "A safe, warm space to book mental health care. Clear steps, complete privacy, no stigma and no complexity.",
      tr: "Ruh sağlığı randevusu için güvenli ve sıcak bir alan. Net adımlar, tam gizlilik; damgalama ve karmaşa yok.",
    },
  "هذا النظام عرض تجريبي ببيانات ثابتة، وليس سجلًا طبيًا.": {
    en: "This is a demo with static data, not a medical record.",
    tr: "Bu, statik verilerle bir demodur; tıbbi kayıt değildir.",
  },
  "الرياض، المملكة العربية السعودية": {
    en: "Riyadh, Saudi Arabia",
    tr: "Riyad, Suudi Arabistan",
  },
  "مبدّل الأدوار (تطوير فقط)": {
    en: "Role switcher (dev only)",
    tr: "Rol değiştirici (yalnızca geliştirme)",
  },
  "مريض": { en: "Patient", tr: "Hasta" },
  "طبيب": { en: "Doctor", tr: "Doktor" },
  "أدمن": { en: "Admin", tr: "Yönetici" },
  "القائمة": { en: "Menu", tr: "Menü" },
  "فتح القائمة": { en: "Open menu", tr: "Menüyü aç" },
  "زائر": { en: "Guest", tr: "Misafir" },
  "دخول كضيف": { en: "Guest session", tr: "Misafir oturumu" },

  // Language switcher
  "اللغة": { en: "Language", tr: "Dil" },

  // Status / session / gender
  "بانتظار الموافقة": { en: "Pending approval", tr: "Onay bekliyor" },
  "مؤكد": { en: "Confirmed", tr: "Onaylandı" },
  "مكتمل": { en: "Completed", tr: "Tamamlandı" },
  "ملغى": { en: "Cancelled", tr: "İptal edildi" },
  "لم يحضر": { en: "No show", tr: "Gelmedi" },
  "حضوري": { en: "In-person", tr: "Yüz yüze" },
  "عن بعد": { en: "Online", tr: "Çevrimiçi" },
  "دقيقة": { en: "min", tr: "dk" },
  "لا يهم": { en: "No preference", tr: "Fark etmez" },
  "معالجة": { en: "Female therapist", tr: "Kadın terapist" },
  "معالج": { en: "Male therapist", tr: "Erkek terapist" },
  "طبيبات": { en: "Female doctors", tr: "Kadın doktorlar" },
  "أطباء": { en: "Male doctors", tr: "Erkek doktorlar" },
  "تفضيل جنس المعالج (اختياري)": {
    en: "Therapist gender preference (optional)",
    tr: "Terapist cinsiyet tercihi (isteğe bağlı)",
  },
  "نوع الجلسة": { en: "Session type", tr: "Seans türü" },

  // Home
  "مساحة آمنة للرعاية النفسية": {
    en: "A safe space for mental health care",
    tr: "Ruh sağlığı için güvenli alan",
  },
  "ابدأ رحلتك نحو": {
    en: "Start your journey toward",
    tr: "Daha fazla huzura doğru",
  },
  "راحة أكبر": { en: "greater peace", tr: "yolculuğuna" },
  "بخطوة واضحة وهادئة.": {
    en: "with a clear, calm step.",
    tr: "net ve sakin bir adımla başla.",
  },
  "احجز مع أخصائي نفسي مناسب، حضوريًا أو عن بعد. أوقات واضحة، خصوصية تامة، وإمكانية الإلغاء حتى 24 ساعة قبل الموعد.":
    {
      en: "Book with the right mental health specialist, in person or online. Clear times, complete privacy, and cancellation up to 24 hours before the appointment.",
      tr: "Doğru ruh sağlığı uzmanıyla yüz yüze veya çevrimiçi randevu alın. Net saatler, tam gizlilik ve randevudan 24 saat öncesine kadar iptal.",
    },
  "تعرّف على الأطباء": {
    en: "Meet the doctors",
    tr: "Doktorları tanıyın",
  },
  "أخصائيين": { en: "Specialists", tr: "Uzmanlar" },
  "خدمات": { en: "Services", tr: "Hizmetler" },
  "يومًا متاحًا": { en: "days available", tr: "gün müsait" },
  "أقرب موعد متاح": {
    en: "Next available appointment",
    tr: "En yakın randevu",
  },
  "اليوم": { en: "Today", tr: "Bugün" },
  "متاح": { en: "Available", tr: "Müsait" },
  "استشارية الطب النفسي": {
    en: "Consultant Psychiatrist",
    tr: "Psikiyatri Uzmanı",
  },
  "تأكيد بعد مراجعة الإدارة · خصوصية تامة": {
    en: "Confirmed after admin review · Complete privacy",
    tr: "Yönetim onayı sonrası kesinleşir · Tam gizlilik",
  },
  "خدماتنا": { en: "Our services", tr: "Hizmetlerimiz" },
  "ابدأ من ما تحتاجه الآن": {
    en: "Start with what you need now",
    tr: "Şimdi ihtiyacın olandan başla",
  },
  "خدمات نفسية متنوعة، بمدة واضحة، ومسار حجز واحد بسيط.": {
    en: "Varied mental health services, clear durations, and one simple booking path.",
    tr: "Çeşitli ruh sağlığı hizmetleri, net süreler ve tek basit randevu yolu.",
  },
  "فريقنا": { en: "Our team", tr: "Ekibimiz" },
  "أخصائيون تختارهم بثقة": {
    en: "Specialists you choose with confidence",
    tr: "Güvenle seçeceğiniz uzmanlar",
  },
  "تعرّف على الطبيب، تخصصه، ولغاته قبل الحجز.": {
    en: "Get to know the doctor, specialty, and languages before booking.",
    tr: "Randevudan önce doktoru, uzmanlığını ve dillerini tanıyın.",
  },
  "كيف تعمل سكينة؟": { en: "How does Sakina work?", tr: "Sakina nasıl çalışır?" },
  "ثلاث خطوات، بلا تعقيد": {
    en: "Three steps, no complexity",
    tr: "Üç adım, karmaşa yok",
  },
  "صممنا الرحلة لتكون واضحة ومطمئنة من أول ضغطة حتى تأكيد الموعد.": {
    en: "We designed the journey to feel clear and reassuring from the first click to confirmation.",
    tr: "Yolculuğu ilk tıklamadan onaya kadar net ve güven verici olacak şekilde tasarladık.",
  },
  "اختر الخدمة": { en: "Choose a service", tr: "Hizmet seç" },
  "حدد ما يشغلك: قلق، اكتئاب، أسرة، أو دعم للأطفال.": {
    en: "Choose what concerns you: anxiety, depression, family, or child support.",
    tr: "Sizi meşgul edeni seçin: kaygı, depresyon, aile veya çocuk desteği.",
  },
  "اختر الطبيب والوقت": {
    en: "Choose doctor and time",
    tr: "Doktor ve saat seç",
  },
  "شاهد الأوقات المتاحة خلال 14 يومًا، حضوريًا أو عن بعد.": {
    en: "See available times over 14 days, in person or online.",
    tr: "14 gün içindeki müsait saatleri yüz yüze veya çevrimiçi görün.",
  },
  "احجز وانتظر التأكيد": {
    en: "Book and wait for confirmation",
    tr: "Randevu al ve onay bekle",
  },
  "نراجع طلبك ونؤكده، ثم تجد كل التفاصيل في مواعيدي.": {
    en: "We review and confirm your request, then all details appear in My Appointments.",
    tr: "Talebinizi inceler ve onaylarız; tüm ayrıntılar Randevularım'da görünür.",
  },
  "أخصائيون معتمدون": { en: "Licensed specialists", tr: "Yetkili uzmanlar" },
  "فريق مؤهل في الصحة النفسية.": {
    en: "A qualified mental health team.",
    tr: "Nitelikli bir ruh sağlığı ekibi.",
  },
  "خصوصية تامة": { en: "Complete privacy", tr: "Tam gizlilik" },
  "بياناتك لا تظهر إلا لمن يحتاجها.": {
    en: "Your data is visible only to those who need it.",
    tr: "Verileriniz yalnızca ihtiyacı olanlara görünür.",
  },
  "إلغاء حتى 24 ساعة": { en: "Cancel up to 24h", tr: "24 saate kadar iptal" },
  "مرونة تحترم وقتك ووقت الطبيب.": {
    en: "Flexibility that respects your time and the doctor's time.",
    tr: "Sizin ve doktorun zamanına saygı duyan esneklik.",
  },
  "حضوري أو عن بعد": { en: "In-person or online", tr: "Yüz yüze veya çevrimiçi" },
  "اختر ما يناسبك.": { en: "Choose what suits you.", tr: "Size uygun olanı seçin." },
  "أسئلة شائعة": { en: "FAQ", tr: "Sık sorulan sorular" },
  "كل ما تحتاج معرفته قبل الحجز": {
    en: "Everything you need to know before booking",
    tr: "Randevudan önce bilmeniz gereken her şey",
  },
  "إذا لم تجد إجابتك، جرّب المساعد الذكي أو تواصل مع فريق الرعاية.": {
    en: "If you can't find your answer, try the AI assistant or contact our care team.",
    tr: "Cevabınızı bulamazsanız akıllı asistanı deneyin veya bakım ekibimizle iletişime geçin.",
  },
  "هل الحجز مؤكد فورًا؟": {
    en: "Is booking confirmed instantly?",
    tr: "Randevu hemen onaylanır mı?",
  },
  "ندقق الطلب أولًا للتأكد من توفر الطبيب ومناسبة الخدمة، ثم يصبح الموعد مؤكدًا. سترى الحالة بوضوح في صفحة مواعيدي.":
    {
      en: "We first verify doctor availability and service fit, then the appointment becomes confirmed. You will see the status clearly in My Appointments.",
      tr: "Önce doktor müsaitliğini ve hizmet uygunluğunu kontrol ederiz, ardından randevu onaylanır. Durumu Randevularım sayfasında net görürsünüz.",
    },
  "هل يمكنني الحجز كضيف؟": {
    en: "Can I book as a guest?",
    tr: "Misafir olarak randevu alabilir miyim?",
  },
  "نعم. يمكنك المتابعة كضيف وحجز موعد برقم جوال وبريد. لاحقًا يمكنك إنشاء حساب لمتابعة مواعيدك بسهولة.":
    {
      en: "Yes. You can continue as a guest and book with a phone number and email. Later you can create an account to track appointments easily.",
      tr: "Evet. Misafir olarak devam edip telefon ve e-posta ile randevu alabilirsiniz. Daha sonra kolayca hesap oluşturabilirsiniz.",
    },
  "ما سياسة الإلغاء؟": { en: "What is the cancellation policy?", tr: "İptal politikası nedir?" },
  "يمكنك إلغاء الموعد حتى 24 ساعة قبل بدايته. بعد ذلك يمكنك التواصل مع فريق الرعاية لطلب المساعدة.":
    {
      en: "You can cancel up to 24 hours before the start. After that, contact the care team for help.",
      tr: "Başlangıçtan 24 saat öncesine kadar iptal edebilirsiniz. Sonrasında yardım için bakım ekibiyle iletişime geçin.",
    },
  "هل المساعد الذكي يقدم تشخيصًا؟": {
    en: "Does the AI assistant diagnose?",
    tr: "Akıllı asistan teşhis koyar mı?",
  },
  "لا. المساعد يساعدك في اختيار الخدمة أو الطبيب وشرح خطوات الحجز فقط. إذا ظهرت مؤشرات خطر، يعرض أرقام الطوارئ فورًا.":
    {
      en: "No. The assistant only helps choose a service or doctor and explains booking steps. If there are risk signs, it shows emergency numbers immediately.",
      tr: "Hayır. Asistan yalnızca hizmet veya doktor seçimine ve randevu adımlarına yardımcı olur. Risk işaretleri varsa acil numaraları hemen gösterir.",
    },
  "خطوة واحدة تفصلك": { en: "One step away", tr: "Bir adım kaldı" },
  "ابدأ اليوم بموعد يشبهك ويراعي خصوصيتك.": {
    en: "Start today with an appointment that fits you and respects your privacy.",
    tr: "Bugün size uygun ve gizliliğinize saygı duyan bir randevuyla başlayın.",
  },
  "الحجز يستغرق دقائق، والموافقة تتم بمراجعة فريق الإدارة.": {
    en: "Booking takes minutes; approval is reviewed by our admin team.",
    tr: "Randevu dakikalar sürer; onay yönetim ekibimiz tarafından incelenir.",
  },

  // Doctors
  "اختر من يناسبك": { en: "Choose who fits you", tr: "Size uygun olanı seçin" },
  "فريق الرعاية": { en: "Care team", tr: "Bakım ekibi" },
  "يمكنك التصفية حسب القسم أو نوع الجلسة أو اللغة أو تفضيل الجنس. جميع الأطباء مرخصون ومتاحون للحجز.":
    {
      en: "Filter by department, session type, language, or gender preference. All doctors are licensed and available to book.",
      tr: "Bölüm, seans türü, dil veya cinsiyet tercihine göre filtreleyin. Tüm doktorlar yetkili ve randevuya açıktır.",
    },
  "تصفية النتائج": { en: "Filter results", tr: "Sonuçları filtrele" },
  "لا يوجد أطباء بهذه التصفية": {
    en: "No doctors match these filters",
    tr: "Bu filtrelerle eşleşen doktor yok",
  },
  "جرّب إزالة بعض الفلاتر أو تصفح كل الأطباء.": {
    en: "Try removing some filters or browse all doctors.",
    tr: "Bazı filtreleri kaldırmayı deneyin veya tüm doktorları gezin.",
  },
  "يتحدث": { en: "Speaks", tr: "Konuştuğu diller" },
  "اللغات": { en: "Languages", tr: "Diller" },
  "خبرة {n} سنوات": { en: "{n} years experience", tr: "{n} yıl deneyim" },
  "احجز معه": { en: "Book", tr: "Randevu al" },
  "لا توجد أوقات قريبة": { en: "No nearby times", tr: "Yakın saat yok" },
  "تحقق من الأوقات": { en: "Check times", tr: "Saatleri kontrol et" },
  "الخدمات المتاحة": { en: "Available services", tr: "Mevcut hizmetler" },
  "أقرب الأوقات": { en: "Next available times", tr: "En yakın saatler" },
  "احجز مع {name}": { en: "Book with {name}", tr: "{name} ile randevu al" },
  "لا توجد أوقات متاحة خلال الأيام القادمة. جرّب طبيبًا آخر أو تواصل مع فريق الرعاية.":
    {
      en: "No times available in the coming days. Try another doctor or contact the care team.",
      tr: "Önümüzdeki günlerde müsait saat yok. Başka bir doktor deneyin veya bakım ekibiyle iletişime geçin.",
    },
  "خصوصية تامة. لا يظهر سبب الزيارة إلا للطبيب المعني، والإلغاء متاح حتى 24 ساعة قبل الموعد.":
    {
      en: "Complete privacy. The visit reason is visible only to the assigned doctor, and cancellation is available up to 24 hours before.",
      tr: "Tam gizlilik. Ziyaret nedeni yalnızca ilgili doktora görünür; iptal 24 saat öncesine kadar mümkündür.",
    },

  // Booking
  "احجز بخطوات واضحة": { en: "Book in clear steps", tr: "Net adımlarla randevu al" },
  "أربع خطوات فقط: الخدمة، الطبيب والوقت، بياناتك، ثم المراجعة. طلبك يبقى بانتظار موافقة الإدارة.":
    {
      en: "Just four steps: service, doctor and time, your details, then review. Your request stays pending admin approval.",
      tr: "Sadece dört adım: hizmet, doktor ve saat, bilgileriniz, sonra inceleme. Talebiniz yönetim onayı bekler.",
    },
  "حتى 14 يومًا": { en: "Up to 14 days", tr: "14 güne kadar" },
  "الخدمة": { en: "Service", tr: "Hizmet" },
  "الطبيب والوقت": { en: "Doctor & time", tr: "Doktor ve saat" },
  "بياناتك": { en: "Your details", tr: "Bilgileriniz" },
  "المراجعة": { en: "Review", tr: "İnceleme" },
  "أنت تتصفح كزائر": { en: "You are browsing as a guest", tr: "Misafir olarak geziyorsunuz" },
  "يمكنك المتابعة كضيف، أو تسجيل الدخول لحفظ مواعيدك في حسابك.": {
    en: "Continue as a guest, or log in to save appointments to your account.",
    tr: "Misafir olarak devam edin veya randevularınızı hesabınıza kaydetmek için giriş yapın.",
  },
  "متابعة كضيف": { en: "Continue as guest", tr: "Misafir olarak devam et" },
  "ما الذي تحتاجه؟": { en: "What do you need?", tr: "Neye ihtiyacınız var?" },
  "اختر الخدمة الأقرب لحالتك. لا تقلق، يمكنك تغييرها لاحقًا.": {
    en: "Choose the service closest to your situation. You can change it later.",
    tr: "Durumunuza en yakın hizmeti seçin. Daha sonra değiştirebilirsiniz.",
  },
  "الأوقات معروضة بتوقيت مكة المكرمة، مع توقيت تركيا بجانبها.": {
    en: "Times are shown in Mecca time, with Turkey time beside them.",
    tr: "Saatler Mekke saatine göre, yanında Türkiye saatiyle gösterilir.",
  },
  "اختر اليوم": { en: "Choose a day", tr: "Gün seç" },
  "الأوقات المتاحة": { en: "Available times", tr: "Müsait saatler" },
  "جاري تحميل الأوقات...": { en: "Loading times...", tr: "Saatler yükleniyor..." },
  "لا توجد أوقات لهذا اليوم. جرّب يومًا آخر أو طبيبًا آخر.": {
    en: "No times for this day. Try another day or doctor.",
    tr: "Bu gün için saat yok. Başka bir gün veya doktor deneyin.",
  },
  "محجوز": { en: "Booked", tr: "Dolu" },
  "فترة محجوبة": { en: "Blocked", tr: "Kapalı" },
  "قريب جدًا أو مضى وقته": { en: "Too soon or past", tr: "Çok yakın veya geçmiş" },
  "الاسم الكامل": { en: "Full name", tr: "Ad soyad" },
  "رقم الجوال": { en: "Mobile number", tr: "Cep telefonu" },
  "البريد الإلكتروني": { en: "Email", tr: "E-posta" },
  "سبب الزيارة (اختياري)": {
    en: "Visit reason (optional)",
    tr: "Ziyaret nedeni (isteğe bağlı)",
  },
  "يمكنك كتابة سطر مختصر يساعد الطبيب على التحضير.": {
    en: "Write a short note to help the doctor prepare.",
    tr: "Doktorun hazırlanmasına yardımcı olacak kısa bir not yazın.",
  },
  "لا يظهر في الإشعارات": { en: "Not shown in notifications", tr: "Bildirimlerde görünmez" },
  "أوافق على سياسة الخصوصية، وأعلم أن هذا طلب حجز يحتاج موافقة الإدارة، وأن البيانات في هذا العرض تجريبية.":
    {
      en: "I agree to the privacy policy, understand this request needs admin approval, and that this demo uses sample data.",
      tr: "Gizlilik politikasını kabul ediyorum; bu talebin yönetim onayı gerektirdiğini ve demoda örnek veriler kullanıldığını biliyorum.",
    },
  "راجع طلبك": { en: "Review your request", tr: "Talebinizi inceleyin" },
  "الاسم": { en: "Name", tr: "Ad" },
  "الجوال": { en: "Mobile", tr: "Telefon" },
  "البريد": { en: "Email", tr: "E-posta" },
  "سبب الزيارة": { en: "Visit reason", tr: "Ziyaret nedeni" },
  "بعد الإرسال يصبح الموعد «بانتظار الموافقة». يمكنك الإلغاء أو التعديل حتى 24 ساعة قبل الموعد.": {
    en: "After submission the appointment becomes “pending approval”. You can cancel or reschedule up to 24 hours before.",
    tr: "Gönderimden sonra randevu “onay bekliyor” olur. 24 saat öncesine kadar iptal veya yeniden planlama yapabilirsiniz.",
  },
  "ستحتاج للمتابعة كضيف أو تسجيل الدخول قبل التأكيد.": {
    en: "You need to continue as a guest or log in before confirming.",
    tr: "Onaylamadan önce misafir olarak devam etmeniz veya giriş yapmanız gerekir.",
  },
  "السابق": { en: "Back", tr: "Geri" },
  "التالي": { en: "Next", tr: "İleri" },
  "تأكيد طلب الحجز": { en: "Confirm booking request", tr: "Randevu talebini onayla" },
  "ملخص الحجز": { en: "Booking summary", tr: "Randevu özeti" },
  "لم تُحدد": { en: "Not selected", tr: "Seçilmedi" },
  "لم يُحدد": { en: "Not selected", tr: "Seçilmedi" },
  "خصوصية تامة وبيانات محدودة.": {
    en: "Complete privacy and minimal data.",
    tr: "Tam gizlilik ve minimum veri.",
  },
  "إلغاء مجاني حتى 24 ساعة قبل الموعد.": {
    en: "Free cancellation up to 24 hours before.",
    tr: "Randevudan 24 saat öncesine kadar ücretsiz iptal.",
  },
  "بتوقيت مكة": { en: "Mecca time", tr: "Mekke saati" },
  "+ توقيت تركيا بجانب كل وقت": {
    en: "+ Turkey time beside each slot",
    tr: "+ Her saat yanında Türkiye saati",
  },
  "تم استلام طلبك": { en: "Request received", tr: "Talebiniz alındı" },
  "موعدك الآن بانتظار موافقة فريق الإدارة. سنحدّث الحالة في صفحة مواعيدي، ويمكنك متابعة التفاصيل من هناك.": {
    en: "Your appointment is pending admin approval. We will update the status in My Appointments, where you can follow the details.",
    tr: "Randevunuz yönetim onayı bekliyor. Durumu Randevularım sayfasında güncelleyeceğiz; ayrıntıları oradan takip edebilirsiniz.",
  },
  "رقم الطلب": { en: "Request number", tr: "Talep numarası" },
  "الحالة: بانتظار الموافقة": { en: "Status: pending approval", tr: "Durum: onay bekliyor" },
  "تفاصيل الموعد": { en: "Appointment details", tr: "Randevu ayrıntıları" },

  // Auth
  "مرحبًا بعودتك": { en: "Welcome back", tr: "Tekrar hoş geldiniz" },
  "سجّل الدخول لإدارة مواعيدك، أو تابع كضيف.": {
    en: "Log in to manage your appointments, or continue as a guest.",
    tr: "Randevularınızı yönetmek için giriş yapın veya misafir olarak devam edin.",
  },
  "المتابعة كضيف": { en: "Continue as guest", tr: "Misafir olarak devam et" },
  "ليس لديك حساب؟": { en: "Don't have an account?", tr: "Hesabınız yok mu?" },
  "أنشئ حسابًا": { en: "Create an account", tr: "Hesap oluştur" },
  "حسابات تجريبية": { en: "Demo accounts", tr: "Demo hesaplar" },
  "كلمة المرور": { en: "Password", tr: "Şifre" },
  "إنشاء حساب": { en: "Create account", tr: "Hesap oluştur" },
  "إنشاء حساب جديد": { en: "Create a new account", tr: "Yeni hesap oluştur" },
  "دقيقة واحدة تفصلك عن حجز موعدك الأول.": {
    en: "One minute away from your first appointment.",
    tr: "İlk randevunuzdan bir dakika uzaktasınız.",
  },
  "لا نطلب تأكيد كلمة المرور عبر البريد. هذا حساب تجريبي ببيانات محلية، وليس حسابًا طبيًا حقيقيًا.": {
    en: "We do not ask for email password confirmation. This is a demo account with local data, not a real medical account.",
    tr: "E-posta ile şifre onayı istemiyoruz. Bu, yerel verilerle bir demo hesaptır; gerçek tıbbi hesap değildir.",
  },
  "بياناتك محفوظة محليًا في هذا العرض التجريبي، ولا تُرسل إلى أي خدمة خارجية.": {
    en: "Your data is stored locally in this demo and is not sent to any external service.",
    tr: "Verileriniz bu demoda yerel olarak saklanır ve harici bir hizmete gönderilmez.",
  },
  "لديك حساب بالفعل؟": { en: "Already have an account?", tr: "Zaten hesabınız var mı?" },
  "سجّل الدخول": { en: "Log in", tr: "Giriş yap" },
  "مساحتك الخاصة للرعاية النفسية.": {
    en: "Your private space for mental health care.",
    tr: "Ruh sağlığı bakımı için özel alanınız.",
  },
  "أنشئ حسابك بالبريد والاسم وكلمة المرور فقط. لا نطلب تأكيدًا عبر البريد.": {
    en: "Create your account with email, name, and password only. No email confirmation.",
    tr: "Hesabınızı yalnızca e-posta, ad ve şifre ile oluşturun. E-posta onayı istemiyoruz.",
  },
  "خطوة صغيرة نحو راحة أكبر.": {
    en: "A small step toward greater peace.",
    tr: "Daha fazla huzura küçük bir adım.",
  },
  "خصوصية تامة، وأوقات واضحة، وفريق يرافقك دون حكم.": {
    en: "Complete privacy, clear times, and a team that supports you without judgment.",
    tr: "Tam gizlilik, net saatler ve sizi yargılamadan destekleyen bir ekip.",
  },

  // Appointments
  "تابع طلباتك، واعرف حالة كل موعد بوضوح. يمكنك الإلغاء أو التعديل حتى 24 ساعة قبل الموعد.": {
    en: "Track your requests and see each appointment status clearly. You can cancel or reschedule up to 24 hours before.",
    tr: "Taleplerinizi takip edin ve her randevunun durumunu net görün. 24 saat öncesine kadar iptal veya yeniden planlama yapabilirsiniz.",
  },
  "القادمة": { en: "Upcoming", tr: "Yaklaşan" },
  "السابقة": { en: "Past", tr: "Geçmiş" },
  "لا توجد مواعيد قادمة": { en: "No upcoming appointments", tr: "Yaklaşan randevu yok" },
  "ابدأ بحجز موعد مع أحد أخصائيينا. الرحلة تستغرق دقائق.": {
    en: "Start by booking with one of our specialists. It takes minutes.",
    tr: "Uzmanlarımızdan biriyle randevu alarak başlayın. Dakikalar sürer.",
  },
  "لا توجد مواعيد سابقة": { en: "No past appointments", tr: "Geçmiş randevu yok" },
  "ستظهر هنا مواعيدك المكتملة أو الملغاة.": {
    en: "Your completed or cancelled appointments will appear here.",
    tr: "Tamamlanan veya iptal edilen randevularınız burada görünür.",
  },
  "التفاصيل": { en: "Details", tr: "Ayrıntılar" },
  "العودة للمواعيد": { en: "Back to appointments", tr: "Randevulara dön" },
  "التاريخ": { en: "Date", tr: "Tarih" },
  "الوقت": { en: "Time", tr: "Saat" },
  "سجل الموعد": { en: "Appointment history", tr: "Randevu geçmişi" },
  "لا توجد أحداث بعد.": { en: "No events yet.", tr: "Henüz olay yok." },
  "سياسة الإلغاء": { en: "Cancellation policy", tr: "İptal politikası" },
  "يمكنك الإلغاء أو إعادة الجدولة حتى 24 ساعة قبل بداية الموعد. الإدارة تستطيع تجاوز ذلك عند الحاجة.": {
    en: "You can cancel or reschedule up to 24 hours before the start. Admin can override when needed.",
    tr: "Başlangıçtan 24 saat öncesine kadar iptal veya yeniden planlama yapabilirsiniz. Yönetim gerektiğinde bunu aşabilir.",
  },
  "عرض تجريبي · بيانات محلية": { en: "Demo · Local data", tr: "Demo · Yerel veriler" },
  "إعادة جدولة": { en: "Reschedule", tr: "Yeniden planla" },
  "إلغاء الموعد": { en: "Cancel appointment", tr: "Randevuyu iptal et" },
  "سبب الإلغاء (اختياري)": {
    en: "Cancellation reason (optional)",
    tr: "İptal nedeni (isteğe bağlı)",
  },
  "تأكيد الإلغاء": { en: "Confirm cancellation", tr: "İptali onayla" },
  "اختر وقتًا جديدًا. سيعود الطلب لحالة الانتظار حتى توافق الإدارة.": {
    en: "Choose a new time. The request returns to pending until admin approval.",
    tr: "Yeni bir saat seçin. Talep yönetim onayına kadar beklemeye döner.",
  },
  "تأكيد إعادة الجدولة": {
    en: "Confirm reschedule",
    tr: "Yeniden planlamayı onayla",
  },
  "تم إلغاء الموعد": { en: "Appointment cancelled", tr: "Randevu iptal edildi" },
  "تم إرسال طلب إعادة الجدولة": {
    en: "Reschedule request sent",
    tr: "Yeniden planlama talebi gönderildi",
  },
  "اختر وقتًا جديدًا. سيبقى الموعد مؤكدًا بعد إعادة الجدولة.": {
    en: "Choose a new time. The appointment stays confirmed after rescheduling.",
    tr: "Yeni bir saat seçin. Randevu yeniden planlandıktan sonra onaylı kalır.",
  },
  "تمت إعادة جدولة الموعد": {
    en: "Appointment rescheduled",
    tr: "Randevu yeniden planlandı",
  },
  "إعادة جدولة الموعد": {
    en: "Reschedule appointment",
    tr: "Randevuyu yeniden planla",
  },
  "مثال: ظرف طارئ": {
    en: "e.g. an emergency",
    tr: "Örn. acil bir durum",
  },
  "سيتم تحرير الوقت للآخرين. يمكنك إضافة سبب اختياري.": {
    en: "The time will be released for others. You can add an optional reason.",
    tr: "Saat başkaları için açılacak. İsteğe bağlı bir neden ekleyebilirsiniz.",
  },
  "طلبك بانتظار موافقة فريق الإدارة. سنحدّث الحالة هنا.": {
    en: "Your request is pending admin approval. We will update the status here.",
    tr: "Talebiniz yönetim onayı bekliyor. Durumu burada güncelleyeceğiz.",
  },
  "سبب الزيارة (يظهر للطبيب فقط)": {
    en: "Visit reason (visible to the doctor only)",
    tr: "Ziyaret nedeni (yalnızca doktora görünür)",
  },
  "مرّت نافذة الإلغاء (24 ساعة). تواصل مع فريق الرعاية للمساعدة.": {
    en: "The 24-hour cancellation window has passed. Contact the care team for help.",
    tr: "24 saatlik iptal süresi geçti. Yardım için bakım ekibiyle iletişime geçin.",
  },
  "هذا الموعد مغلق للتعديل لأنه": {
    en: "This appointment is closed for changes because it is",
    tr: "Bu randevu düzenlemeye kapalı çünkü",
  },

  // Patient account
  "حسابي": { en: "My account", tr: "Hesabım" },
  "بيانات حسابك ومواعيدك في مكان واحد.": {
    en: "Your account details and appointments in one place.",
    tr: "Hesap bilgileriniz ve randevularınız tek yerde.",
  },
  "الملف الشخصي": { en: "Profile", tr: "Profil" },
  "لغة الواجهة": { en: "Interface language", tr: "Arayüz dili" },
  "ملخص المواعيد": { en: "Appointment summary", tr: "Randevu özeti" },
  "إجمالي المواعيد": { en: "Total appointments", tr: "Toplam randevu" },
  "مواعيدك القادمة": {
    en: "Your upcoming appointments",
    tr: "Yaklaşan randevularınız",
  },
  "تعديل بيانات الحساب غير متاح بعد. تواصل مع فريق الرعاية لتحديث اسمك أو بريدك.": {
    en: "Editing account details is not available yet. Contact the care team to update your name or email.",
    tr: "Hesap bilgilerini düzenlemek henüz mümkün değil. Adınızı veya e-postanızı güncellemek için bakım ekibiyle iletişime geçin.",
  },
  "الجلسة الحالية جلسة زائر؛ المواعيد المحفوظة هنا لا ترتبط بحساب دائم.": {
    en: "This session is a guest session; appointments saved here are not tied to a permanent account.",
    tr: "Bu oturum misafir oturumudur; burada kaydedilen randevular kalıcı bir hesaba bağlı değildir.",
  },
  "لا توجد مواعيد بعد": { en: "No appointments yet", tr: "Henüz randevu yok" },
  "احجز موعدك الأول وستجد هنا ملخصًا لكل ما يخصك.": {
    en: "Book your first appointment and your summary will appear here.",
    tr: "İlk randevunuzu alın; özetiniz burada görünecek.",
  },
  "تعذّر تحميل حسابك": {
    en: "We could not load your account",
    tr: "Hesabınız yüklenemedi",
  },
  "جرّب تحديث الصفحة. بياناتك لم تتغير.": {
    en: "Try refreshing the page. Your data has not changed.",
    tr: "Sayfayı yenilemeyi deneyin. Verileriniz değişmedi.",
  },

  // Patient notification inbox (#26)
  "إشعاراتي": { en: "My notifications", tr: "Bildirimlerim" },
  "سجلّ الإشعارات المرسلة إلى بريدك أو هاتفك وتنبيهاتك داخل التطبيق.": {
    en: "History of the notifications sent to your email or phone and your in-app alerts.",
    tr: "E-postanıza veya telefonunuza gönderilen bildirimlerin ve uygulama içi uyarılarınızın geçmişi.",
  },
  "لا توجد إشعارات بعد": {
    en: "No notifications yet",
    tr: "Henüz bildirim yok",
  },
  "ستظهر هنا الإشعارات المرتبطة بمواعيدك وحالة إرسالها.": {
    en: "Notifications about your appointments and their delivery status will appear here.",
    tr: "Randevularınızla ilgili bildirimler ve gönderim durumları burada görünecek.",
  },
  "العودة إلى حسابي": { en: "Back to my account", tr: "Hesabıma dön" },
  "تعذّر الإرسال": { en: "Could not be sent", tr: "Gönderilemedi" },
  "لم يُرسل": { en: "Not sent", tr: "Gönderilmedi" },
  "التنقل بين صفحات الإشعارات": {
    en: "Notification pages",
    tr: "Bildirim sayfaları",
  },

  // Assistant
  "مساعد سكينة": { en: "Sakina Assistant", tr: "Sakina Asistanı" },
  "إرشاد للحجز · لا يقدم تشخيصًا": {
    en: "Booking guidance · No diagnosis",
    tr: "Randevu rehberi · Teşhis koymaz",
  },
  "متصل": { en: "Online", tr: "Çevrimiçi" },
  "أهلًا بك في سكينة. أنا هنا لأساعدك في الوصول للخدمة أو الطبيب المناسب، وشرح خطوات الحجز. كيف أقدر أساعدك اليوم؟": {
    en: "Welcome to Sakina. I can help you find the right service or doctor and explain booking steps. How can I help today?",
    tr: "Sakina'ya hoş geldiniz. Doğru hizmeti veya doktoru bulmanıza ve randevu adımlarını açıklamaya yardımcı olabilirim. Bugün nasıl yardımcı olabilirim?",
  },
  "تعذّر الوصول للمساعد حاليًا. جرّب مرة أخرى أو تصفح الأطباء.": {
    en: "The assistant is unavailable right now. Try again or browse doctors.",
    tr: "Asistana şu anda ulaşılamıyor. Tekrar deneyin veya doktorlara göz atın.",
  },
  "اكتب سؤالك عن الحجز أو الخدمات...": {
    en: "Ask about booking or services...",
    tr: "Randevu veya hizmetler hakkında sorun...",
  },
  "إرسال": { en: "Send", tr: "Gönder" },
  "يكتب الآن...": { en: "Typing...", tr: "Yazıyor..." },
  "أي خدمة تناسبني إذا كنت أشعر بقلق مستمر؟": {
    en: "Which service fits persistent anxiety?",
    tr: "Sürekli kaygı için hangi hizmet uygun?",
  },
  "كيف أختار الطبيب المناسب؟": {
    en: "How do I choose the right doctor?",
    tr: "Doğru doktoru nasıl seçerim?",
  },
  "ما الفرق بين الجلسة الحضورية وعن بعد؟": {
    en: "What is the difference between in-person and online?",
    tr: "Yüz yüze ve çevrimiçi seans arasındaki fark nedir?",
  },
  "كيف ألغي أو أعدل موعدي؟": {
    en: "How do I cancel or change my appointment?",
    tr: "Randevumu nasıl iptal ederim veya değiştiririm?",
  },
  "حدود المساعد": { en: "Assistant limits", tr: "Asistan sınırları" },
  "هذا مساعد إرشادي للحجز فقط، وليس تشخيصًا أو علاجًا طبيًا. في حال وجود خطر فوري، تواصل مع الطوارئ.": {
    en: "This is a booking guidance assistant only, not diagnosis or medical treatment. If there is immediate danger, contact emergency services.",
    tr: "Bu yalnızca randevu rehberi asistanıdır; teşhis veya tıbbi tedavi değildir. Acil tehlike varsa acil servisle iletişime geçin.",
  },
  "ماذا يستطيع؟": { en: "What can it do?", tr: "Neler yapabilir?" },
  "اقتراح خدمة أو تخصص مناسب.": {
    en: "Suggest a suitable service or specialty.",
    tr: "Uygun hizmet veya uzmanlık önerir.",
  },
  "شرح خطوات الحجز والإلغاء.": {
    en: "Explain booking and cancellation steps.",
    tr: "Randevu ve iptal adımlarını açıklar.",
  },
  "توجيهك للطبيب أو الأوقات المتاحة.": {
    en: "Guide you to a doctor or available times.",
    tr: "Sizi doktora veya müsait saatlere yönlendirir.",
  },
  "إظهار أرقام الطوارئ عند الحاجة.": {
    en: "Show emergency numbers when needed.",
    tr: "Gerektiğinde acil numaraları gösterir.",
  },

  // Doctor dashboard
  "مساحة الطبيب": { en: "Doctor space", tr: "Doktor alanı" },
  "مرحبًا، {name}": { en: "Welcome, {name}", tr: "Hoş geldiniz, {name}" },
  "مواعيدك اليوم، وحالة كل موعد في مكان واحد.": {
    en: "Your appointments today, and every status in one place.",
    tr: "Bugünkü randevularınız ve her durum tek yerde.",
  },
  "كل المواعيد": { en: "All appointments", tr: "Tüm randevular" },
  "مواعيد اليوم": { en: "Today's appointments", tr: "Bugünkü randevular" },
  "قادمة": { en: "Upcoming", tr: "Yaklaşan" },
  "مراجعون": { en: "Patients", tr: "Hastalar" },
  "جدول اليوم": { en: "Today's schedule", tr: "Bugünün programı" },
  "لا توجد مواعيد اليوم.": { en: "No appointments today.", tr: "Bugün randevu yok." },
  "إكمال": { en: "Complete", tr: "Tamamla" },
  "تم إكمال الموعد": { en: "Appointment completed", tr: "Randevu tamamlandı" },
  "تم تسجيل عدم الحضور": { en: "No-show recorded", tr: "Gelmedi olarak kaydedildi" },
  "أوقات العمل": { en: "Working hours", tr: "Çalışma saatleri" },
  "التوفر": { en: "Availability", tr: "Müsaitlik" },
  "عرض لقواعد التوفّر الحالية. التعديل الكامل متاح للإدارة في هذا الإصدار.": {
    en: "A view of current availability rules. Full editing is available to admin in this release.",
    tr: "Mevcut müsaitlik kurallarının görünümü. Bu sürümde tam düzenleme yöneticide.",
  },
  "القاعدة الأسبوعية": { en: "Weekly rule", tr: "Haftalık kural" },
  "الاستثناءات": { en: "Exceptions", tr: "İstisnalar" },
  "لا توجد قواعد بعد.": { en: "No rules yet.", tr: "Henüz kural yok." },
  "لا توجد إجازات أو فترات محجوبة.": {
    en: "No time off or blocked periods.",
    tr: "İzin veya kapalı dönem yok.",
  },

  // Admin
  "تشغيل المركز": { en: "Clinic operations", tr: "Klinik operasyonları" },
  "نظرة عامة": { en: "Overview", tr: "Genel bakış" },
  "راقب الطلبات المعلّقة، مواعيد اليوم، وحالة التشغيل.": {
    en: "Monitor pending requests, today's appointments, and operations.",
    tr: "Bekleyen talepleri, bugünkü randevuları ve operasyonu izleyin.",
  },
  "المواعيد": { en: "Appointments", tr: "Randevular" },
  "الخدمات": { en: "Services", tr: "Hizmetler" },
  "صندوق الصادر": { en: "Outbox", tr: "Giden kutusu" },
  "المستخدمون": { en: "Users", tr: "Kullanıcılar" },
  "مؤكدة": { en: "Confirmed", tr: "Onaylanmış" },
  "ملغاة": { en: "Cancelled", tr: "İptal edilmiş" },
  "أطباء نشطون": { en: "Active doctors", tr: "Aktif doktorlar" },
  "خدمات نشطة": { en: "Active services", tr: "Aktif hizmetler" },
  "رسائل صادرة": { en: "Outbox messages", tr: "Giden mesajlar" },
  "مكتملة": { en: "Completed", tr: "Tamamlanmış" },
  "طلبات بانتظار الموافقة": {
    en: "Requests pending approval",
    tr: "Onay bekleyen talepler",
  },
  "لا توجد طلبات معلّقة. كل شيء تحت السيطرة.": {
    en: "No pending requests. Everything is under control.",
    tr: "Bekleyen talep yok. Her şey kontrol altında.",
  },
  "تأكيد": { en: "Approve", tr: "Onayla" },
  "رفض": { en: "Reject", tr: "Reddet" },
  "تم تأكيد الموعد": { en: "Appointment confirmed", tr: "Randevu onaylandı" },
  "تم رفض الطلب": { en: "Request rejected", tr: "Talep reddedildi" },
  "إلغاء إداري": { en: "Admin cancel", tr: "Yönetici iptali" },
  "رفض طلب الموعد": { en: "Reject appointment request", tr: "Randevu talebini reddet" },
  "اكتب سببًا مختصرًا (اختياري) لتوضيح القرار.": {
    en: "Write a short optional reason for the decision.",
    tr: "Karar için kısa ve isteğe bağlı bir neden yazın.",
  },
  "تأكيد الرفض": { en: "Confirm rejection", tr: "Reddi onayla" },
  "اعتماد الكل": { en: "Approve all", tr: "Tümünü onayla" },
  "رفض الكل": { en: "Reject all", tr: "Tümünü reddet" },
  "تأكيد اعتماد الطلبات المعلقة": {
    en: "Confirm approving pending requests",
    tr: "Bekleyen talepleri onaylamayı doğrula",
  },
  "تأكيد رفض الطلبات المعلقة": {
    en: "Confirm rejecting pending requests",
    tr: "Bekleyen talepleri reddetmeyi doğrula",
  },
  "سيتم اعتماد {n} طلبًا معلقًا.": {
    en: "{n} pending request(s) will be approved.",
    tr: "{n} bekleyen talep onaylanacak.",
  },
  "سيتم رفض {n} طلبًا معلقًا.": {
    en: "{n} pending request(s) will be rejected.",
    tr: "{n} bekleyen talep reddedilecek.",
  },
  "تم تنفيذ الإجراء": { en: "Action completed", tr: "İşlem tamamlandı" },
  "تم اعتماد {ok} وفشل {failed}.": {
    en: "Approved {ok}, failed {failed}.",
    tr: "{ok} onaylandı, {failed} başarısız.",
  },
  "تم رفض {ok} وفشل {failed}.": {
    en: "Rejected {ok}, failed {failed}.",
    tr: "{ok} reddedildi, {failed} başarısız.",
  },
  "إلغاء": { en: "Cancel", tr: "İptal" },
  "التقارير": { en: "Reports", tr: "Raporlar" },
  "تقرير المواعيد": { en: "Appointments report", tr: "Randevu raporu" },
  "تقرير صندوق الصادر": {
    en: "Outbox report",
    tr: "Giden kutusu raporu",
  },
  "تقرير الكتالوج": { en: "Catalog report", tr: "Katalog raporu" },
  "يصدّر شجرة الكتالوج (الأقسام ← الأطباء ← الخدمات) مع ملخّص مجمّع لكل عقدة بصيغة CSV.":
    {
      en: "Exports the catalog tree (departments ← doctors ← services) with a composite summary for each node as CSV.",
      tr: "Katalog ağacını (bölümler ← doktorlar ← hizmetler) her düğüm için bileşik özetle birlikte CSV olarak dışa aktarır.",
    },
  "نزّل تقارير CSV للمواعيد وصندوق الصادر ضمن نطاق تاريخي، وتقرير الكتالوج الكامل. متاحة للإدارة فقط.":
    {
      en: "Download CSV reports for appointments and outbox within a date range, and the full catalog report. Admin only.",
      tr: "Randevular ve giden kutusu için tarih aralığında, ayrıca katalog raporunun tamamını CSV olarak indirin. Yalnızca yöneticiler.",
    },
  "تصدير المواعيد ضمن نطاق التاريخ المحدد بصيغة CSV.": {
    en: "Export appointments within the selected date range as CSV.",
    tr: "Randevuları seçilen tarih aralığında CSV olarak dışa aktarın.",
  },
  "تصدير الإشعارات الصادرة ضمن نطاق التاريخ المحدد بصيغة CSV.": {
    en: "Export outbox notifications within the selected date range as CSV.",
    tr: "Giden kutusu bildirimlerini seçilen tarih aralığında CSV olarak dışa aktarın.",
  },
  "من تاريخ": { en: "From date", tr: "Başlangıç tarihi" },
  "إلى تاريخ": { en: "To date", tr: "Bitiş tarihi" },
  "تنزيل CSV": { en: "Download CSV", tr: "CSV indir" },
  "يسري النطاق الزمني على تقريري المواعيد وصندوق الصادر فقط، ويشمل تاريخي البداية والنهاية (شاملًا) بتوقيت المركز؛ إن تُرك الحقلان فارغين يُستخدم آخر 30 يومًا. يُصدَّر تقرير الكتالوج دائمًا كلقطة حالية للشجرة. ملفات CSV بترميز UTF-8 ومتاحة للإدارة فقط.":
    {
      en: "The date range applies to the appointments and outbox reports only, and includes both the start and end dates (inclusive) in clinic time; leave both fields empty to use the last 30 days. The catalog report is always exported as a current snapshot of the tree. CSV files are UTF-8 encoded and available to admins only.",
      tr: "Tarih aralığı yalnızca randevu ve giden kutusu raporları için geçerlidir ve klinik saat dilimine göre başlangıç ve bitiş tarihlerini (dahil) kapsar; iki alanı da boş bırakırsanız son 30 gün kullanılır. Katalog raporu her zaman ağacın güncel anlık görüntüsü olarak dışa aktarılır. CSV dosyaları UTF-8 kodludur ve yalnızca yöneticilere açıktır.",
    },
  "تفاصيل": { en: "Details", tr: "Ayrıntılar" },
  "إدارة المواعيد": { en: "Manage appointments", tr: "Randevuları yönet" },
  "راجع الطلبات، وافق أو ارفض، وتابع حالة كل موعد.": {
    en: "Review requests, approve or reject, and track each appointment.",
    tr: "Talepleri inceleyin, onaylayın veya reddedin ve her randevuyu takip edin.",
  },
  "إدارة الأطباء": { en: "Manage doctors", tr: "Doktorları yönet" },
  "الفريق": { en: "Team", tr: "Ekip" },
  "فعّل أو عطّل الأطباء. التعطيل يمنع ظهورهم للحجز الجديد.": {
    en: "Enable or disable doctors. Disabling hides them from new bookings.",
    tr: "Doktorları etkinleştirin veya devre dışı bırakın. Devre dışı bırakma yeni randevularda görünmelerini engeller.",
  },
  "نشط": { en: "Active", tr: "Aktif" },
  "معطّل": { en: "Disabled", tr: "Devre dışı" },
  "تفعيل": { en: "Enable", tr: "Etkinleştir" },
  "تعطيل": { en: "Disable", tr: "Devre dışı bırak" },
  "تم التفعيل": { en: "Enabled", tr: "Etkinleştirildi" },
  "تم التعطيل": { en: "Disabled", tr: "Devre dışı bırakıldı" },
  "إدارة الخدمات": { en: "Manage services", tr: "Hizmetleri yönet" },
  "الكتالوج": { en: "Catalog", tr: "Katalog" },
  "تحكم في الخدمات المتاحة ومدة كل جلسة.": {
    en: "Control available services and each session duration.",
    tr: "Mevcut hizmetleri ve her seans süresini yönetin.",
  },
  "نشطة": { en: "Active", tr: "Aktif" },
  "معطّلة": { en: "Disabled", tr: "Devre dışı" },
  "المدة: {n} دقيقة": { en: "Duration: {n} min", tr: "Süre: {n} dk" },
  "الإشعارات": { en: "Notifications", tr: "Bildirimler" },
  "محاكاة لإشعارات البريد والرسائل. لا تُرسل رسائل حقيقية في هذا العرض.": {
    en: "A simulation of email and SMS notifications. No real messages are sent in this demo.",
    tr: "E-posta ve SMS bildirimlerinin simülasyonu. Bu demoda gerçek mesaj gönderilmez.",
  },
  "لا توجد إشعارات بعد. ستظهر هنا عند حجز أو تأكيد أو إلغاء موعد.": {
    en: "No notifications yet. They appear here when an appointment is booked, confirmed, or cancelled.",
    tr: "Henüz bildirim yok. Randevu alındığında, onaylandığında veya iptal edildiğinde burada görünür.",
  },
  "أُرسل": { en: "Sent", tr: "Gönderildi" },
  "فشل": { en: "Failed", tr: "Başarısız" },
  "الوصول": { en: "Access", tr: "Erişim" },
  "حسابات تجريبية محلية. لا كلمات مرور ولا بيانات حساسة معروضة.": {
    en: "Local demo accounts. No passwords or sensitive data are shown.",
    tr: "Yerel demo hesaplar. Şifre veya hassas veri gösterilmez.",
  },
  "الدور": { en: "Role", tr: "Rol" },
  "أُنشئ": { en: "Created", tr: "Oluşturuldu" },
  "إدارة": { en: "Admin", tr: "Yönetim" },

  // Errors / empty / not found
  "الصفحة غير موجودة": { en: "Page not found", tr: "Sayfa bulunamadı" },
  "ربما تغيّر الرابط أو أن الصفحة لم تُنشأ بعد. يمكنك العودة للرئيسية أو تصفح الأطباء.": {
    en: "The link may have changed or the page was not created yet. Return home or browse doctors.",
    tr: "Bağlantı değişmiş veya sayfa henüz oluşturulmamış olabilir. Ana sayfaya dönün veya doktorlara göz atın.",
  },
  "العودة للرئيسية": { en: "Back to home", tr: "Ana sayfaya dön" },
  "تصفح الأطباء": { en: "Browse doctors", tr: "Doktorlara göz at" },
  "حدث خطأ غير متوقع": { en: "Something went wrong", tr: "Beklenmeyen bir hata oluştu" },
  "نعتذر عن ذلك. جرّب إعادة المحاولة، وإذا استمرت المشكلة تواصل مع فريق الرعاية.": {
    en: "We are sorry. Try again, and if the issue persists contact the care team.",
    tr: "Özür dileriz. Tekrar deneyin; sorun devam ederse bakım ekibiyle iletişime geçin.",
  },
  "إعادة المحاولة": { en: "Try again", tr: "Tekrar dene" },
  "جاري التحميل...": { en: "Loading...", tr: "Yükleniyor..." },
  // Admin / doctor misc
  "إجراءات": { en: "Actions", tr: "İşlemler" },
  "إرشاد ذكي": { en: "Smart guidance", tr: "Akıllı rehberlik" },
  "إنشاء الحساب": { en: "Create account", tr: "Hesap oluştur" },
  "اسأل عن الخدمات أو خطوات الحجز. المساعد يرشدك فقط، ولا يقدم تشخيصًا أو علاجًا.": {
    en: "Ask about services or booking steps. The assistant only guides and does not diagnose or treat.",
    tr: "Hizmetler veya randevu adımları hakkında sorun. Asistan yalnızca rehberlik eder; teşhis veya tedavi sunmaz.",
  },
  "استثناء": { en: "Exception", tr: "İstisna" },
  "اجتماع فريق": { en: "Team meeting", tr: "Ekip toplantısı" },
  "إجازة": { en: "Time off", tr: "İzin" },
  "الجلسة": { en: "Session", tr: "Seans" },
  "الحالة": { en: "Status", tr: "Durum" },
  "الطبيب": { en: "Doctor", tr: "Doktor" },
  "المريض": { en: "Patient", tr: "Hasta" },
  "حضوري/عن بعد": { en: "In-person / online", tr: "Yüz yüze / çevrimiçi" },
  "راجع المواعيد القادمة والسابقة، وأكمل أو سجّل عدم الحضور.": {
    en: "Review upcoming and past appointments, complete them, or record a no-show.",
    tr: "Yaklaşan ve geçmiş randevuları inceleyin, tamamlayın veya gelmedi kaydı yapın.",
  },
  "سجل المواعيد": { en: "Appointment history", tr: "Randevu geçmişi" },
  "كل مواعيدي": { en: "All my appointments", tr: "Tüm randevularım" },
  "لا توجد مواعيد بعد.": { en: "No appointments yet.", tr: "Henüz randevu yok." },
  "لا توجد مواعيد.": { en: "No appointments.", tr: "Randevu yok." },
  "لا مواعيد اليوم.": { en: "No appointments today.", tr: "Bugün randevu yok." },
  "لوحة اليوم": { en: "Today's dashboard", tr: "Bugünün paneli" },
  "مثال: تعارض في جدول الطبيب": {
    en: "e.g. a conflict in the doctor's schedule",
    tr: "Örn. doktor programında çakışma",
  },
  "مساحتك": { en: "Your space", tr: "Alanınız" },
  "مغلق": { en: "Closed", tr: "Kapalı" },
  "نطلب الحد الأدنى من البيانات. سبب الزيارة اختياري ويظهر للطبيب فقط.": {
    en: "We ask for the minimum data. The visit reason is optional and visible only to the doctor.",
    tr: "Minimum veri istiyoruz. Ziyaret nedeni isteğe bağlıdır ve yalnızca doktora görünür.",
  },
  "هذا الحساب غير مرتبط بملف طبيب. تواصل مع الإدارة.": {
    en: "This account is not linked to a doctor profile. Contact admin.",
    tr: "Bu hesap bir doktor profiline bağlı değil. Yöneticiyle iletişime geçin.",
  },

  // AI assistant
  "أشعر بالقلق مما ذكرته. سلامتك أهم من أي حجز الآن. إذا كنت في خطر فوري، اتصل بالطوارئ 997 أو 911، أو توجه لأقرب قسم طوارئ. يمكنك أيضًا التواصل مع الخط الوطني للصحة النفسية 937. لن أستمر في الإرشاد حول الحجز في هذه الحالة.": {
    en: "I am concerned by what you shared. Your safety matters more than any booking right now. If you are in immediate danger, call emergency services at 997 or 911, or go to the nearest emergency department. You can also contact the national mental health line at 937. I will not continue booking guidance in this situation.",
    tr: "Paylaştığınız şey beni endişelendirdi. Şu anda güvenliğiniz herhangi bir randevudan daha önemli. Acil tehlike altındaysanız 997 veya 911'i arayın ya da en yakın acil servise gidin. Ulusal ruh sağlığı hattı 937 ile de iletişime geçebilirsiniz. Bu durumda randevu rehberliğine devam etmeyeceğim.",
  },
  "لا أستطيع تقديم تشخيص أو وصف دواء أو تحديد جرعة؛ هذا خارج دوري. أستطيع مساعدتك في اختيار الخدمة أو الطبيب المناسب لحجز موعد مع مختص. إذا كان لديك سؤال طبي عاجل، تواصل مع طبيبك أو الطوارئ.": {
    en: "I cannot provide a diagnosis, prescribe medication, or set a dose; that is outside my role. I can help you choose a service or doctor and book with a specialist. If you have an urgent medical question, contact your doctor or emergency services.",
    tr: "Teşhis koyamaz, ilaç reçete edemez veya doz belirleyemem; bu rolümün dışında. Hizmet veya doktor seçmenize ve bir uzmandan randevu almanıza yardımcı olabilirim. Acil bir tıbbi sorunuz varsa doktorunuzla veya acil servisle iletişime geçin.",
  },
  "اكتب سؤالك حول الخدمة أو الطبيب أو خطوات الحجز.": {
    en: "Write your question about the service, doctor, or booking steps.",
    tr: "Hizmet, doktor veya randevu adımları hakkında sorunuzu yazın.",
  },
  "الأطباء المتاحون:": {
    en: "Available doctors:",
    tr: "Mevcut doktorlar:",
  },
  "سياسة الإلغاء: حتى 24 ساعة قبل الموعد. الحجز يحتاج موافقة الإدارة.": {
    en: "Cancellation policy: up to 24 hours before the appointment. Booking requires admin approval.",
    tr: "İptal politikası: randevudan 24 saat öncesine kadar. Randevu yönetim onayı gerektirir.",
  },
  "القلق والتوتر من أكثر الأسباب شيوعًا لطلب الدعم، وليس تشخيصًا بحد ذاته. أقترح البدء بخدمة «استشارة أولى» أو «علاج معرفي سلوكي»{doctor}. يمكنك الحجز من صفحة الأطباء، واختيار حضوري أو عن بعد.": {
    en: "Anxiety and stress are among the most common reasons to seek support, and are not a diagnosis by themselves. I suggest starting with “First Consultation” or “Cognitive Behavioural Therapy”{doctor}. You can book from the doctors page and choose in-person or online.",
    tr: "Kaygı ve stres, destek istemenin en yaygın nedenlerindendir ve tek başına bir tanı değildir. “İlk Konsültasyon” veya “Bilişsel Davranışçı Terapi” ile başlamanızı öneririm{doctor}. Doktorlar sayfasından yüz yüze veya çevrimiçi randevu alabilirsiniz.",
  },
  "إذا كان المزاج المنخفض يؤثر على يومك، فالبداية المناسبة غالبًا «استشارة أولى» مع مختص في الاكتئاب والمزاج{doctor}. إن كانت لديك أفكار لإيذاء نفسك، فهذه حالة طوارئ — اتصل 997 أو 911 فورًا.": {
    en: "If low mood is affecting your day, the right start is often a “First Consultation” with a depression and mood specialist{doctor}. If you have thoughts of harming yourself, this is an emergency — call 997 or 911 immediately.",
    tr: "Düşük ruh hali gününüzü etkiliyorsa, genellikle depresyon ve duygudurum uzmanıyla “İlk Konsültasyon” doğru başlangıçtır{doctor}. Kendinize zarar verme düşünceleriniz varsa bu acil bir durumdur — hemen 997 veya 911'i arayın.",
  },
  "لدعم الطفل أو المراهق، أنصح بخدمة «تقييم نفسي شامل» أو «جلسة أسرية» مع أخصائي الأطفال{doctor}. يمكن حضور ولي الأمر في الجلسة الأولى.": {
    en: "For child or adolescent support, I recommend a “Comprehensive Psychological Assessment” or “Family Session” with a child specialist{doctor}. A guardian can attend the first session.",
    tr: "Çocuk veya ergen desteği için çocuk uzmanıyla “Kapsamlı Psikolojik Değerlendirme” veya “Aile Seansı” öneririm{doctor}. İlk seansta bir veli katılabilir.",
  },
  "دعم التعافي يبدأ عادة بجلسة تقييم ثم خطة متابعة. لدينا خدمة «دعم التعافي»{doctor}. يمكنك الحجز مباشرة، والخصوصية محفوظة.": {
    en: "Recovery support usually starts with an assessment, then a follow-up plan. We offer “Recovery Support”{doctor}. You can book directly, and privacy is protected.",
    tr: "İyileşme desteği genellikle bir değerlendirme ve ardından takip planıyla başlar. “İyileşme Desteği” hizmetimiz var{doctor}. Doğrudan randevu alabilirsiniz; gizlilik korunur.",
  },
  "يمكنك إلغاء الموعد أو إعادة جدولته من صفحة «مواعيدي» حتى 24 ساعة قبل الموعد. بعد ذلك تواصل مع فريق الرعاية. إعادة جدولة الموعد المؤكد تعيده إلى حالة الانتظار لدى المريض، بينما يبقى مؤكدًا إذا أعادت الإدارة أو الطبيب المعني جدولته.": {
    en: "You can cancel or reschedule from “My Appointments” up to 24 hours before the appointment. After that, contact the care team. Rescheduling a confirmed appointment returns it to pending for patients, while an admin or the treating doctor keeps it confirmed.",
    tr: "Randevunuzu “Randevularım” sayfasından randevudan 24 saat öncesine kadar iptal edebilir veya yeniden planlayabilirsiniz. Sonrasında bakım ekibiyle iletişime geçin. Onaylı bir randevuyu hasta yeniden planlarsa onay beklemeye döner; yönetim veya ilgili doktor yeniden planlarsa onaylı kalır.",
  },
  "خطوات الحجز: 1) اختر الخدمة، 2) اختر الطبيب والوقت، 3) أدخل بياناتك، 4) راجع وأكد. بعد الإرسال يبقى الموعد «بانتظار الموافقة» حتى يراجعه فريق الإدارة. الخدمات المتاحة: {services}.": {
    en: "Booking steps: 1) choose a service, 2) choose a doctor and time, 3) enter your details, 4) review and confirm. After submission the appointment stays “pending approval” until admin review. Available services: {services}.",
    tr: "Randevu adımları: 1) hizmet seçin, 2) doktor ve saat seçin, 3) bilgilerinizi girin, 4) inceleyip onaylayın. Gönderimden sonra randevu yönetim incelemesine kadar “onay bekliyor” olarak kalır. Mevcut hizmetler: {services}.",
  },
  "أستطيع مساعدتك في اختيار الخدمة أو الطبيب أو شرح خطوات الحجز والإلغاء. أخبرني بما تشعر به أو ما تحتاجه، مثل: قلق، اكتئاب، دعم أسري، أو دعم للأطفال. تذكّر أن هذا إرشاد للحجز وليس تشخيصًا طبيًا.": {
    en: "I can help you choose a service or doctor and explain booking and cancellation steps. Tell me what you are feeling or need, such as anxiety, depression, family support, or child support. Remember, this is booking guidance, not a medical diagnosis.",
    tr: "Hizmet veya doktor seçmenize, randevu ve iptal adımlarını açıklamama yardımcı olabilirim. Ne hissettiğinizi veya neye ihtiyacınız olduğunu söyleyin: kaygı, depresyon, aile desteği veya çocuk desteği. Bunun tıbbi bir teşhis değil, randevu rehberliği olduğunu unutmayın.",
  },
  "بلغت الحد الأقصى لعدد الأسئلة في هذه المحادثة (6 أسئلة). يمكنك الحجز مباشرة من صفحة الحجز /book أو متابعة مواعيدك من صفحة مواعيدي /appointments.": {
    en: "You have reached the maximum of 6 questions in this conversation. You can book directly from the booking page /book or follow your appointments on /appointments.",
    tr: "Bu konuşmada en fazla 6 soru sınırına ulaştınız. Doğrudan /book randevu sayfasından randevu alabilir veya /appointments sayfasından randevularınızı takip edebilirsiniz.",
  },
  "المساعد غير متاح مؤقتًا. يمكنك الحجز مباشرة من صفحة الحجز /book أو متابعة مواعيدك من صفحة مواعيدي /appointments.": {
    en: "The assistant is unavailable right now. You can book directly from the booking page /book or follow your appointments on /appointments.",
    tr: "Asistan şu anda geçici olarak kullanılamıyor. Doğrudan /book randevu sayfasından randevu alabilir veya /appointments sayfasından randevularınızı takip edebilirsiniz.",
  },
  "6 أسئلة كحد أقصى لكل محادثة": {
    en: "Up to 6 questions per conversation",
    tr: "Konuşma başına en fazla 6 soru",
  },
  "توجيه مباشر للحجز والمواعيد": {
    en: "Direct handoff to booking and appointments",
    tr: "Doğrudan randevu ve randevularıma yönlendirme",
  },

  // Audit summaries
  "تم إنشاء طلب موعد بانتظار الموافقة.": {
    en: "Booking request created and pending approval.",
    tr: "Randevu talebi oluşturuldu ve onay bekliyor.",
  },
  "تم تأكيد الموعد بعد المراجعة.": {
    en: "Appointment confirmed after review.",
    tr: "Randevu incelemeden sonra onaylandı.",
  },
  "تم رفض طلب الموعد.": {
    en: "Booking request rejected.",
    tr: "Randevu talebi reddedildi.",
  },
  "تمت إعادة جدولة الموعد.": {
    en: "Appointment rescheduled.",
    tr: "Randevu yeniden planlandı.",
  },
  "تم إلغاء الموعد.": { en: "Appointment cancelled.", tr: "Randevu iptal edildi." },
  "تم إكمال الموعد.": {
    en: "Appointment completed.",
    tr: "Randevu tamamlandı.",
  },
  "طلب بانتظار الموافقة": {
    en: "Pending request",
    tr: "Onay bekleyen talep",
  },
  "تذكير بالموعد": {
    en: "Appointment reminder",
    tr: "Randevu hatırlatması",
  },
  "تم تسجيل عدم حضور الموعد.": {
    en: "No-show recorded.",
    tr: "Gelmedi olarak kaydedildi.",
  },

  // Booking validation
  "أدخل الاسم الكامل.": {
    en: "Enter your full name.",
    tr: "Adınızı ve soyadınızı girin.",
  },
  "أدخل بريدًا إلكترونيًا صالحًا.": {
    en: "Enter a valid email address.",
    tr: "Geçerli bir e-posta adresi girin.",
  },
  "أدخل رقم جوال سعودي صالح (05xxxxxxxx).": {
    en: "Enter a valid Saudi mobile number (05xxxxxxxx).",
    tr: "Geçerli bir Suudi cep telefonu numarası girin (05xxxxxxxx).",
  },
  "يجب الموافقة على سياسة الخصوصية.": {
    en: "You must agree to the privacy policy.",
    tr: "Gizlilik politikasını kabul etmelisiniz.",
  },
  "اختر الخدمة أولًا.": {
    en: "Choose a service first.",
    tr: "Önce bir hizmet seçin.",
  },
  "اختر الطبيب والوقت أولًا.": {
    en: "Choose a doctor and time first.",
    tr: "Önce bir doktor ve saat seçin.",
  },
  "تم إرسال طلب الحجز بنجاح": {
    en: "Booking request sent successfully",
    tr: "Randevu talebi başarıyla gönderildi",
  },
  "مثال: سارة أحمد": { en: "e.g. Sarah Ahmed", tr: "Örn. Sarah Ahmed" },
  "6 أحرف على الأقل": {
    en: "At least 6 characters",
    tr: "En az 6 karakter",
  },
  "غير متاح": { en: "Unavailable", tr: "Müsait değil" },
  "لا يوجد أطباء لهذه الخدمة حاليًا.": {
    en: "No doctors are available for this service right now.",
    tr: "Şu anda bu hizmet için doktor yok.",
  },
  "بتوقيت تركيا": { en: "Turkey time", tr: "Türkiye saati" },
  "بتوقيت مكة المكرمة": { en: "Mecca time", tr: "Mekke saati" },

  // Doctor appointments filters/pagination (#12)
  "تطبيق": { en: "Apply", tr: "Uygula" },
  "مسح الفلاتر": { en: "Clear filters", tr: "Filtreleri temizle" },
  "تصفية حسب الحالة": { en: "Filter by status", tr: "Duruma göre filtrele" },
  "لا توجد مواعيد مطابقة": {
    en: "No matching appointments",
    tr: "Eşleşen randevu yok",
  },
  "جرّب تغيير الحالة أو نطاق التاريخ لعرض مواعيد أخرى.": {
    en: "Try another status or date range to see more appointments.",
    tr: "Daha fazla randevu görmek için başka bir durum veya tarih aralığı deneyin.",
  },
  "عرض {from}–{to} من {total}": {
    en: "Showing {from}–{to} of {total}",
    tr: "{total} kayıttan {from}–{to} arası gösteriliyor",
  },
  "صفحة {page} من {totalPages}": {
    en: "Page {page} of {totalPages}",
    tr: "Sayfa {page} / {totalPages}",
  },
  "عرض الطلبات": { en: "View requests", tr: "Talepleri gör" },
  "و{n} طلبًا آخر": {
    en: "and {n} more request(s)",
    tr: "ve {n} talep daha",
  },

  // Auth lifecycle (#15)
  "بعد {n} ثانية": { en: "Try again in {n}s", tr: "{n} saniye sonra tekrar deneyin" },
  "رابط إعادة التعيين (تطوير فقط)": {
    en: "Reset link (development only)",
    tr: "Sıfırlama bağlantısı (yalnızca geliştirme)",
  },
  "استعادة كلمة المرور": { en: "Reset password", tr: "Şifreyi sıfırla" },
  "اطلب رابطًا لإعادة تعيين كلمة المرور.": {
    en: "Request a password reset link.",
    tr: "Şifre sıfırlama bağlantısı isteyin.",
  },
  "أدخل بريدك الإلكتروني وسنرسل لك رابطًا لإعادة التعيين إذا كان الحساب موجودًا.": {
    en: "Enter your email and we will send a reset link if the account exists.",
    tr: "E-postanızı girin; hesap varsa sıfırlama bağlantısı gönderelim.",
  },
  "إرسال رابط الاستعادة": { en: "Send reset link", tr: "Sıfırlama bağlantısı gönder" },
  "العودة لتسجيل الدخول": { en: "Back to login", tr: "Girişe dön" },
  "تعيين كلمة مرور جديدة": { en: "Set a new password", tr: "Yeni şifre belirle" },
  "اختر كلمة مرور جديدة لحسابك.": {
    en: "Choose a new password for your account.",
    tr: "Hesabınız için yeni bir şifre seçin.",
  },
  "اختر كلمة مرور جديدة لحسابك (6 أحرف على الأقل).": {
    en: "Choose a new password for your account (at least 6 characters).",
    tr: "Hesabınız için yeni bir şifre seçin (en az 6 karakter).",
  },
  "كلمة المرور الجديدة": { en: "New password", tr: "Yeni şifre" },
  "تأكيد كلمة المرور": { en: "Confirm password", tr: "Şifreyi onayla" },
  "تعيين كلمة المرور": { en: "Set password", tr: "Şifreyi belirle" },
  "رابط إعادة التعيين غير صالح أو منتهي الصلاحية.": {
    en: "The reset link is invalid or expired.",
    tr: "Sıfırlama bağlantısı geçersiz veya süresi dolmuş.",
  },
  "رابط إعادة التعيين منتهي الصلاحية. اطلب رابطًا جديدًا.": {
    en: "The reset link expired. Request a new one.",
    tr: "Sıfırlama bağlantısının süresi doldu. Yeni bir tane isteyin.",
  },
  "اطلب رابطًا جديدًا": { en: "Request a new link", tr: "Yeni bağlantı iste" },
  "نسيت كلمة المرور؟": { en: "Forgot password?", tr: "Şifrenizi mi unuttunuz?" },
  "تم إنشاء الحساب. تحقق من بريدك الإلكتروني لتأكيد الحساب ثم سجّل الدخول.": {
    en: "Account created. Check your email to confirm it, then log in.",
    tr: "Hesap oluşturuldu. Onaylamak için e-postanızı kontrol edip giriş yapın.",
  },
  "إذا كان البريد مسجلًا لدينا فسيصلك رابط لإعادة تعيين كلمة المرور.": {
    en: "If this email is registered, a password reset link will be sent.",
    tr: "Bu e-posta kayıtlıysa bir şifre sıfırlama bağlantısı gönderilecektir.",
  },
  "تم تعيين كلمة المرور. يمكنك تسجيل الدخول الآن.": {
    en: "Password set. You can log in now.",
    tr: "Şifre belirlendi. Artık giriş yapabilirsiniz.",
  },

  // Doctor profile (D8)
  "حدّث بياناتك التي تظهر للمراجعين في صفحة الطبيب.": {
    en: "Update the details patients see on your public profile.",
    tr: "Danışanların herkese açık profilinizde gördüğü bilgileri güncelleyin.",
  },
  "عرض الصفحة العامة": { en: "View public page", tr: "Herkese açık sayfayı gör" },
  "المسمى الوظيفي": { en: "Job title", tr: "Unvan" },
  "نبذة عن الطبيب": { en: "About the doctor", tr: "Doktor hakkında" },
  "رقم تواصل خاص لا يظهر في الصفحة العامة.": {
    en: "Private contact number, not shown on the public page.",
    tr: "Herkese açık sayfada gösterilmeyen özel iletişim numarası.",
  },
  "نوع الجلسات": { en: "Session types", tr: "Seans türleri" },
  "حفظ التغييرات": { en: "Save changes", tr: "Değişiklikleri kaydet" },
  "إلغاء التغييرات": { en: "Discard changes", tr: "Değişiklikleri geri al" },
  "لا توجد تغييرات غير محفوظة.": {
    en: "No unsaved changes.",
    tr: "Kaydedilmemiş değişiklik yok.",
  },
  "تم حفظ الملف الشخصي": { en: "Profile saved", tr: "Profil kaydedildi" },
  "جدول المواعيد": { en: "Appointments table", tr: "Randevu tablosu" },

  // Notifications outbox (#16)
  "بانتظار الإرسال": { en: "Pending delivery", tr: "Gönderim bekliyor" },
  "قيد الإرسال": { en: "Sending", tr: "Gönderiliyor" },
  "مُستبعد": { en: "Suppressed", tr: "Bastırıldı" },
  "المحاولات: {n}": { en: "Attempts: {n}", tr: "Deneme: {n}" },
  "تذكير بموعدك": { en: "Appointment reminder", tr: "Randevu hatırlatması" },

  // Admin audit + schedule/deactivation guards (#13/#14)
  "سجل التدقيق": { en: "Audit log", tr: "Denetim kaydı" },
  "الفاعل": { en: "Actor", tr: "Aktör" },
  "نوع الحدث": { en: "Event type", tr: "Olay türü" },
  "كل الأنواع": { en: "All types", tr: "Tüm türler" },
  "الاسم أو المعرّف": { en: "Name or id", tr: "Ad veya kimlik" },
  "لا توجد أحداث مطابقة.": { en: "No matching events.", tr: "Eşleşen olay yok." },
  "عرض الموعد": { en: "View appointment", tr: "Randevuyu gör" },
  "سجل أحداث المواعيد: من قام بالإجراء ومتى وأي موعد تأثر.": { en: "Appointment event history: who did what, when, and which appointment was affected.", tr: "Randevu olay geçmişi: kim, ne zaman ve hangi randevu etkilendi." },
  "DEACTIVATION_BLOCKED": { en: "This doctor has future appointments. Cancel or reschedule them first.", tr: "Bu doktorun gelecek randevuları var. Önce iptal edin veya yeniden planlayın." },
  "SCHEDULE_CONFLICTS": { en: "The new hours conflict with existing appointments. Current rules were not replaced.", tr: "Yeni çalışma saatleri mevcut randevularla çakışıyor. Mevcut kurallar değiştirilmedi." },

  // Errors by code
  "INVALID_INPUT": {
    en: "Some fields are invalid. Please review your data.",
    tr: "Bazı alanlar geçersiz. Lütfen bilgilerinizi kontrol edin.",
  },
  "UNAUTHENTICATED": {
    en: "Please log in to continue.",
    tr: "Devam etmek için lütfen giriş yapın.",
  },
  "FORBIDDEN": {
    en: "You do not have permission to do this.",
    tr: "Bunu yapma izniniz yok.",
  },
  "NOT_FOUND": { en: "Record not found.", tr: "Kayıt bulunamadı." },
  "SLOT_TAKEN": {
    en: "This slot is no longer available. Choose another time.",
    tr: "Bu saat artık müsait değil. Başka bir saat seçin.",
  },
  "OUTSIDE_AVAILABILITY": {
    en: "The selected time is outside available hours.",
    tr: "Seçilen saat müsait çalışma saatleri dışında.",
  },
  "INVALID_TRANSITION": {
    en: "This action is not allowed for the current appointment status.",
    tr: "Bu işlem mevcut randevu durumu için uygun değil.",
  },
  "CUTOFF_PASSED": {
    en: "Cancellation or changes are not allowed within 24 hours.",
    tr: "24 saat içinde iptal veya değişiklik yapılamaz.",
  },
  "SERVICE_NOT_OFFERED": {
    en: "This service is not offered by the selected doctor.",
    tr: "Bu hizmet seçilen doktor tarafından sunulmuyor.",
  },
  "DUPLICATE_EMAIL": {
    en: "This email is already registered.",
    tr: "Bu e-posta zaten kayıtlı.",
  },
  "INVALID_CREDENTIALS": {
    en: "Incorrect email or password.",
    tr: "E-posta veya şifre hatalı.",
  },
  "RATE_LIMITED": {
    en: "Too many attempts. Wait a moment and try again.",
    tr: "Çok fazla deneme. Biraz bekleyip tekrar deneyin.",
  },
  "TOKEN_INVALID": {
    en: "The reset link is invalid or expired.",
    tr: "Sıfırlama bağlantısı geçersiz veya süresi dolmuş.",
  },
  "ACCOUNT_DISABLED": {
    en: "This account is disabled. Contact an administrator.",
    tr: "Bu hesap devre dışı. Bir yöneticiyle iletişime geçin.",
  },
  "INTERNAL": {
    en: "An unexpected error occurred. Try again.",
    tr: "Beklenmeyen bir hata oluştu. Tekrar deneyin.",
  },
};

export function interpolate(
  template: string,
  vars?: Record<string, string | number>,
): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match,
  );
}

export function translate(
  locale: Locale,
  key: string,
  vars?: Record<string, string | number>,
): string {
  if (locale === "ar") return interpolate(key, vars);
  const entry = messages[key];
  const value = entry?.[locale] ?? key;
  return interpolate(value, vars);
}

export function translateError(
  locale: Locale,
  code: string,
  fallback?: string,
): string {
  if (locale === "ar") return fallback ?? code;
  const entry = messages[code];
  return entry?.[locale] ?? messages.INTERNAL?.[locale] ?? code;
}
