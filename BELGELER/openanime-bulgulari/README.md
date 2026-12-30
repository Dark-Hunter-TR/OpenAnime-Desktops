# OpenAnime Bulguları

Bu klasör, **[OpenAnime](https://openani.me)** platformunun sitesi, arayüzü, oynatıcısı ve oturum/token altyapısı üzerine yapılan analizleri bir arada toplar. Amaç, OpenAnime'ın davranışını ve masaüstü istemcisinin bu davranışla nerede kesiştiğini tek bakışta görünür kılmaktır.

> **Not:** Raporlar belirli tarihlerdeki site bundle'ı ve istemci kodu okunarak hazırlanmıştır. Satır numaraları ve bundle dosya adları zamanla değişebilir.

## Özet Bulgular

- **Site bir SvelteKit SPA'sıdır:** Sayfa geçişleri `pushState`/`replaceState`, `popstate`, `hashchange` ve window seviyesinde link tıklama yakalama ile tam yeniden mount edilir; hard reload yapılmaz. Bu yüzden enjekte edilen modüller SPA geçişlerini ve DOM'un yeniden kurulmasını hesaba katmak zorundadır.
- **Kaydırma Lenis 1.1.4 ile yönetilir:** `localStorage["settings.locomotiveScrollActive"]` ayarına göre devreye girer; `ctrl+wheel` serbest bırakılmıştır. Arka plandan dönüşte `resize` olayı alınmadığında kaydırma bozulabilir.
- **Oynatıcı otomatik duraklatılır:** Site oynatıcısı `IntersectionObserver` ve `document.hidden` ile `PlayerState.Frozen` durumuna geçer; bu, istemcinin arka plan/odak ve askıya alma davranışıyla doğrudan kesişir.
- **Klavye kısayolları siteye aittir:** Oynatıcıda `space`, `f`, yön tuşları, `m`, `,`, `.`; ayrıca `ctrl+shift+e/g/h/j/k/l/m` kısayolları tanımlıdır. Input/textarea odaklıyken site kendi kısayollarını yutar.
- **İki ayrı kimlik bilgisi kullanılır:** `Authorization` (SPA erişim token'ı) ve `Gateway-Token`. Rust tarafındaki Süper Bildirimler SSE/REST isteklerinde bu başlıklar kullanılır; arka plan oturumu `/settings` sayfasında canlı tutulur.
- **Arka planda token/SSE davranışı ayrıntılı ölçülmüştür:** Bayat token ile SSE yeniden bağlanma döngüsü HTTP 400 üretebilmektedir; deney ve teşhis raporları bu zinciri ve düzeltmeleri belgeler.
- **Tasarım dili ölçülmüştür:** Ana aksan `hsla(199, 99%, 69%)`, Segoe UI Variable tipografisi, 83–333 ms arası animasyon süreleri ve Fluent benzeri yarı saydam kart/panel katmanları.

## Belgeler

| Belge | Ne anlatıyor? |
| --- | --- |
| [`analiz-site-entegrasyon.md`](./analiz-site-entegrasyon.md) | Enjeksiyon mimarisi (tek IIFE, iframe koruması, ağır bloklar), modül sırası, Tauri komut haritası ve site entegrasyon noktaları |
| [`analiz-site-etkilesim.md`](./analiz-site-etkilesim.md) | SPA geçişleri, Lenis kaydırma, oynatıcı bileşeni, otomatik duraklatma, klavye kısayolları ve istemci modülleriyle kesişimler |
| [`arayuz-bilgisi.md`](./arayuz-bilgisi.md) | OpenAnime görsel kimliği: renk/şeffaflık katmanları, tipografi, gölge/efektler, animasyon hızları ve installer tasarım taslağı |
| [`analiz-token-arkaplan-stratejisi.md`](./analiz-token-arkaplan-stratejisi.md) | `Authorization` ve `Gateway-Token` akışı, token yenileme, arka plan `/settings` penceresi ve strateji değerlendirmesi |
| [`deney-token-arkaplan.md`](./deney-token-arkaplan.md) | Gateway token'ının arka planda gerçekten tazelenip tazelenmediğine dair canlı çalıştırma deneyi |
| [`teshis-sse-400-hizalama.md`](./teshis-sse-400-hizalama.md) | Bayat token'la SSE akışının yeniden bağlanıp HTTP 400 üretmesi teşhisi ve zamanlama analizi |

## İlgili Proje Analizleri

OpenAnime bulgularının istemci tarafındaki karşılıkları için:

- [`../proje-analizleri/akis-diyagramlari.md`](../proje-analizleri/akis-diyagramlari.md) — token, bildirim, arka plan ve oynatma akışları
- [`../proje-analizleri/analiz-arkaplan-yasam-dongusu.md`](../proje-analizleri/analiz-arkaplan-yasam-dongusu.md) — arka plan oturumu ve askıya alma
- [`../proje-analizleri/analiz-odak-ram-oynatma.md`](../proje-analizleri/analiz-odak-ram-oynatma.md) — odak/oynatma/RAM etkileşimi
