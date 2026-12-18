# Ödev 1 — Sakina Projesini Facade ve Template Method ile Genişletme

## Seçilen desenler ve eklenen özellikler

Projede Factory Method (bildirim taslakları), Strategy (teslimat kanalları), Observer (randevu olay veri yolu) ve Adapter (Gemini AI sağlayıcısı) zaten kullanılıyordu. Bu ödevde, mevcut desenleri tekrar etiketlemek yerine **iki yeni GoF deseni** gerçek özellikler ve testlerle eklendi.

### 1. Facade — `BookingFlowFacade`

**Eklenen özellik:** randevu alt sistemine basitleştirilmiş tek okuma arayüzü.

- `lib/facades/booking-flow.facade.ts`: `getBookingWizardData(locale, calendarDays?)` ve `getDoctorBookingContext(doctorId, locale)`.
- `getBookingWizardData`, `listServices`, `listDoctors`, `listDoctorServiceLinks`, üç dilli yerelleştirme (`lib/i18n/data.ts`) ve klinik saat dilimine göre takvim şeridi (`lib/time.ts`) düzenlemesini gizler; `{ services, doctors, links, days }` döner.
- `getDoctorBookingContext`, herkese açık doktor profilini, yerelleştirilmiş sunulan hizmetleri, birincil hizmeti ve sonraki 10 klinik günün herkese açık uygunluğunu birleştirir; bilinmeyen/pasif doktor için `undefined` döner (sayfa `notFound()` çağırır).
- Gerçek çağıranlar: `app/book/page.tsx` ve `app/doctors/[id]/page.tsx` artık birçok servis/zaman/yerelleştirme modülünü doğrudan içe aktarmak yerine facade kullanır.
- Testler: `tests/unit/patterns/facade.test.ts`.

**Neden Facade:** randevu sayfası, her istekte birden çok servisi ve saat dilimi/yerelleştirme kuralını birleştiren klasik bir karmaşık alt sistemdi. Facade bağımlılığı azaltır, tekrarlanan düzenlemeyi kaldırır ve görünüme tek ve kararlı bir sözleşme sunar; View → Controller → Service → Repository yönünü korur.

**Benzer desenlerden ayrımı:** *Adapter* uyumsuz tek bir arayüzü dönüştürür (örneğin `GeminiAdapter`); Facade hiçbir alt sistem arayüzünü değiştirmez, birçok işbirliği yapan modüle basit bir giriş noktası sağlar. *Mediator* eş çalışan nesneler arasında çift yönlü koordinasyon ekler; Facade çağıran için tek yönlü basitleştirmedir ve alt sistemi kendisinden haberdar etmez. *Strategy* değiştirilebilir algoritmalar seçer; Facade yalnızca mevcut servisleri düzenler.

### 2. Template Method — Yönetici CSV Raporları

**Eklenen özellik:** ortak ve güvenlik açısından sağlam bir CSV hattıyla yalnızca yöneticiye açık CSV dışa aktarma.

- `lib/reports/report-template.ts`: `abstract class ReportTemplate<TRow>` ve sabit `generate(filters)` şablon metodu. Değişmeyen algoritma: klinik tarihine göre kapsayıcı filtreleri doğrula/normalize et (varsayılan: son 30 gün) → `fetchRows(filters)` → `columns()` → `mapRow(row)` → ortak CSV biçimlendirme (UTF-8 BOM, CRLF, RFC-4180 kaçış/quote, `= + - @` ile başlayan metin hücrelerinde formül enjeksiyonu koruması) → güvenli dosya adı ve satır sayısı.
- Alt sınıflar yalnızca kancaları uygular: `AppointmentsReport` (`lib/reports/appointments-report.ts`) ve `OutboxReport` (`lib/reports/outbox-report.ts`); `lib/reports/registry.ts` seçer.
- `lib/services/reports.ts` rapor üretmeden önce kimlik doğrulama ve yönetici rolünü zorunlu kılar; `app/api/admin/reports/[report]/route.ts` `GET /api/admin/reports/appointments|outbox?from=YYYY-MM-DD&to=YYYY-MM-DD` isteğini `text/csv` eki olarak sunar (`no-store`, `nosniff`); hatalar ayrıntı sızdırmadan 400/401/403/404/500 olarak eşlenir.
- `app/admin/reports/page.tsx` ve yönetici menüsü iki rapor için tarih aralığı formları sağlar.
- Testler: `tests/unit/patterns/template-method.test.ts`, `tests/unit/reports.test.ts`, `tests/unit/reports-route.test.ts`.

**Neden Template Method:** iki rapor aynı adımları ve güvenlik açısından kritik biçimlendirme kurallarını paylaşır; veri kaynağı, sütunlar ve satır eşlemesi farklıdır. Tek temel sınıf; doğrulama, CSV kaçışı, BOM ve enjeksiyon korumasının tüm raporlarda aynı olmasını garanti eder. Yeni bir rapor yalnızca yeni bir alt sınıf ve kayıt eklemeyi gerektirir.

**Benzer desenlerden ayrımı:** *Strategy* tüm algoritmayı kompozisyonla değiştirir; Template Method algoritmanın iskeletini temel sınıfta sabitler ve alt sınıfların yalnızca belirli adımları ezmesine izin verir (kalıtım). *Factory Method* nesne oluşturma ile ilgilidir (yaratımsal); bu sınıf davranışsaldır (algoritmanın sırasını tanımlar). *Chain of Responsibility* isteği işleyene kadar zincirde iletir; burada tek nesne sabit adımların tamamını her zaman çalıştırır.

## Kanıt özeti

- Her iki desen için gerçek çağıranlar: `app/book/page.tsx`, `app/doctors/[id]/page.tsx`, `app/admin/reports/page.tsx`, `app/api/admin/reports/[report]/route.ts`.
- Yeni testler facade birleştirme/yerelleştirme, şablon çağrı sırası, CSV kaçışı/enjeksiyon koruması, yönetici yetkilendirmesi ve rota yanıtlarını kapsar.
- Mevcut Factory Method, Strategy, Observer ve Adapter davranışı değiştirilmedi.
