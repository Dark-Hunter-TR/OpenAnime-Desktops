# OpenAnime Desktop — Belgeler

Bu klasör, projenin teknik analizlerini, OpenAnime platformu üzerine yapılan bulguları, teşhis raporlarını ve geliştirme geçmişini konularına göre toplar.

> **Not:** Belgelerdeki test/ölçüm sonuçları ve `dosya:satır` referansları yazıldıkları tarihteki koda aittir. Kod zamanla değiştiği için güncel davranışı doğrulamak üzere ilgili kaynak dosyaya bakılmalıdır.

## Klasör Yapısı

| Klasör | İçerik |
| --- | --- |
| [`openanime-bulgulari/`](./openanime-bulgulari/README.md) | OpenAnime sitesi, arayüzü, oynatıcısı ve API/token akışları üzerine bulgular |
| [`proje-analizleri/`](./proje-analizleri/) | Uygulamanın kendi mimarisi, performansı, arka plan davranışı ve teşhis raporları |
| [`gelisim-kaydi/`](./gelisim-kaydi/) | Kronolojik gelişim raporu ve referans bilgi bankası |
| [`araclar/`](./araclar/) | Geliştirme sırasında kullanılan DevTools test scriptleri |
| [`varliklar/`](./varliklar/) | Belgelerde/kodda kullanılan görseller (Discord RPC rozetleri) |

## OpenAnime Bulguları

OpenAnime platformunun nasıl çalıştığına dair analizler ayrı bir klasörde toplandı: **[OpenAnime Bulguları](./openanime-bulgulari/README.md)**

- SPA geçişleri, Lenis kaydırma, oynatıcı davranışı ve klavye kısayolları
- Arayüz tasarım dili (renkler, tipografi, animasyon süreleri)
- Authorization / Gateway-Token akışı, arka planda token tazeleme ve SSE bağlantısı
- Site entegrasyon haritası ve enjekte edilen modüllerin sıralaması

## Proje Analizleri

| Belge | Ne anlatıyor? |
| --- | --- |
| [`akis-diyagramlari.md`](./proje-analizleri/akis-diyagramlari.md) | Kapatma, tepsi, DPI, bildirim, video ve token akışlarının metinsel diyagramları |
| [`analiz-2d-render-yollari.md`](./proje-analizleri/analiz-2d-render-yollari.md) | WebGPU 2D render ve kare aktarım yolları (binary IPC, fallback'ler) |
| [`analiz-akicilik.md`](./proje-analizleri/analiz-akicilik.md) | Kare/oynatma zinciri ve akıcılık analizi |
| [`analiz-arkaplan-yasam-dongusu.md`](./proje-analizleri/analiz-arkaplan-yasam-dongusu.md) | Arka plan yaşam döngüsü ve kalıntı durumlar |
| [`analiz-blob-dizin.md`](./proje-analizleri/analiz-blob-dizin.md) | Yerel klasörleri blob'a bağlama fizibilitesi |
| [`analiz-discord-rpc-arkaplan.md`](./proje-analizleri/analiz-discord-rpc-arkaplan.md) | Discord RPC ve arka plan `/settings` oturumu |
| [`analiz-odak-ram-oynatma.md`](./proje-analizleri/analiz-odak-ram-oynatma.md) | Odak kaybı, RAM temizliği ve oynatma bozulması |
| [`analiz-platform-tarayici-siniflandirma.md`](./proje-analizleri/analiz-platform-tarayici-siniflandirma.md) | Platform ayrımı ve tarayıcı sınıflandırması |
| [`analiz-ram-kullanimi.md`](./proje-analizleri/analiz-ram-kullanimi.md) | RAM kullanım analizi |
| [`analiz-tarayici-depolama.md`](./proje-analizleri/analiz-tarayici-depolama.md) | WebView2 depolama ve indirilen videolara erişim |
| [`analiz-tarayici-otomatik-kesif.md`](./proje-analizleri/analiz-tarayici-otomatik-kesif.md) | Otomatik tarayıcı videosu keşfi tasarım analizi |
| [`tasarim-kayitli-tarayici-kesfi.md`](./proje-analizleri/tasarim-kayitli-tarayici-kesfi.md) | Windows kayıt defteri tabanlı indirme klasörü keşfi tasarımı |
| [`teshis-scroll-donma.md`](./proje-analizleri/teshis-scroll-donma.md) | Küçültüp geri açınca kaydırmanın bozulması teşhisi |
| [`uygulanan-duzeltmeler-2026-11-13.md`](./proje-analizleri/uygulanan-duzeltmeler-2026-11-13.md) | 2026-11-13 oturumunda uygulanan düzeltmeler ve doğrulama durumu |

## Gelişim Kaydı

| Belge | Ne anlatıyor? |
| --- | --- |
| [`kronoloji.md`](./gelisim-kaydi/kronoloji.md) | Yerel video oynatma altyapısının kronolojik gelişim raporu |
| [`bilgi-bankasi.md`](./gelisim-kaydi/bilgi-bankasi.md) | Proje mimarisi, depolama şemaları ve yerel video altyapısı referansı |

## Araçlar ve Varlıklar

- [`araclar/toast-devtools-test.js`](./araclar/toast-devtools-test.js) — DevTools konsolunda Süper Bildirim toast görünümünü test etmek için.
- [`araclar/ultra_deep_diagnostic.js`](./araclar/ultra_deep_diagnostic.js) — Video açılış gecikmelerini teşhis için pasif (yalnızca loglayan) tarayıcı scripti.
- [`varliklar/discord-icons/`](./varliklar/discord-icons/) — Discord RPC etkinliğinde kullanılan oynat/duraklat rozetleri (`play.png`, `pause.png`). Bu dosyalar `discordRPC.rs` içindeki raw GitHub URL'leriyle kullanılır.
