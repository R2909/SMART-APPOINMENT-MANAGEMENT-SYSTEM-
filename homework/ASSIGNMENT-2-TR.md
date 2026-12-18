# Ödev 2 — Sakina Projesini Singleton ve Command ile Genişletme

## Seçilen desenler ve eklenen özellikler

Projede Factory Method, Strategy, Observer ve Adapter zaten uygulanmıştı. Bu ödevde mevcut kodu tekrar etiketlemek yerine **iki yeni GoF deseni** somut özellikler ve testlerle eklendi.

### 1. Singleton — `AppRuntime`

**Eklenen özellik:** depo adaptör kümesini ve randevu olay veri yolunu sahiplenen süreç genelinde tek uygulama çalışma zamanı.

- `lib/runtime/app-runtime.ts`: **özel kurucu** (`private constructor`), tembel `static getInstance()`, `getRepositories()`, `getAppointmentEventBus()` ve `reset()` içeren `AppRuntime`.
- Tek örnek, `globalThis` üzerinde `Symbol.for("sakina.app.runtime.v1")` anahtarıyla saklanır. Next.js sunucu modüllerini birden fazla kez değerlendirebilir (hot reload, rota paketleri); örneği global bir sembole bağlamak aynı süreçte iki olay veri yolu oluşmasını engeller.
- Bu, gerçek bir hatayı önler: modül yeniden değerlendirildiğinde `NotificationObserver`/`AuditObserver` aboneliklerinin çoğalması (yinelenen bildirim kayıtları).
- `lib/container.ts`, `getAppRuntime()` çağıran ince bir kompozisyon kökü facade'ına dönüşür; mevcut servis importları değişmez; `resetContainer()` testler için singleton'ı sıfırlar.
- Testler: `tests/unit/patterns/singleton.test.ts` (kimlik, paylaşılan depolar/veri yolu, reset ve `vi.resetModules()` sonrası kalıcılık).

**Neden Singleton:** çalışma zamanı, sunucu süreci başına gerçekten benzersiz olması gereken paylaşılan ve maliyetli bir kompozisyon sonucudur. Singleton bu yaşam döngüsünü açık ve test edilebilir kılar.

**Benzer yaklaşımlardan ayrımı:** *Static yardımcı sınıf* temiz biçimde sıfırlanamaz, durumu gizler ve test edilmesi zordur; *modül düzeyindeki `let`* HMR/paketler arasında başarısız olur (buradaki sorun, `globalThis` + symbol ile çözüldü). *Dependency Injection* servislerin içinde depolar için hâlâ kullanılır; ancak süreç kompozisyon kökünün kendisi yönetilen tek bir örneğe ihtiyaç duyar. Singleton hasta alan verisi tutmaz; yalnızca kompozisyon nesnelerini tutar.

### 2. Command — Yönetici Toplu Randevu İşlemleri

**Eklenen özellik:** bekleyen randevuları toplu onaylama/reddetme; işlem başına sonuç ve hata izolasyonu.

- `lib/commands/command.ts`: `Command<TResult>` (`id`, `execute()`), `CommandOutcome` ve `CommandInvoker` (`execute`, sırayla `executeAll`; hataları yakalar, asla fırlatmaz). JSDoc, bunun `lib/repositories/ports.ts` içindeki ve yalnızca `createIfSlotFree` için parametre nesnesi olan `CreateAppointmentCommand` DTO'sundan farklı olduğunu açıklar.
- `lib/commands/appointment-commands.ts`: `ApproveAppointmentCommand`, `RejectAppointmentCommand`, `CancelAppointmentCommand`. Her komut alıcı servis çağrısını (`approveAppointment` / `rejectAppointment` / `cancelAppointment`), aktörü, randevu kimliğini ve isteğe bağlı nedeni kapsüller; işleyiciler test için enjekte edilebilir.
- `app/_actions/admin.ts`: `bulkReviewPendingAppointmentsAction({ appointmentIds, decision, reason? })` — Zod doğrulaması (`bulkReviewAppointmentsSchema`: 1..50 kimlik, tekilleştirme, karar enum'u, isteğe bağlı ≤300 neden), kimlik doğrulama + yönetici kontrolü, her kimlik için bir Command oluşturma, `CommandInvoker` ile çalıştırma, işlem başına `{ appointmentId, ok, status?, code?, message? }` döndürme ve yönetici yollarını yeniden doğrulama. Geçersiz bir öğe diğerlerini durdurmaz; beklenmeyen komut hataları ham hata sızdırmadan `UNAVAILABLE` olarak eşlenir.
- `components/admin/bulk-pending-actions.tsx`: `/admin` sayfasındaki bekleyen taleplerin yanında onay diyalogları (isteğe bağlı ret nedeniyle) ve özet bildirimler ekler.
- Testler: `tests/unit/patterns/command.test.ts`, `tests/integration/admin-bulk-review.test.ts`.

**Neden Command:** yönetici iş akışı, tek tip biçimde çağrılması, sıralanması ve raporlanması gereken parametreli ayrı eylemlerden oluşur. Her eylemi nesne olarak sarmak, invoker'ın bir partiyi sırayla çalıştırmasını, sonuçları toplamasını ve gelecekte kuyruk, günlük veya geri alma özelliklerini çağıranı değiştirmeden eklemeyi sağlar.

**Benzer desenlerden ayrımı:** *Strategy* sabit bir bağlamın arkasındaki algoritmayı değiştirir; Command bir **isteği** (alıcı + parametreler) nesne olarak kapsüller ve invoker'a verir; parti/kuyruk/günlüklemeye olanak tanır. *Factory* nesne yaratır; Command istek çalıştırır. *Adapter* bir arayüzü dönüştürür; Command satıcı arayüzünü çevirmez. *Observer* gerçekleşmiş olayları yayınlar; Command gerçekleştirilecek bir eylemi temsil eder.

## Kanıt özeti

- Singleton çağıranı: `lib/container.ts` → `lib/runtime/app-runtime.ts`; testler modül yeniden yüklenmesinde yinelenen çalışma zamanı/olay veri yolu oluşmadığını doğrular.
- Command çağıranı: `bulkReviewPendingAppointmentsAction` → `CommandInvoker` → randevu servisleri; arayüz `/admin` üzerinde.
- Mevcut randevu, kimlik doğrulama, bildirim veya AI davranışı değiştirilmedi.
