// === OpenAnime In-App Updater UI Module ===

{
let isUpdateInProgress = false;
// Progress listener'ın güncel modal overlay'i (her açılışta güncellenir)
let activeUpdateOverlay = null;

// LocalStorage varsayılan değerlerini başlat (İlk kurulum / İlk açılış)
try {
  if (localStorage.getItem("tauri-updater-auto-check") === null) {
    localStorage.setItem("tauri-updater-auto-check", "true");
  }
} catch (_) {}
// İlk açılışta kanal, KURULU sürümün kanalından türetilir (1.2.0-beta.1 → beta,
// 1.2.0-alpha.1 → alpha, 1.2.0 → release). Sonrasında yalnızca kullanıcı
// değiştirir; bu blok kayıtlı bir tercihi ASLA ezmez.
try {
  if (localStorage.getItem("tauri-updater-channel") === null) {
    const initChannel = (ver) => {
      const v = String(ver || "");
      const chan = v.includes("-alpha") ? "alpha" : v.includes("-beta") ? "beta" : "release";
      try {
        if (localStorage.getItem("tauri-updater-channel") === null) {
          localStorage.setItem("tauri-updater-channel", chan);
        }
      } catch (_) {}
    };
    try {
      window.__TAURI__.core.invoke("get_app_version").then(initChannel).catch(() => initChannel(""));
    } catch (_) {
      initChannel("");
    }
  }
} catch (_) {}

// Fluent System Icons (fluenticons.co)
const downloadIconSvg = `
<svg width="24" height="24" fill="none" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M18.25 20.5a.75.75 0 1 1 0 1.5l-13 .004a.75.75 0 1 1 0-1.5l13-.004ZM11.648 2.012l.102-.007a.75.75 0 0 1 .743.648l.007.102-.001 13.685 3.722-3.72a.75.75 0 0 1 .976-.073l.085.073a.75.75 0 0 1 .072.976l-.073.084-4.997 4.997a.75.75 0 0 1-.976.073l-.085-.073-5.003-4.996a.75.75 0 0 1 .976-1.134l.084.072 3.719 3.714L11 2.755a.75.75 0 0 1 .648-.743l.102-.007-.102.007Z" fill="#fff"/></svg>
`;

// Native expander'lardan Svelte hash'lerini oku
function getUpdaterSvelteHashes() {
  if (window.__tauriSettingsHashes) return window.__tauriSettingsHashes;

  const getSvelteClass = (element) => {
    if (!element) return "";
    const cls = Array.from(element.classList).find(c => c.startsWith("svelte-"));
    return cls ? cls : "";
  };

  // Sitedeki native expander'lardan birini referans al
  // ÖNEMLİ: Enjekte edilmiş kartları (id'si olanları) ELE
  const allExpanders = Array.from(document.querySelectorAll('.expander'));
  const refExpander = allExpanders.find(el => {
    // Enjekte edilmiş kartları atla (id'si var)
    if (el.id) return false;
    const header = el.querySelector('.expander-header-title');
    if (!header) return false;
    const text = header.textContent || '';
    // Native expander'ları bul - "ileri sarma", "Görünür", "Profil" gibi
    return text.includes('ileri sarma') || text.includes('Görünür') || text.includes('Profil');
  }) || allExpanders.find(el => {
    // Enjekte edilmiş kartları atla
    if (el.id) return false;
    // Native expander'ların Svelte class'ı vardır
    return Array.from(el.classList).some(c => c.startsWith('svelte-'));
  });

  // Native expander bulunamazsa direkt hardcoded hash kullan (en güveniliri)
  if (!refExpander) {
    window.__tauriSettingsHashes = {
      expanderHash: "svelte-1b1dfzj",
      headerHash: "svelte-1b1dfzj",
      iconHash: "svelte-1b1dfzj",
      headerTitleHash: "svelte-1b1dfzj",
      itemHeaderHash: "svelte-ndcra2",
      controlHash: "svelte-ndcra2",
      textBlockHash: "svelte-9tjxrp",
      toggleContainerHash: "svelte-wpiyrh",
      toggleInputHash: "svelte-wpiyrh",
      statusSpanClasses: "text-block type-body svelte-9tjxrp"
    };
    return window.__tauriSettingsHashes;
  }

  const expanderHash = getSvelteClass(refExpander) || "svelte-1b1dfzj";
  const refControlEl = refExpander.querySelector('.expander-control');
  const refStatusSpan = refControlEl
    ? Array.from(refControlEl.querySelectorAll('span.text-block')).find(s =>
        s.textContent.trim() === 'Etkin' || s.textContent.trim() === 'Devre Dışı'
      )
    : null;
  const statusSpanClasses = refStatusSpan
    ? Array.from(refStatusSpan.classList).join(" ")
    : `text-block type-body ${getSvelteClass(refExpander.querySelector('.text-block')) || "svelte-9tjxrp"}`;

  const hashes = {
    expanderHash,
    headerHash: getSvelteClass(refExpander.querySelector('.expander-header')) || "svelte-1b1dfzj",
    iconHash: getSvelteClass(refExpander.querySelector('.expander-icon')) || "svelte-1b1dfzj",
    headerTitleHash: getSvelteClass(refExpander.querySelector('.expander-header-title')) || "svelte-1b1dfzj",
    itemHeaderHash: getSvelteClass(refExpander.querySelector('.item-header')) || "svelte-ndcra2",
    controlHash: getSvelteClass(refExpander.querySelector('.expander-control')) || "svelte-ndcra2",
    textBlockHash: getSvelteClass(refExpander.querySelector('.text-block')) || "svelte-9tjxrp",
    toggleContainerHash: getSvelteClass(refExpander.querySelector('.toggle-switch-container')) || "svelte-wpiyrh",
    toggleInputHash: getSvelteClass(refExpander.querySelector('.toggle-switch')) || "svelte-wpiyrh",
    statusSpanClasses
  };

  window.__tauriSettingsHashes = hashes;
  return hashes;
}

// Sitedeki native combo-box'lardan svelte hash'lerini dinamik olarak oku
// Expander kapalıyken combo-box header içinde DOM'da durur, bu yüzden her zaman okunabilir
function getDropdownSvelteHashes() {
  if (window.__tauriDropdownHashes) return window.__tauriDropdownHashes;

  const getSvelteClass = (element) => {
    if (!element) return "";
    const cls = Array.from(element.classList).find(c => c.startsWith("svelte-"));
    return cls ? cls : "";
  };

  // İlk olarak "ileri sarma süresi" expander'ını dene
  let refComboBox = null;
  const allExpanders = Array.from(document.querySelectorAll('.expander'));
  const durationCard = allExpanders.find(el => el.textContent.includes("ileri sarma süresi"));
  
  if (durationCard) {
    refComboBox = durationCard.querySelector('.combo-box');
  }
  
  // Bulunamazsa "Görünürlük" expander'ını dene (o da combo-box içerir - #8)
  if (!refComboBox) {
    const visibilityCard = allExpanders.find(el => el.textContent.includes("görünürlük") || el.textContent.includes("Görünür"));
    if (visibilityCard) {
      refComboBox = visibilityCard.querySelector('.combo-box');
    }
  }
  
  // Hala bulunamazsa DOM'daki herhangi bir .combo-box'ı dene
  if (!refComboBox) {
    refComboBox = document.querySelector('.expander .combo-box');
  }

  if (!refComboBox) {
    return {
      comboBoxHash: "svelte-wggw9f",
      buttonHash: "svelte-nqc07q",
      dropdownHash: "svelte-wggw9f",
      itemHash: "svelte-rf2sr5"
    };
  }

  const comboBoxEl = refComboBox;
  const buttonEl = refComboBox.querySelector('.combo-box-button');
  const dropdownEl = refComboBox.querySelector('.combo-box-dropdown');
  const itemEl = refComboBox.querySelector('.combo-box-item');

  const hashes = {
    comboBoxHash: getSvelteClass(comboBoxEl) || "svelte-wggw9f",
    buttonHash: buttonEl ? getSvelteClass(buttonEl) || "svelte-nqc07q" : "svelte-nqc07q",
    dropdownHash: dropdownEl ? getSvelteClass(dropdownEl) || "svelte-wggw9f" : "svelte-wggw9f",
    itemHash: itemEl ? getSvelteClass(itemEl) || "svelte-rf2sr5" : "svelte-rf2sr5"
  };

  window.__tauriDropdownHashes = hashes;
  return hashes;
}

// Sitenin orijinal combo-box mantığı:
// - Buton 100x32 sabit, dropdown 108px genişlik
// - Menü combo-box İÇİNDE, position:absolute
// - direction-top sınıfı: clip-path animasyonu için
// - Konum: --fds-menu-offset üzerinden top değeri
// - Animasyon: clip-path (fade değil!)
// - Item: 32px height, 4px margin (top+bottom)
// - Dropdown padding: 1px
let _menuScrollHandler = null;

function openDropdownMenu(wrapper) {
  const btn = wrapper.querySelector("#tauri-updater-dropdown-btn");
  const menu = wrapper.querySelector("#tauri-updater-dropdown-menu");
  if (!btn || !menu) return;

  // Menüyü combo-box içinde tut
  if (menu.parentElement !== wrapper) {
    wrapper.appendChild(menu);
  }
  
  // direction-top sınıfını ekle (--fds-grow-clip-path için)
  menu.classList.add("direction-top");

  const items = Array.from(menu.querySelectorAll(".combo-box-item"));
  const selectedIndex = items.findIndex(item => item.classList.contains("selected"));
  const activeIndex = selectedIndex !== -1 ? selectedIndex : 0;

  // === SİTENİN BİREBİR FORMÜLÜ ===
  // Native combo-box test sonuçları:
  //   activeIndex=0 → top: 0.2px
  //   activeIndex=1 → top: -35.8px (0.2 - 36)
  //   activeIndex=2 → top: -71.8px (0.2 - 72)
  //   activeIndex=3 → top: -107.8px (0.2 - 108)
  // Formül: top = 0.2 - (activeIndex × 36)
  // 36 = ITEM_HEIGHT(32) + ITEM_MARGIN(4) = ITEM_STEP
  const ITEM_STEP = 36;
  const offset = 0.2 - (activeIndex * ITEM_STEP);

  // Stilleri inline olarak set et
  menu.style.setProperty("--fds-menu-offset", `${offset}px`, "important");
  menu.style.setProperty("top", `${offset}px`, "important");
  menu.style.setProperty("display", "block", "important");
  menu.style.setProperty("position", "absolute", "important");
  menu.style.setProperty("left", "0", "important");
  menu.style.setProperty("width", "108px", "important");
  menu.style.setProperty("min-width", "108px", "important");
  menu.style.setProperty("max-height", "256px", "important");
  menu.style.setProperty("overflow-y", "auto", "important");
  menu.style.setProperty("z-index", "1000", "important");
  menu.style.removeProperty("transform");

  // Sitenin birebir animasyonu
  // 0%: clip-path: var(--fds-grow-clip-path) → seçili öğe hizasında çizgi
  // 100%: clip-path: polygon(full) → tam açık
  // Seçili öğenin menü içindeki oransal konumu = activeIndex / itemCount
  // --fds-grow-clip-path bu orana göre ayarlanır
  const itemCount = items.length;
  const selectedRatio = (activeIndex + 0.5) / itemCount; // Örn: index 0 → 0.125, index 2 → 0.625
  const startPct = Math.max(0, Math.min(100, (selectedRatio - 0.125) * 100));
  const endPct = startPct + 25; // %25 kalınlığında başlangıç çizgisi
  menu.style.setProperty("--fds-grow-clip-path",
    `polygon(0 ${startPct}%, 100% ${startPct}%, 100% ${endPct}%, 0 ${endPct}%)`, "important");
  menu.style.removeProperty("clip-path");
  menu.style.setProperty("animation", "0.25s cubic-bezier(0, 0, 0, 1) forwards svelte-wggw9f-menu-in", "important");

  // Scroll takibi
  if (_menuScrollHandler) {
    window.removeEventListener("scroll", _menuScrollHandler, { passive: true });
  }
  
  _menuScrollHandler = () => {
    if (!wrapper.classList.contains("open")) {
      window.removeEventListener("scroll", _menuScrollHandler, { passive: true });
      _menuScrollHandler = null;
    }
  };
  
  window.addEventListener("scroll", _menuScrollHandler, { passive: true });
}


// Tek Birleştirilmiş Kart: Güncelleme Ayarları (Otomatik Güncelleme + Kanal Dropdown + Manuel Güncelleme Denetleyici)
function buildSettingsCardHTML(hashes, dropdownHashes, isEnabled, activeChannel, currentVer) {
  const chanDisplay = activeChannel.charAt(0).toUpperCase() + activeChannel.slice(1);
  return `
    <h>
      <div role="button" id="tauri-updater-settings-header" class="expander-header ${hashes.headerHash}" aria-expanded="false" tabindex="-1">
        <div class="expander-icon ${hashes.iconHash}" style="display:flex;align-items:center;justify-content:center;">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 16 16" fill="currentColor" style="pointer-events:none;">
            <path fill-rule="evenodd" d="M8 3a5 5 0 1 0 4.546 2.914.5.5 0 0 1 .908-.417A6 6 0 1 1 8 2v1z"/>
            <path d="M8 4.466V.534a.25.25 0 0 1 .41-.192l2.36 1.966c.12.1.12.284 0 .384L8.41 4.658A.25.25 0 0 1 8 4.466z"/>
          </svg>
        </div>
        <span class="expander-header-title ${hashes.headerTitleHash}">
          <div class="item-header ${hashes.itemHeaderHash}">
            <span class="text-block type-body ${hashes.textBlockHash}">Güncelleme Ayarları</span>
            <span class="text-block type-caption text-secondary ${hashes.textBlockHash}">Otomatik güncelleme kontrolleri, güncelleme kanalı ve uygulama güncelleme denetimi</span>
          </div>
        </span>
        <button class="expander-chevron ${hashes.headerHash}" type="button" tabindex="-1" id="tauri-updater-settings-chevron" style="pointer-events:auto;cursor:pointer;">
          <svg class="${hashes.headerHash}" xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 12 12" style="display:block;">
            <path fill="currentColor" d="M2.14645 4.64645C2.34171 4.45118 2.65829 4.45118 2.85355 4.64645L6 7.79289L9.14645 4.64645C9.34171 4.45118 9.65829 4.45118 9.85355 4.64645C10.0488 4.84171 10.0488 5.15829 9.85355 5.35355L6.35355 8.85355C6.15829 9.04882 5.84171 9.04882 5.64645 8.85355L2.14645 5.35355C1.95118 5.15829 1.95118 4.84171 2.14645 4.64645Z"></path>
          </svg>
        </button>
      </div>
    </h>
    
    <div class="expander-content-anchor ${hashes.headerHash}" id="tauri-updater-settings-content" style="display:none;">
      <div class="expander-content ${hashes.headerHash}">
        <div class="expander-content ${hashes.itemHeaderHash}">
          
          <!-- Seçenek 1: Otomatik Güncelleme -->
          <div class="item ${hashes.itemHeaderHash}">
            <span class="text-block type-body ${hashes.textBlockHash}">Otomatik Güncelleme Kontrolü</span>
            <div style="display:flex;align-items:center;pointer-events:auto;gap:8px;">
              <span id="tauri-updater-auto-check-status-text" class="${hashes.statusSpanClasses}">
                ${isEnabled ? 'Etkin' : 'Devre Dışı'}
              </span>
              <label class="toggle-switch-container ${hashes.toggleContainerHash}" style="pointer-events:auto;">
                <input
                  class="toggle-switch ${hashes.toggleInputHash}"
                  type="checkbox"
                  id="tauri-updater-auto-check-toggle"
                  ${isEnabled ? 'checked' : ''}
                />
              </label>
            </div>
          </div>
          
          <!-- Seçenek 2: Güncelleme Kanalı (Sitenin combo-box yapısı birebir kopyalandı) -->
          <div class="item ${hashes.itemHeaderHash}" style="position:relative;overflow:visible;">
            <span class="text-block type-body ${hashes.textBlockHash}">Güncelleme Kanalı</span>
            
            <div class="combo-box ${dropdownHashes.comboBoxHash}" id="tauri-updater-dropdown-wrapper" style="position:relative !important;">
              <button class="button style-standard combo-box-button ${dropdownHashes.buttonHash}" tabindex="0" type="button" id="tauri-updater-dropdown-btn" style="pointer-events:auto; width:100px !important; min-width:100px !important;" aria-haspopup="listbox">
                <span class="combo-box-label ${dropdownHashes.comboBoxHash}" id="tauri-updater-selected-channel">${chanDisplay}</span>
                <svg aria-hidden="true" class="combo-box-icon ${dropdownHashes.comboBoxHash}" xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">
                  <path fill="currentColor" d="M8.36612 16.1161C7.87796 16.6043 7.87796 17.3957 8.36612 17.8839L23.1161 32.6339C23.6043 33.122 24.3957 33.122 24.8839 32.6339L39.6339 17.8839C40.122 17.3957 40.122 16.6043 39.6339 16.1161C39.1457 15.628 38.3543 15.628 37.8661 16.1161L24 29.9822L10.1339 16.1161C9.64573 15.628 8.85427 15.628 8.36612 16.1161Z"></path>
                </svg>
              </button>
              
              <ul id="tauri-updater-dropdown-menu" role="listbox" class="combo-box-dropdown ${dropdownHashes.dropdownHash} acrylic" style="display:none;">
                <li tabindex="0" class="combo-box-item ${dropdownHashes.itemHash} ${activeChannel === 'release' ? 'selected' : ''}" role="option" data-val="release">
                  <span class="${dropdownHashes.itemHash}">Release</span>
                </li>
                <li tabindex="0" class="combo-box-item ${dropdownHashes.itemHash} ${activeChannel === 'beta' ? 'selected' : ''}" role="option" data-val="beta">
                  <span class="${dropdownHashes.itemHash}">Beta</span>
                </li>
                <li tabindex="0" class="combo-box-item ${dropdownHashes.itemHash} ${activeChannel === 'alpha' ? 'selected' : ''}" role="option" data-val="alpha">
                  <span class="${dropdownHashes.itemHash}">Alpha</span>
                </li>
              </ul>
              
              <input type="hidden" aria-hidden="true" value="${activeChannel}">
            </div>
          </div>

          <!-- Seçenek 3: Uygulamayı Güncelle (Manuel Denetim) -->
          <div class="item ${hashes.itemHeaderHash}" style="flex-direction:column;align-items:stretch;gap:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;width:100%;gap:12px;">
              <div class="item-header ${hashes.itemHeaderHash}" style="flex:1;">
                <span class="text-block type-body ${hashes.textBlockHash}">Uygulamayı Güncelle</span>
                <span class="text-block type-caption text-secondary ${hashes.textBlockHash}" id="tauri-updater-action-desc">
                  Mevcut Sürüm: <span style="font-weight:600;color:#fff;">v${currentVer}</span> (${chanDisplay}). Güncellemeleri kontrol edin.
                </span>
              </div>
              <div class="expander-control ${hashes.controlHash}" style="pointer-events:auto;">
                <button class="button style-standard ${dropdownHashes.buttonHash}" id="tauri-updater-check-btn" style="pointer-events:auto;">
                  Güncellemeleri Denetle
                </button>
              </div>
            </div>
            
            <div id="tauri-updater-progress-panel" style="display:none;padding:12px;margin-top:4px;border-radius:4px;background:rgba(0,0,0,0.15);border:1px solid rgba(255,255,255,0.03);">
              <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:6px;">
                <span id="tauri-updater-status-text" class="text-block type-caption ${hashes.textBlockHash}" style="color:#fff;font-weight:500;">Güncelleme indiriliyor...</span>
                <span id="tauri-updater-percent-text" class="text-block type-caption ${hashes.textBlockHash}" style="color:var(--fds-accent-default,#5865f2);font-weight:600;">0%</span>
              </div>
              <div style="width:100%;height:5px;background:rgba(255,255,255,0.08);border-radius:10px;overflow:hidden;">
                <div id="tauri-updater-progress-bar" style="width:0%;height:100%;background:var(--fds-accent-default,#5865f2);transition:width 0.1s ease;border-radius:10px;"></div>
              </div>
            </div>
          </div>
          
        </div>
      </div>
    </div>
  `;
}

function injectUpdaterSetting() {
  // Eski yetim menüleri body'den temizle
  const orphanMenu = document.getElementById("tauri-updater-dropdown-menu");
  if (orphanMenu && !document.getElementById("tauri-updater-settings-card")) {
    orphanMenu.remove();
  }

  // Sadece check-btn stilleri ve dropdown animasyonu
  if (!document.getElementById("tauri-updater-custom-styles")) {
    const styleEl = document.createElement("style");
    styleEl.id = "tauri-updater-custom-styles";
    styleEl.textContent = `
      #tauri-updater-check-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 6px 14px;
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 500;
        border-radius: 4px;
        border: 1px solid var(--fds-control-stroke-default, rgba(255, 255, 255, 0.08)) !important;
        background: var(--fds-control-fill-default, rgba(255, 255, 255, 0.06)) !important;
        color: var(--fds-text-primary, #fff) !important;
        cursor: pointer;
        user-select: none;
        transition: all 0.15s cubic-bezier(0.1, 0.9, 0.2, 1);
        white-space: nowrap;
        pointer-events: auto !important;
      }
      #tauri-updater-check-btn:hover {
        background: var(--fds-control-fill-secondary, rgba(255, 255, 255, 0.1)) !important;
        border-color: var(--fds-control-stroke-secondary, rgba(255, 255, 255, 0.12)) !important;
      }
      #tauri-updater-check-btn:active {
        background: var(--fds-control-fill-tertiary, rgba(255, 255, 255, 0.04)) !important;
        opacity: 0.8;
      }
      #tauri-updater-check-btn:disabled {
        opacity: 0.5 !important;
        cursor: not-allowed !important;
      }

      /* direction-top için clip-path tanımı */
      #tauri-updater-dropdown-menu.direction-top {
        --fds-grow-clip-path: polygon(0 0, 100% 0, 100% 25%, 0 25%) !important;
        border-radius: 8px !important;
      }

      /* Sitenin birebir clip-path açılma animasyonu */
      @keyframes tauri-clip-in {
        from { clip-path: var(--fds-grow-clip-path, polygon(0 0, 100% 0, 100% 25%, 0 25%)); }
        to { clip-path: polygon(0px 0px, 100% 0px, 100% 100%, 0px 100%); }
      }
    `;
    document.head.appendChild(styleEl);
  }

  if (document.getElementById("tauri-updater-settings-card")) return;

  // Discord kartını bekle - önce Discord RPC kartının enjekte edilmiş olması gerek
  const discordCard = document.getElementById("tauri-discord-rpc-setting");
  if (!discordCard) {
    // Discord kartı henüz yoksa, tek bir paylaşılan observer ile bekle (sızıntı önleme)
    if (window._oaUpdaterWaitObserver) return;
    let _uWaitRaf = null;
    const waitObserver = new MutationObserver(() => {
      if (!window.location.pathname.includes("/settings")) {
        waitObserver.disconnect();
        window._oaUpdaterWaitObserver = null;
        return;
      }
      if (_uWaitRaf !== null) return;
      _uWaitRaf = requestAnimationFrame(() => {
        _uWaitRaf = null;
        const dCard = document.getElementById("tauri-discord-rpc-setting");
        if (dCard) {
          waitObserver.disconnect();
          window._oaUpdaterWaitObserver = null;
          setTimeout(() => injectUpdaterSetting(), 50);
        }
      });
    });
    window._oaUpdaterWaitObserver = waitObserver;
    waitObserver.observe(document.body, { childList: true, subtree: true });
    return;
  }

  const hashes = getUpdaterSvelteHashes();
  const dropdownHashes = getDropdownSvelteHashes();

  // Tek Birleştirilmiş Kart: Güncelleme Ayarları (Açılır expandable formatında)
  const settingsCard = document.createElement("div");
  settingsCard.id = "tauri-updater-settings-card";
  // Sitenin native expander'ı "space-between" kullanır (expandable değil)
  settingsCard.className = `expander direction-down expandable ${hashes.expanderHash || "svelte-1b1dfzj"}`;
  settingsCard.setAttribute("role", "region");

  // Güncelleme kartı listenin EN ALTINDA olmalı (Discord RPC → Süper
  // Bildirimler → Süper Açılış → Güncelleme). Süper Açılış kartı varsa onun
  // ardına, yoksa Süper Bildirimler'in, o da yoksa Discord RPC'nin ardına
  // enjekte edilir. Süper Açılış'ın kendi enjeksiyonu da (bkz.
  // super-opening.js -> injectSuperOpeningSetting) AYNI mantıkla Güncelleme
  // kartını değil yalnızca Süper Bildirimler'i tercih ediyor — hangisi önce
  // çalışırsa çalışsın, `X.after(Y)` çağrısı Y'yi X'in HEMEN ardına koyup
  // varsa X'in eski bir sonraki kardeşini Y'nin ardına iteceği için son
  // sıralama her koşulda doğru çıkıyor (bkz. yorumdaki iki senaryo).
  const updaterAnchor =
    document.getElementById("tauri-super-opening-setting") ||
    document.getElementById("tauri-super-notifications-setting") ||
    discordCard;
  updaterAnchor.after(settingsCard);

  // Kart HTML Oluşturma ve Olayları Bağlama
  const isEnabled = localStorage.getItem("tauri-updater-auto-check") !== "false";
  const activeChannel = localStorage.getItem("tauri-updater-channel") || "release";
  
  if (window.__TAURI__) {
    window.__TAURI__.core.invoke("get_app_version").then(ver => {
      settingsCard.innerHTML = buildSettingsCardHTML(hashes, dropdownHashes, isEnabled, activeChannel, ver);
      bindSettingsCardEvents(settingsCard, hashes);
    }).catch(() => {
      settingsCard.innerHTML = buildSettingsCardHTML(hashes, dropdownHashes, isEnabled, activeChannel, "1.0.2-beta-02");
      bindSettingsCardEvents(settingsCard, hashes);
    });
  } else {
    settingsCard.innerHTML = buildSettingsCardHTML(hashes, dropdownHashes, isEnabled, activeChannel, "1.0.2-beta-02");
    bindSettingsCardEvents(settingsCard, hashes);
  }
}

function findScrollParent(node) {
  if (!node) return document.documentElement;
  let parent = node.parentNode;
  while (parent && parent !== document.body && parent !== document.documentElement) {
    if (parent.scrollHeight > parent.clientHeight) {
      const style = window.getComputedStyle(parent);
      if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
        return parent;
      }
    }
    parent = parent.parentNode;
  }
  return document.documentElement;
}

function bindSettingsCardEvents(card, hashes) {
  const header = card.querySelector("#tauri-updater-settings-header");
  const content = card.querySelector("#tauri-updater-settings-content");
  const chevron = card.querySelector("#tauri-updater-settings-chevron");
  
  const toggle = card.querySelector("#tauri-updater-auto-check-toggle");
  const statusText = card.querySelector("#tauri-updater-auto-check-status-text");
  
  const dropdownWrapper = card.querySelector("#tauri-updater-dropdown-wrapper");
  const dropdownBtn = card.querySelector("#tauri-updater-dropdown-btn");
  const dropdownMenu = card.querySelector("#tauri-updater-dropdown-menu");
  const selectedChannelText = card.querySelector("#tauri-updater-selected-channel");

  if (!header || !content) return;

  // Header Tıklama Olayı (Görünüm Ayarları accordion gibi çalışır)
  header.addEventListener("click", () => {
    const isExpanded = card.classList.contains("expanded");
    
    // Menü açıksa ve accordion kapanıyorsa menüyü de kapat
    const currentMenu = document.getElementById("tauri-updater-dropdown-menu") || dropdownMenu;
    if (currentMenu) {
      currentMenu.style.setProperty("display", "none", "important");
    }
    if (dropdownWrapper) {
      dropdownWrapper.classList.remove("open");
    }

    // Yükseklik animasyonu hazırlıkları (Fluent Animasyon Eğrisi ile)
    content.style.setProperty("transition", "height 0.25s cubic-bezier(0.55, 0, 0.1, 1)", "important");
    content.style.setProperty("overflow", "hidden", "important");

    if (isExpanded) {
      // Kapanış Animasyonu
      const currentHeight = content.scrollHeight;
      content.style.setProperty("height", `${currentHeight}px`, "important");
      
      // Force reflow
      content.offsetHeight;
      
      card.classList.remove("expanded");
      header.setAttribute("aria-expanded", "false");
      content.style.setProperty("height", "0px", "important");

      // Animasyon bittiğinde display none yap
      setTimeout(() => {
        if (!card.classList.contains("expanded")) {
          content.style.display = "none";
        }
      }, 250);
    } else {
      // Açılış Animasyonu
      content.style.display = "block";
      content.style.setProperty("height", "0px", "important");
      
      // Force reflow
      content.offsetHeight;
      
      card.classList.add("expanded");
      header.setAttribute("aria-expanded", "true");
      
      const targetHeight = content.scrollHeight;
      content.style.setProperty("height", `${targetHeight}px`, "important");

      // Dynamic real-time auto-scroll during the transition to prevent any scroll lock
      const scrollParent = findScrollParent(card);
      if (scrollParent) {
        let startTime = null;
        const duration = 250; // duration of CSS transition in ms
        
        function scrollStep(timestamp) {
          if (!startTime) startTime = timestamp;
          const elapsed = timestamp - startTime;
          
          const cardRect = card.getBoundingClientRect();
          const parentRect = (scrollParent === document.documentElement || scrollParent === document.body)
            ? { bottom: window.innerHeight }
            : scrollParent.getBoundingClientRect();
            
          if (cardRect.bottom > parentRect.bottom) {
            const diff = cardRect.bottom - parentRect.bottom;
            if (scrollParent === document.documentElement || scrollParent === document.body) {
              window.scrollBy(0, diff);
            } else {
              scrollParent.scrollTop += diff;
            }
          }
          
          if (elapsed < duration && card.classList.contains("expanded")) {
            requestAnimationFrame(scrollStep);
          }
        }
        requestAnimationFrame(scrollStep);
      }

      // Animasyon bittiğinde height auto yap ki dropdown menüler taşabilsin (overflow)
      setTimeout(() => {
        if (card.classList.contains("expanded")) {
          content.style.setProperty("height", "auto", "important");
          content.style.setProperty("overflow", "visible", "important");
          // Final adjustment to ensure it is fully in view
          card.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      }, 250);
    }
  });

  // Chevron Tıklama Olayı
  if (chevron) {
    chevron.addEventListener("click", (e) => {
      e.stopPropagation();
      header.click();
    });
  }

  // Toggle Olayları
  if (toggle) {
    toggle.addEventListener("click", (e) => {
      e.stopPropagation();
    });
    toggle.addEventListener("change", () => {
      const isChecked = toggle.checked;
      localStorage.setItem("tauri-updater-auto-check", isChecked ? "true" : "false");
      if (statusText) {
        statusText.textContent = isChecked ? "Etkin" : "Devre Dışı";
      }
    });
  }

  // Custom Dropdown Seçici Olayları (Portal Desteği ile)
  if (dropdownBtn && dropdownMenu && dropdownWrapper) {
    const bindDropdownItemEvents = (menuEl) => {
      const items = menuEl.querySelectorAll(".combo-box-item");
      items.forEach(item => {
        const newCb = (e) => {
          e.stopPropagation();
          const selectedChan = item.getAttribute("data-val");
          localStorage.setItem("tauri-updater-channel", selectedChan);
          
          const chanDisplay = selectedChan.charAt(0).toUpperCase() + selectedChan.slice(1);
          if (selectedChannelText) {
            selectedChannelText.textContent = chanDisplay;
          }

          items.forEach(i => {
            const val = i.getAttribute("data-val");
            if (val === selectedChan) {
              i.classList.add("selected");
            } else {
              i.classList.remove("selected");
            }
          });

          const actionDesc = document.getElementById("tauri-updater-action-desc");
          if (actionDesc) {
            if (window.__TAURI__) {
              window.__TAURI__.core.invoke("get_app_version").then(ver => {
                actionDesc.innerHTML = `Mevcut Sürüm: <span style="font-weight:600;color:#fff;">v${ver}</span> (${chanDisplay}). Güncellemeleri kontrol edin.`;
              }).catch(() => {
                actionDesc.innerHTML = `Mevcut Sürüm: <span style="font-weight:600;color:#fff;">v1.0.2-beta-02</span> (${chanDisplay}). Güncellemeleri kontrol edin.`;
              });
            } else {
              actionDesc.innerHTML = `Mevcut Sürüm: <span style="font-weight:600;color:#fff;">v1.0.2-beta-02</span> (${chanDisplay}). Güncellemeleri kontrol edin.`;
            }
          }

          dropdownWrapper.classList.remove("open");
          menuEl.style.setProperty("display", "none", "important");
        };

        item.removeEventListener("click", item._clickFn);
        item._clickFn = newCb;
        item.addEventListener("click", newCb);
      });
    };

    dropdownBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const isOpen = dropdownWrapper.classList.contains("open");
      
      // Portal edilmiş güncel menüyü bul
      const currentMenu = document.getElementById("tauri-updater-dropdown-menu") || dropdownMenu;

      if (isOpen) {
        dropdownWrapper.classList.remove("open");
        currentMenu.style.setProperty("display", "none", "important");
      } else {
        dropdownWrapper.classList.add("open");
        openDropdownMenu(dropdownWrapper);
        bindDropdownItemEvents(currentMenu);
      }
    });

    // Herhangi bir yere tıklandığında dropdown'ı kapat
    document.addEventListener("click", () => {
      const currentMenu = document.getElementById("tauri-updater-dropdown-menu") || dropdownMenu;
      dropdownWrapper.classList.remove("open");
      currentMenu.style.setProperty("display", "none", "important");
    });
  }

  // Manuel Denetim (Uygulamayı Güncelle) Olayları
  const checkBtn = card.querySelector("#tauri-updater-check-btn");
  if (checkBtn) {
    checkBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      checkBtn.disabled = true;
      checkBtn.innerHTML = `Denetleniyor...`;
      
      try {
        const channel = localStorage.getItem("tauri-updater-channel") || "release";
        const res = await window.__TAURI__.core.invoke("updater_check", { channel, force: true });
        
        if (res.available) {
          showUpdateModal(res.version, res.body, res.date, res.sourceChannelLabel);
          checkBtn.innerHTML = `Güncelleme Var`;
          checkBtn.disabled = false;
        } else {
          checkBtn.innerHTML = `Güncel`;
          setTimeout(() => {
            checkBtn.disabled = false;
            checkBtn.innerHTML = `Güncellemeleri Denetle`;
          }, 2000);
        }
      } catch (err) {
        console.error("[Updater] Check error:", err);
        checkBtn.innerHTML = `Hata Oluştu`;
        setTimeout(() => {
          checkBtn.disabled = false;
          checkBtn.innerHTML = `Güncellemeleri Denetle`;
        }, 2000);
      }
    });
  }
}

function showProgressPanel() {
  const panel = document.getElementById("tauri-updater-progress-panel");
  if (panel) {
    panel.style.display = "block";
    updateProgress(0);
  }
}

function updateProgress(percent) {
  const bar = document.getElementById("tauri-updater-progress-bar");
  const text = document.getElementById("tauri-updater-percent-text");
  if (bar) bar.style.width = `${percent}%`;
  if (text) text.textContent = `${percent}%`;
}

function updateStatus(message, type = "info") {
  const text = document.getElementById("tauri-updater-status-text");
  if (!text) return;
  text.textContent = message;
  
  if (type === "error") {
    text.style.color = "#ff7b72";
  } else if (type === "success") {
    text.style.color = "#56d364";
  } else {
    text.style.color = "#fff";
  }
}

// Güncelleme Modalı için Bağımsız CSS
// Site build'i her yenilendiğinde Svelte hash class'ları (svelte-f1dwd4, svelte-cc3kyp, vs.)
// değiştiği için bu modal artık siteden çekilen o class'lara güvenemiyor.
// OpenAnime-Theme/src/lib/AboutDialog.svelte kendi başına aynı tasarımı üreten
// bağımsız bir stil bloğuna sahip; bu blok buraya birebir taşındı (id ile scope'lanmış).
function injectModalStyles() {
  if (document.getElementById("tauri-updater-modal-styles")) return;

  const styleEl = document.createElement("style");
  styleEl.id = "tauri-updater-modal-styles";
  styleEl.textContent = `
    #tauri-updater-modal-overlay {
      display: flex;
      align-items: center;
      justify-content: center;
      background-color: var(--fds-smoke-background-default, rgba(0, 0, 0, 0.45));
      padding: 16px;
      box-sizing: border-box;
    }

    #tauri-updater-modal-overlay .content-dialog-container {
      max-width: 600px;
      width: 100%;
      box-sizing: border-box;
    }

    #tauri-updater-modal-overlay .content-dialog {
      position: relative;
      width: 100%;
      max-width: 540px;
      background-color: var(--fds-solid-background-base, #202020);
      border-radius: var(--fds-overlay-corner-radius, 8px);
      border: 1px solid var(--fds-card-stroke-default, rgba(255, 255, 255, 0.08));
      box-shadow: var(--fds-dialog-shadow, 0 16px 32px rgba(0, 0, 0, 0.37));
      overflow: hidden;
      color: var(--fds-text-primary, #fff);
    }

    #tauri-updater-modal-overlay .content-dialog-body {
      display: flex;
      flex-direction: column;
      padding: 0 !important;
    }

    #tauri-updater-modal-overlay #main {
      position: relative;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background-image: url("/about-banner-base.png");
      background-size: cover;
      background-position: center;
      border-top-left-radius: var(--fds-overlay-corner-radius, 8px);
      border-top-right-radius: var(--fds-overlay-corner-radius, 8px);
      height: 10rem;
      overflow: hidden;
    }

    #tauri-updater-modal-overlay #card {
      position: relative;
      display: flex;
      align-items: center;
      gap: 1rem;
      width: fit-content;
      margin-left: 24px;
      margin-bottom: 0;
      z-index: 2;
    }

    #tauri-updater-modal-overlay #logo {
      width: 3rem;
      height: 3rem;
      flex-shrink: 0;
    }

    #tauri-updater-modal-overlay #logo img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      border-radius: var(--fds-overlay-corner-radius, 8px);
    }

    #tauri-updater-modal-overlay #info {
      display: flex;
      flex-direction: column;
      gap: 2px;
      color: var(--fds-text-primary, #ffffff);
    }

    #tauri-updater-modal-overlay #info h4 {
      margin: 0;
      font-size: 20px;
      font-weight: 600;
      color: #ffffff;
      text-shadow: 0 2px 4px rgba(0, 0, 0, 0.4);
    }

    #tauri-updater-modal-overlay #info span {
      font-size: 12px;
      color: rgba(255, 255, 255, 0.85);
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
    }

    #tauri-updater-modal-overlay #setsuki {
      position: absolute;
      right: 16px;
      bottom: 0;
      height: 100%;
      aspect-ratio: 1;
      object-fit: contain;
      user-select: none;
      pointer-events: none;
      filter: drop-shadow(0 0 0.5rem hsla(0, 0%, 0%, 0.25));
      z-index: 1;
    }

    #tauri-updater-modal-overlay #setsuki img {
      height: 100%;
      width: auto;
      object-fit: contain;
    }

    #tauri-updater-modal-overlay #content {
      padding: 24px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    #tauri-updater-modal-overlay #content h4 {
      margin: 0;
      font-size: 18px;
      font-weight: 600;
      color: var(--fds-text-primary, #ffffff);
    }

    #tauri-updater-modal-overlay #content > span {
      font-size: 13px;
      line-height: 1.5;
      color: var(--fds-text-tertiary, rgba(255, 255, 255, 0.54));
    }

    #tauri-updater-modal-overlay hr.horizontal {
      border: none;
      border-top: 1px solid var(--fds-divider-stroke-default, rgba(255, 255, 255, 0.08));
      height: 1px;
      margin: 1rem 0;
    }

    #tauri-updater-modal-overlay #buttons {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 12px;
      width: 100%;
    }

    #tauri-updater-modal-overlay .button {
      cursor: pointer;
      user-select: none;
    }

    #tauri-updater-modal-overlay .button.style-secondary {
      box-sizing: border-box;
      height: 32px;
      padding: 0 16px;
      font-size: 13px;
      border-radius: var(--fds-control-corner-radius, 4px);
      border: 1px solid var(--fds-control-stroke-default, rgba(255, 255, 255, 0.08));
      background-color: var(--fds-control-fill-default, rgba(255, 255, 255, 0.06));
      color: var(--fds-text-primary, #fff);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: background-color 0.15s ease, border-color 0.15s ease;
    }

    #tauri-updater-modal-overlay .button.style-secondary:hover {
      background-color: var(--fds-control-fill-secondary, rgba(255, 255, 255, 0.1));
      border-color: var(--fds-control-stroke-secondary, rgba(255, 255, 255, 0.12));
    }

    #tauri-updater-modal-overlay .button.style-secondary:active {
      background-color: var(--fds-control-fill-tertiary, rgba(255, 255, 255, 0.04));
      opacity: 0.8;
    }

    #tauri-updater-modal-overlay .button.style-accent {
      box-sizing: border-box;
      height: 32px;
      padding: 0 16px;
      font-size: 13px;
      border-radius: var(--fds-control-corner-radius, 4px);
      border: 1px solid transparent;
      background-color: var(--fds-accent-default, #5865f2);
      color: #fff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: background-color 0.15s ease, opacity 0.15s ease;
    }

    #tauri-updater-modal-overlay .button.style-accent:hover {
      background-color: var(--fds-accent-secondary, #4752c4);
    }

    #tauri-updater-modal-overlay .button.style-accent:active {
      opacity: 0.8;
    }

    #tauri-updater-modal-overlay .button:disabled {
      opacity: 0.5 !important;
      cursor: not-allowed !important;
    }

    #tauri-updater-modal-overlay #close-button {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      width: 48px;
      height: 48px;
      padding: 0;
      border: 1px solid var(--fds-surface-stroke-default, rgba(255, 255, 255, 0.08));
      border-radius: var(--fds-overlay-corner-radius, 8px);
      background-color: var(--fds-control-on-image-fill-default, rgba(0, 0, 0, 0.25));
      background-clip: padding-box;
      color: var(--fds-text-primary, #ffffff);
      cursor: pointer;
      flex-shrink: 0;
      transition: background-color 0.15s ease, color 0.15s ease;
    }

    #tauri-updater-modal-overlay #close-button:hover {
      background-color: var(--fds-control-on-image-fill-secondary, rgba(255, 255, 255, 0.08));
    }

    #tauri-updater-modal-overlay #close-button:active {
      background-color: var(--fds-control-on-image-fill-tertiary, rgba(255, 255, 255, 0.04));
    }
  `;
  document.head.appendChild(styleEl);
}

// Yeni Sürüm Modal / Popup Arayüzü (Açılışta otomatik çıkan)
function showUpdateModal(version, changelog, date, sourceLabel) {
  if (isUpdateInProgress) return;

  injectModalStyles();

  const overlay = document.createElement("div");
  overlay.id = "tauri-updater-modal-overlay";
  overlay.className = "content-dialog-smoke svelte-f1dwd4 darken";
  // Sitenin kendi ContentDialog'unun (fluent-svelte-extra) kullandığı süreler:
  // arka plan (smoke) 83ms fade, kart+kapatma düğmesi birlikte 167ms
  // circOut ile scale(1.05 -> 1) + fade. Eskiden burada 300ms'lik tek bir
  // opacity/translateY geçişi vardı — sitenin diyaloglarına göre gözle
  // görülür biçimde yavaş ve "cansız" duruyordu.
  overlay.style.cssText = "position: fixed !important; top: 0 !important; left: 0 !important; width: 100vw !important; height: 100vh !important; z-index: 9999999 !important; transition: opacity 0.083s ease; opacity: 0;";

  let parsedDateStr = "";
  if (date) {
    let d = new Date(date);
    if (isNaN(d.getTime())) {
      const clean = date.replace(" ", "T").replace(/\s+UTC$/, "Z").replace(/\s+[\+\-]\d{2}:?\d{2}$/, "");
      d = new Date(clean);
    }
    if (!isNaN(d.getTime())) {
      parsedDateStr = d.toLocaleDateString("tr-TR");
    }
  }
  const dateSpan = parsedDateStr ? ` - ${parsedDateStr}` : "";
  // Hiyerarşik kontrolde güncelleme kullanıcının kanalından FARKLI bir kanaldan
  // gelebilir (ör. Beta kullanıcısına Stable sürümü düşer); kaynağı göster.
  const sourceSpan = sourceLabel ? ` • ${sourceLabel} kanalından` : "";

  // openani.me'nin kendi Setsuki havuzu ve ağırlıkları (siteden 1:1 analiz
  // edildi — OpenAnime-Theme/src/lib/DialogShell.svelte). "pajamas" diğer
  // altısının dörtte biri sıklıkta çıkıyor, geri kalanı eşit ağırlıklı.
  const setsukiNames = ["sitting", "standing", "jumping", "leaning", "straight-on", "looking-down", "pajamas"];
  const setsukiWeights = [16, 16, 16, 16, 16, 16, 4];
  const setsukiPool = setsukiWeights.flatMap((weight, index) => Array(weight).fill(index));
  const randomSetsukiIndex = setsukiPool[Math.floor(Math.random() * setsukiPool.length)];
  const randomSetsuki = "/setsuki/" + setsukiNames[randomSetsukiIndex] + ".png";

  overlay.innerHTML = `
    <div id="tauri-updater-modal-wrap" class="content-dialog-container svelte-f1dwd4" style="display: flex !important; flex-direction: row !important; align-items: flex-start !important; justify-content: center !important; position: relative !important; gap: 8px !important; max-width: 600px; width: 100%; transform: scale(1.05); opacity: 0; transition: transform 0.167s cubic-bezier(0.33, 1, 0.68, 1), opacity 0.167s cubic-bezier(0.33, 1, 0.68, 1);">
      <div class="content-dialog size-max svelte-f1dwd4" role="dialog" aria-modal="true" id="about-dialog">
        <div class="content-dialog-body svelte-f1dwd4">
          <div id="main" class="fds-theme-dark svelte-cc3kyp">
            <div id="card" class="svelte-cc3kyp">
              <div class="image-wrapper no-select loaded" id="logo">
                <img alt="OpenAnime Logo" src="/favicon512_white.png">
              </div>
              <div id="info" class="fds-theme-dark svelte-cc3kyp">
                <h4 class="text-block type-subtitle svelte-9tjxrp">Yeni Sürüm Mevcut!</h4>
                <span class="text-block type-caption text-tertiary svelte-9tjxrp">Sürüm v${version}${dateSpan}${sourceSpan}</span>
              </div>
            </div>
          </div>
          <div id="content" class="svelte-cc3kyp">
            <h4 class="text-block type-subtitle svelte-9tjxrp">Sürüm Notları</h4>
            <span class="text-block type-body text-tertiary svelte-9tjxrp" style="white-space: pre-wrap; font-size: 13px; display: block; max-height: 180px; overflow-y: auto;" id="tauri-updater-changelog-content"></span>

            <!-- Progress Bölümü (İndirme Sırasında) -->
            <div id="modal-download-progress-panel" style="display: none; background: rgba(0,0,0,0.2); border-radius: 6px; padding: 12px; border: 1px solid rgba(255,255,255,0.03); margin-top: 12px;">
              <div style="display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 6px; font-family: inherit;">
                <span id="modal-updater-status-text" class="text-block type-body svelte-9tjxrp" style="font-weight: 500;">Güncelleme dosyaları indiriliyor...</span>
                <span id="modal-updater-percent-text" class="text-block type-body svelte-9tjxrp" style="color: var(--fds-accent-default, #5865f2); font-weight: 600;">0%</span>
              </div>
              <div style="width: 100%; height: 5px; background: rgba(255,255,255,0.08); border-radius: 10px; overflow: hidden;">
                <div id="modal-updater-progress-bar" style="width: 0%; height: 100%; background: var(--fds-accent-default, #5865f2); transition: width 0.1s ease; border-radius: 10px;"></div>
              </div>
            </div>

            <hr class="horizontal svelte-cc3kyp">
            
            <div id="buttons" class="svelte-cc3kyp" style="display: flex; justify-content: flex-end; gap: 12px; align-items: center;">
              <button class="button style-secondary svelte-nqc07q" id="update-cancel-btn" tabindex="0" style="cursor: pointer; border-radius: 4px; font-weight: 500; font-family: inherit;">Daha Sonra Hatırlat</button>
              <button class="button style-accent svelte-nqc07q" id="update-confirm-btn" tabindex="0" style="cursor: pointer; border-radius: 4px; font-weight: 500; display: inline-flex; align-items: center; gap: 6px; font-family: inherit;">
                İndir ve Kur
              </button>
            </div>
          </div>
        </div>
      </div>
      <button id="close-button" aria-label="Close dialog" tabindex="0" class="svelte-f1dwd4" style="cursor: pointer !important; position: static !important; width: 48px !important; height: 48px !important; display: flex !important; align-items: center !important; justify-content: center !important; flex-shrink: 0 !important;">
        <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 1024 1024" style="display: block !important;">
          <path fill="currentColor" d="M512,584.5L87.5,1009C77.5,1019 65.5,1024 51.5,1024C36.8333,1024 24.5833,1019.08 14.75,1009.25C4.91667,999.417 0,987.167 0,972.5C0,958.5 5,946.5 15,936.5L439.5,512L15,87.5C5,77.5 0,65.3334 0,51C0,44 1.33333,37.3334 4,31C6.66667,24.6667 10.3333,19.25 15,14.75C19.6667,10.25 25.1667,6.66669 31.5,4C37.8333,1.33337 44.5,0 51.5,0C65.5,0 77.5,5 87.5,15L512,439.5L936.5,15C946.5,5 958.667,0 973,0C980,0 986.583,1.33337 992.75,4C998.917,6.66669 1004.33,10.3334 1009,15C1013.67,19.6667 1017.33,25.0834 1020,31.25C1022.67,37.4167 1024,44 1024,51C1024,65.3334 1019,77.5 1009,87.5L584.5,512L1009,936.5C1019,946.5 1024,958.5 1024,972.5C1024,979.5 1022.67,986.167 1020,992.5C1017.33,998.833 1013.75,1004.33 1009.25,1009C1004.75,1013.67 999.333,1017.33 993,1020C986.667,1022.67 980,1024 973,1024C958.667,1024 946.5,1019 936.5,1009Z"></path>
        </svg>
      </button>
    </div>
  `;

  const wrap = overlay.querySelector("#tauri-updater-modal-wrap");

  const changelogContent = overlay.querySelector("#tauri-updater-changelog-content");
  if (changelogContent) {
    changelogContent.textContent = changelog || "Herhangi bir sürüm notu bulunmuyor.";
  }

  document.body.appendChild(overlay);

  // Kart VE kapatma düğmesi aynı sarmalayıcının (wrap) çocukları, dolayısıyla
  // TEK geçişle birlikte beliriyorlar — düğme kartın arkasından "zaten
  // oradaymış" gibi ayrı ayrı belirmiyor (bkz. DialogShell.svelte notu).
  //
  // Çift rAF: WebView2/WebKitGTK bazen tek rAF'ta henüz uygulanmamış ilk
  // stili (scale(1.05)/opacity:0) commit etmeden ikinci stille birleştirip
  // geçişi atlayabiliyor — ilk rAF yalnızca "boyama planlandı" demek, asıl
  // commit ikincide garanti.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      overlay.style.opacity = "1";
      wrap.style.transform = "scale(1)";
      wrap.style.opacity = "1";
    });
  });

  const close = () => {
    if (isUpdateInProgress) return;
    overlay.style.opacity = "0";
    wrap.style.transform = "scale(1.05)";
    wrap.style.opacity = "0";
    setTimeout(() => overlay.remove(), 167);
  };

  overlay.querySelector("#update-cancel-btn").addEventListener("click", () => {
    localStorage.setItem("tauri-updater-skip-version", version);
    close();
  });

  const closeBtn = overlay.querySelector("#close-button");
  if (closeBtn) {
    closeBtn.addEventListener("click", () => {
      close();
    });
  }

  const confirmBtn = overlay.querySelector("#update-confirm-btn");
  confirmBtn.addEventListener("click", async () => {
    isUpdateInProgress = true;
    confirmBtn.disabled = true;
    overlay.querySelector("#update-cancel-btn").disabled = true;
    if (closeBtn) closeBtn.style.display = "none";
    
    overlay.querySelector("#buttons").style.display = "none";
    overlay.querySelector("#modal-download-progress-panel").style.display = "block";

    try {
      await window.__TAURI__.core.invoke("updater_download");
    } catch (e) {
      console.error("[Updater] Download start error:", e);
      isUpdateInProgress = false;
      confirmBtn.disabled = false;
      overlay.querySelector("#update-cancel-btn").disabled = false;
      if (closeBtn) closeBtn.style.display = "flex";
      overlay.querySelector("#buttons").style.display = "flex";
      overlay.querySelector("#modal-download-progress-panel").style.display = "none";
      alert("İndirme işlemi başlatılamadı: " + e);
    }
  });

  activeUpdateOverlay = overlay;
  setupProgressListener(overlay);
}

function setupProgressListener(modalElement = null) {
  if (!window.__TAURI__) return;

  if (!window.hasUpdateProgressListener) {
    window.__TAURI__.event.listen("openanime://update-progress", (event) => {
      const data = event.payload;
      const percent = data.percent || 0;
      
      updateProgress(percent);
      if (data.status === "downloading") {
        updateStatus(`Güncelleme indiriliyor: %${percent}...`);
      } else if (data.status === "finished") {
        updateStatus("İndirme bitti, kuruluyor...", "success");
      } else if (data.status === "success") {
        updateStatus("Kurulum başlatıldı, uygulama kapanıyor.", "success");
      } else if (data.status === "error") {
        updateStatus(`Hata: ${data.message}`, "error");
      }

      const modalEl = activeUpdateOverlay;
      if (modalEl && document.getElementById("tauri-updater-modal-overlay")) {
        const modalBar = modalEl.querySelector("#modal-updater-progress-bar");
        const modalPercent = modalEl.querySelector("#modal-updater-percent-text");
        const modalStatus = modalEl.querySelector("#modal-updater-status-text");

        if (modalBar) modalBar.style.width = `${percent}%`;
        if (modalPercent) modalPercent.textContent = `${percent}%`;

        if (modalStatus) {
          if (data.status === "downloading") {
            modalStatus.textContent = `İndiriliyor: %${percent}...`;
          } else if (data.status === "finished") {
            modalStatus.textContent = "İndirme bitti, kuruluyor...";
            modalStatus.style.color = "#56d364";
          } else if (data.status === "success") {
            modalStatus.textContent = "Kurulum başlatıldı. Uygulama kapatılıyor...";
            modalStatus.style.color = "#56d364";
          } else if (data.status === "error") {
            modalStatus.textContent = `Hata: ${data.message}`;
            modalStatus.style.color = "#ff7b72";
            isUpdateInProgress = false;
            setTimeout(() => {
              const overlay = document.getElementById("tauri-updater-modal-overlay");
              if (overlay) overlay.remove();
            }, 3000);
          }
        }
      }
    }).catch(function(e){ console.warn("[Updater] listen hatası", e); });
    window.hasUpdateProgressListener = true;
  }
}

async function checkAutoUpdateOnStartup() {
  const autoCheck = localStorage.getItem("tauri-updater-auto-check") !== "false";
  if (!autoCheck) return;

  setTimeout(async () => {
    if (!window.__TAURI__) return;

    try {
      const channel = localStorage.getItem("tauri-updater-channel") || "release";
      const skipVersion = localStorage.getItem("tauri-updater-skip-version") || "";

      const res = await window.__TAURI__.core.invoke("updater_check", { channel });
      
      if (res.available && res.version !== skipVersion) {
        showUpdateModal(res.version, res.body, res.date, res.sourceChannelLabel);
      }
    } catch (err) {
      console.warn("[Updater] Startup auto check failed:", err);
    }
  }, 3500);
}

// Test/Debug Helper: Expose update modal to window for console testing
window.__showUpdateModalTest = showUpdateModal;

// Start progress listener and startup check directly
setupProgressListener();
checkAutoUpdateOnStartup();
}
