// ============================================================================
// 📁 MODULE: Arka Plan Müziği (Background Music) Manager & Settings UI
// ─── Description: Uygulama her açıldığında yalnızca ana ("main") pencerede
//                  seçili arka plan müziğini Tauri IPC üzerinden alıp döngüde
//                  (loop) çalar. Birden fazla yerleşik müzik sunar ve
//                  kullanıcıların kendi müziklerini (.mp3, .ts, .js, .wav,
//                  .ogg vb.) kolayca ekleyip silmesine izin verir.
//                  Bir anime izlenmeye başlandığında veya ayarlardan
//                  kapatıldığında durur ve başa sarar; tekrar aktif olduğunda
//                  baştan çalmaya başlar.
// ============================================================================

(function () {
  const BG_MUSIC_ENABLED_KEY = "tauri-bg-music-enabled";
  const BG_MUSIC_VOLUME_KEY = "tauri-bg-music-volume";
  const BG_MUSIC_TRACK_KEY = "tauri-bg-music-track-id";
  const DEFAULT_TRACK_ID = "circle-the-halls";
  const DEFAULT_VOLUME = 0.25; // Ne çok yüksek ne çok kısık — dengeli seviye
  const RESUME_DEBOUNCE_MS = 1500;

  let audioEl = null;
  let audioObjectUrl = null;
  let loadedTrackId = null;
  let loadPromise = null;
  let tracksCache = [
    { id: "circle-the-halls", name: "nekodex - circle the halls", mime: "audio/mpeg", builtin: true },
    { id: "hacker-music", name: "Hacker Müziği", mime: "audio/mpeg", builtin: true },
  ];

  let isAnimePlaying = false;
  let resumeTimer = null;
  let gestureListenerAttached = false;
  let mainWindowConfirmed = null;

  function isMainWindowSync() {
    try {
      const label =
        window.__TAURI_INTERNALS__ &&
        window.__TAURI_INTERNALS__.metadata &&
        window.__TAURI_INTERNALS__.metadata.currentWindow &&
        window.__TAURI_INTERNALS__.metadata.currentWindow.label;
      if (typeof label === "string") {
        return label === "main";
      }
    } catch (_) {}
    return null;
  }

  function isEnabled() {
    try {
      const val = localStorage.getItem(BG_MUSIC_ENABLED_KEY);
      if (val === null) return true;
      return val === "1" || val === "true";
    } catch (_) {
      return true;
    }
  }

  function setEnabled(enabled) {
    try {
      localStorage.setItem(BG_MUSIC_ENABLED_KEY, enabled ? "1" : "0");
    } catch (_) {}
  }

  function getVolume() {
    try {
      const raw = localStorage.getItem(BG_MUSIC_VOLUME_KEY);
      if (raw === null) return DEFAULT_VOLUME;
      const num = parseFloat(raw);
      if (!Number.isFinite(num)) return DEFAULT_VOLUME;
      return Math.max(0, Math.min(1, num));
    } catch (_) {
      return DEFAULT_VOLUME;
    }
  }

  function setVolume(vol) {
    const clamped = Math.max(0, Math.min(1, vol));
    try {
      localStorage.setItem(BG_MUSIC_VOLUME_KEY, String(clamped));
    } catch (_) {}
    if (audioEl) {
      audioEl.volume = clamped;
    }
  }

  function getActiveTrackId() {
    try {
      return localStorage.getItem(BG_MUSIC_TRACK_KEY) || DEFAULT_TRACK_ID;
    } catch (_) {
      return DEFAULT_TRACK_ID;
    }
  }

  function setActiveTrackId(id) {
    try {
      localStorage.setItem(BG_MUSIC_TRACK_KEY, id || DEFAULT_TRACK_ID);
    } catch (_) {}
  }

  function findTrackMeta(trackId) {
    return (
      tracksCache.find((t) => t.id === trackId) ||
      tracksCache[0] || { id: DEFAULT_TRACK_ID, name: "nekodex - circle the halls", mime: "audio/mpeg", builtin: true }
    );
  }

  async function waitForTauriCore(maxTries = 25) {
    let tries = 0;
    while (!(window.__TAURI__ && window.__TAURI__.core) && tries < maxTries) {
      await new Promise((r) => setTimeout(r, 200));
      tries++;
    }
    return !!(window.__TAURI__ && window.__TAURI__.core);
  }

  async function refreshTracks() {
    if (!(await waitForTauriCore())) return tracksCache;
    try {
      const list = await window.__TAURI__.core.invoke("list_bg_music_tracks");
      if (Array.isArray(list) && list.length > 0) {
        tracksCache = list;
      }
    } catch (e) {
      console.warn("[BgMusic] Müzik listesi alınamadı:", e);
    }
    return tracksCache;
  }

  function disposeAudio() {
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.removeAttribute("src");
        audioEl.load();
      } catch (_) {}
      audioEl = null;
    }
    if (audioObjectUrl) {
      try {
        URL.revokeObjectURL(audioObjectUrl);
      } catch (_) {}
      audioObjectUrl = null;
    }
    loadedTrackId = null;
    loadPromise = null;
  }

  function isOverlayVideo(v) {
    try {
      return !!(v && v.closest && v.closest("#super-opening-overlay"));
    } catch (_) {
      return false;
    }
  }

  function isWatchRoute() {
    const p = window.location.pathname || "";
    return (
      p.includes("/watch") ||
      p.includes("/episode") ||
      p.includes("/izle") ||
      p.includes("/player") ||
      /\/anime\/[^/]+\/\d+/.test(p)
    );
  }

  const trackedVideos = new Set();

  function isAnimeVideoPlaying(v) {
    try {
      if (!v || v.tagName !== "VIDEO") return false;
      if (isOverlayVideo(v)) return false;
      if (v.paused || v.ended) return false;
      if (v.muted && !isWatchRoute()) return false;
      return true;
    } catch (_) {
      return false;
    }
  }

  function detectAnimePlaying() {
    if (window.__NATIVE_PLAYER_ACTIVE__ === true) {
      return true;
    }
    try {
      const vids = document.querySelectorAll("video");
      for (let i = 0; i < vids.length; i++) {
        if (isAnimeVideoPlaying(vids[i])) return true;
      }
    } catch (_) {}

    let playing = false;
    trackedVideos.forEach((v) => {
      if (isAnimeVideoPlaying(v)) {
        playing = true;
      } else if (!v.isConnected) {
        trackedVideos.delete(v);
      }
    });
    return playing;
  }

  function attachGestureRetry() {
    if (gestureListenerAttached) return;
    gestureListenerAttached = true;

    const retry = () => {
      gestureListenerAttached = false;
      document.removeEventListener("pointerdown", retry, true);
      document.removeEventListener("keydown", retry, true);
      if (isEnabled() && !isAnimePlaying && audioEl && audioEl.paused) {
        audioEl.play().catch(() => {});
      }
    };

    document.addEventListener("pointerdown", retry, { capture: true, once: true });
    document.addEventListener("keydown", retry, { capture: true, once: true });
  }

  async function ensureAudioLoaded(forceTrackId) {
    const wantedId = forceTrackId || getActiveTrackId();

    if (audioEl && loadedTrackId === wantedId) return audioEl;
    if (mainWindowConfirmed === false) return null;

    const syncCheck = isMainWindowSync();
    if (syncCheck === false) {
      mainWindowConfirmed = false;
      return null;
    }

    // Farklı parça seçildiyse eskisini temizle
    if (loadedTrackId && loadedTrackId !== wantedId) {
      disposeAudio();
    }

    if (loadPromise) return loadPromise;

    loadPromise = (async () => {
      if (!(await waitForTauriCore())) return null;

      const lateCheck = isMainWindowSync();
      if (lateCheck === false) {
        mainWindowConfirmed = false;
        return null;
      }

      await refreshTracks();
      let trackMeta = tracksCache.find((t) => t.id === wantedId);
      let targetId = wantedId;
      if (!trackMeta) {
        targetId = DEFAULT_TRACK_ID;
        setActiveTrackId(targetId);
        trackMeta = findTrackMeta(targetId);
      }

      let buf;
      try {
        buf = await window.__TAURI__.core.invoke("get_bg_music_data", { trackId: targetId });
      } catch (e) {
        const msg = String(e || "");
        if (msg.toLowerCase().includes("main window")) {
          mainWindowConfirmed = false;
        } else {
          console.warn("[BgMusic] Müzik verisi alınamadı:", e);
        }
        return null;
      }

      if (!buf || !buf.byteLength) return null;

      mainWindowConfirmed = true;
      const mime = (trackMeta && trackMeta.mime) || "audio/mpeg";
      const blob = new Blob([buf], { type: mime });
      audioObjectUrl = URL.createObjectURL(blob);

      // DOM'a eklenmeyen Audio öğesi — super-opening.js freezeSite() duraklatmaz.
      const audio = new Audio(audioObjectUrl);
      audio.loop = true;
      audio.volume = getVolume();
      audio.preload = "auto";
      audioEl = audio;
      loadedTrackId = targetId;
      return audio;
    })();

    const result = await loadPromise;
    if (!result) loadPromise = null;
    return result;
  }

  function stopAndRewind() {
    if (resumeTimer) {
      clearTimeout(resumeTimer);
      resumeTimer = null;
    }
    if (!audioEl) return;
    try {
      audioEl.pause();
      audioEl.currentTime = 0;
    } catch (_) {}
  }

  async function restartAndPlay(forceTrackId) {
    if (!isEnabled() || isAnimePlaying) return;
    const audio = await ensureAudioLoaded(forceTrackId);
    if (!audio) return;
    if (!isEnabled() || isAnimePlaying) {
      stopAndRewind();
      return;
    }
    try {
      audio.volume = getVolume();
      audio.currentTime = 0;
      const p = audio.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {
          attachGestureRetry();
        });
      }
    } catch (_) {}
  }

  function evaluatePlayback() {
    const playingNow = detectAnimePlaying();

    if (playingNow) {
      if (resumeTimer) {
        clearTimeout(resumeTimer);
        resumeTimer = null;
      }
      if (!isAnimePlaying) {
        isAnimePlaying = true;
        stopAndRewind();
      }
      return;
    }

    if (isAnimePlaying) {
      if (resumeTimer) return;
      resumeTimer = setTimeout(() => {
        resumeTimer = null;
        if (!detectAnimePlaying()) {
          isAnimePlaying = false;
          if (isEnabled()) {
            restartAndPlay();
          }
        }
      }, RESUME_DEBOUNCE_MS);
    }
  }

  function onMediaEvent(e) {
    const t = e && e.target;
    if (t && t.tagName === "VIDEO" && !isOverlayVideo(t)) {
      trackedVideos.add(t);
    }
    evaluatePlayback();
  }

  const MEDIA_EVENTS = ["play", "playing", "pause", "ended", "emptied", "waiting", "loadeddata"];
  MEDIA_EVENTS.forEach((ev) => {
    document.addEventListener(ev, onMediaEvent, { capture: true, passive: true });
  });

  setInterval(evaluatePlayback, 1500);

  async function initBgMusic() {
    if (isMainWindowSync() === false) {
      mainWindowConfirmed = false;
      return;
    }
    isAnimePlaying = detectAnimePlaying();
    await refreshTracks();
    if (isEnabled() && !isAnimePlaying) {
      await restartAndPlay();
    }
  }

  window.addEventListener("beforeunload", () => {
    disposeAudio();
  });

  // ──────────────────────────────────────────────────────────────────────────
  // ⚙️ NATIVE SETTINGS CARD INJECTION (/settings)
  // ──────────────────────────────────────────────────────────────────────────

  function getSettingsHashes(refCard) {
    const fallback = {
      headerHash: "svelte-1b1dfzj",
      iconHash: "svelte-1b1dfzj",
      headerTitleHash: "svelte-1b1dfzj",
      itemHeaderHash: "svelte-ndcra2",
      textBlockHash: "svelte-9tjxrp",
      toggleContainerHash: "svelte-wpiyrh",
      toggleInputHash: "svelte-wpiyrh",
      comboBoxHash: "svelte-wggw9f",
      buttonHash: "svelte-nqc07q",
      dropdownHash: "svelte-wggw9f",
      itemHash: "svelte-rf2sr5",
    };

    if (!refCard) return fallback;

    const getSvelteClass = (el) => {
      if (!el) return "";
      const cls = Array.from(el.classList).find((c) => c.startsWith("svelte-"));
      return cls || "";
    };

    const existingToggle = document.querySelector(".toggle-switch-container");
    const existingInput = document.querySelector("input.toggle-switch");
    const dd =
      typeof getDiscordDropdownHashes === "function"
        ? getDiscordDropdownHashes()
        : {};

    return {
      headerHash: getSvelteClass(refCard.querySelector(".expander-header")) || fallback.headerHash,
      iconHash: getSvelteClass(refCard.querySelector(".expander-icon")) || fallback.iconHash,
      headerTitleHash: getSvelteClass(refCard.querySelector(".expander-header-title")) || fallback.headerTitleHash,
      itemHeaderHash: getSvelteClass(refCard.querySelector(".item-header")) || fallback.itemHeaderHash,
      textBlockHash: getSvelteClass(refCard.querySelector(".text-block")) || fallback.textBlockHash,
      toggleContainerHash: getSvelteClass(existingToggle) || fallback.toggleContainerHash,
      toggleInputHash: getSvelteClass(existingInput) || fallback.toggleInputHash,
      comboBoxHash: dd.comboBoxHash || fallback.comboBoxHash,
      buttonHash: dd.buttonHash || fallback.buttonHash,
      dropdownHash: dd.dropdownHash || fallback.dropdownHash,
      itemHash: dd.itemHash || fallback.itemHash,
    };
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function buildTrackMenuItemsHTML(activeId, itemHash) {
    return tracksCache
      .map(
        (t) => `
      <li tabindex="0" class="combo-box-item ${itemHash} ${t.id === activeId ? "selected" : ""}" role="option" data-val="${escapeHtml(t.id)}">
        <span class="${itemHash}" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block;">
          ${escapeHtml(t.name)}${t.builtin ? "" : " (Özel)"}
        </span>
      </li>
    `
      )
      .join("");
  }

  function buildBgMusicCardHTML(enabled, volume, activeTrack, hashes) {
    const volPct = Math.round(volume * 100);
    // Fluent UI Music Note 2 (tek path, dolgulu — site CSS stroke'u doldurduğu için stroke KULLANILMAZ)
    const musicIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M20.228 2.275a1 1 0 0 1 .272.683v12.54a3.5 3.5 0 1 1-1.5-2.874V7.319l-9 2.454v8.725a3.5 3.5 0 1 1-1.5-2.874V6.5a1 1 0 0 1 .736-.965l10-2.727a1 1 0 0 1 .992.467ZM10.5 8.152l9-2.455V4.253l-9 2.454v1.445ZM6.5 16.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm10.5-3a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z"/></svg>`;
    const plusIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M11.75 3a.75.75 0 0 1 .743.648l.007.102V11h7.25a.75.75 0 0 1 .102 1.493l-.102.007H12.5v7.25a.75.75 0 0 1-1.493.102L11 19.75V12.5H3.75a.75.75 0 0 1-.102-1.493L3.75 11H11V3.75A.75.75 0 0 1 11.75 3Z"/></svg>`;
    const trashIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a3 3 0 0 1 2.995 2.824L15 5h4.25a.75.75 0 0 1 .102 1.493l-.102.007h-.847l-.742 12.142A3.5 3.5 0 0 1 14.167 22H9.833a3.5 3.5 0 0 1-3.494-3.358L5.597 6.5H4.75a.75.75 0 0 1-.102-1.493L4.75 5H9a3 3 0 0 1 3-3Zm4.9 4.5H7.1l.736 12.05A2 2 0 0 0 9.833 20.5h4.334a2 2 0 0 0 1.996-1.95L16.9 6.5ZM10.25 9.5a.75.75 0 0 1 .743.648L11 10.25v6a.75.75 0 0 1-1.493.102L9.5 16.25v-6a.75.75 0 0 1 .75-.75Zm3.5 0a.75.75 0 0 1 .743.648l.007.102v6a.75.75 0 0 1-1.493.102L13 16.25v-6a.75.75 0 0 1 .75-.75ZM12 3.5A1.5 1.5 0 0 0 10.5 5h3A1.5 1.5 0 0 0 12 3.5Z"/></svg>`;

    return `
      <h>
        <div role="button" id="tauri-bg-music-header" class="expander-header ${hashes.headerHash}" aria-expanded="false" tabindex="-1">
          <div class="expander-icon ${hashes.iconHash}" style="display:flex;align-items:center;justify-content:center;">
            ${musicIconSvg}
          </div>
          <span class="expander-header-title ${hashes.headerTitleHash}">
            <div class="item-header ${hashes.itemHeaderHash}">
              <span class="text-block type-body ${hashes.textBlockHash}">Arka Plan Müziği</span>
              <span class="text-block type-caption text-secondary ${hashes.textBlockHash}" id="tauri-bg-music-subtitle">${escapeHtml(activeTrack.name)} — yalnızca ana pencerede, anime izlerken durur.</span>
            </div>
          </span>
          <div style="display:flex;align-items:center;gap:12px;flex-shrink:0;pointer-events:auto;" id="tauri-bg-music-header-actions">
            <span class="text-block type-body ${hashes.textBlockHash}" id="tauri-bg-music-status-text" style="min-width:66px;text-align:right;">
              ${enabled ? "Etkin" : "Devre Dışı"}
            </span>
            <label class="toggle-switch-container ${hashes.toggleContainerHash}" style="pointer-events:auto;cursor:pointer;">
              <input
                class="toggle-switch ${hashes.toggleInputHash}"
                type="checkbox"
                id="tauri-bg-music-toggle"
                ${enabled ? "checked" : ""}
              />
            </label>
          </div>
          <button class="expander-chevron ${hashes.headerHash}" type="button" tabindex="-1" id="tauri-bg-music-chevron" style="pointer-events:auto;cursor:pointer;">
            <svg class="${hashes.headerHash}" xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 12 12" style="display:block;">
              <path fill="currentColor" d="M2.14645 4.64645C2.34171 4.45118 2.65829 4.45118 2.85355 4.64645L6 7.79289L9.14645 4.64645C9.34171 4.45118 9.65829 4.45118 9.85355 4.64645C10.0488 4.84171 10.0488 5.15829 9.85355 5.35355L6.35355 8.85355C6.15829 9.04882 5.84171 9.04882 5.64645 8.85355L2.14645 5.35355C1.95118 5.15829 1.95118 4.84171 2.14645 4.64645Z"></path>
            </svg>
          </button>
        </div>
      </h>

      <div class="expander-content-anchor ${hashes.headerHash}" id="tauri-bg-music-content" style="display:none;">
        <div class="expander-content ${hashes.headerHash}">
          <div class="expander-content ${hashes.itemHeaderHash}">

            <div class="item ${hashes.itemHeaderHash}" style="overflow:visible;align-items:center;gap:12px;">
              <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;">
                <span class="text-block type-body ${hashes.textBlockHash}">Çalınacak Müzik</span>
                <span class="text-block type-caption text-secondary ${hashes.textBlockHash}" id="tauri-bg-music-feedback">MP3, TS, JS, WAV, OGG, M4A, FLAC ve WebM desteklenir.</span>
              </div>
              <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                <div class="combo-box ${hashes.comboBoxHash}" id="tauri-bg-music-dropdown-wrapper" style="position:relative !important;flex-shrink:0;">
                  <button class="button style-standard combo-box-button ${hashes.buttonHash}" tabindex="0" type="button" id="tauri-bg-music-dropdown-btn" style="pointer-events:auto;width:230px !important;min-width:230px !important;white-space:nowrap !important;" aria-haspopup="listbox">
                    <span class="combo-box-label ${hashes.comboBoxHash}" id="tauri-bg-music-dropdown-label" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:inline-block;max-width:100%;">${escapeHtml(activeTrack.name)}</span>
                    <svg aria-hidden="true" class="combo-box-icon ${hashes.comboBoxHash}" xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">
                      <path fill="currentColor" d="M8.36612 16.1161C7.87796 16.6043 7.87796 17.3957 8.36612 17.8839L23.1161 32.6339C23.6043 33.122 24.3957 33.122 24.8839 32.6339L39.6339 17.8839C40.122 17.3957 40.122 16.6043 39.6339 16.1161C39.1457 15.628 38.3543 15.628 37.8661 16.1161L24 29.9822L10.1339 16.1161C9.64573 15.628 8.85427 15.628 8.36612 16.1161Z"></path>
                    </svg>
                  </button>
                  <ul id="tauri-bg-music-dropdown-menu" role="listbox" class="combo-box-dropdown ${hashes.dropdownHash} acrylic" style="display:none;">
                    ${buildTrackMenuItemsHTML(activeTrack.id, hashes.itemHash)}
                  </ul>
                </div>
                <button class="button style-standard ${hashes.buttonHash}" type="button" id="tauri-bg-music-add-btn" title="Kendi müziğini ekle (.mp3, .ts, .js, .wav, .ogg...)" style="pointer-events:auto;display:flex;align-items:center;gap:6px;padding:0 12px;height:32px;white-space:nowrap;">
                  ${plusIconSvg}
                  <span>Ekle</span>
                </button>
                <button class="button style-standard ${hashes.buttonHash}" type="button" id="tauri-bg-music-remove-btn" title="Seçili özel müziği sil" style="pointer-events:auto;display:${activeTrack.builtin ? "none" : "flex"};align-items:center;justify-content:center;width:32px;min-width:32px;height:32px;padding:0;">
                  ${trashIconSvg}
                </button>
              </div>
            </div>

            <div class="item ${hashes.itemHeaderHash}" style="align-items:center;gap:12px;">
              <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;">
                <span class="text-block type-body ${hashes.textBlockHash}">Ses Seviyesi</span>
                <span class="text-block type-caption text-secondary ${hashes.textBlockHash}">Arka plan müziğinin yüksekliğini ayarlayın.</span>
              </div>
              <div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">
                <input
                  type="range"
                  id="tauri-bg-music-volume"
                  min="0"
                  max="100"
                  step="1"
                  value="${volPct}"
                  style="width:160px;cursor:pointer;accent-color:var(--fds-accent-default, #60cdff);"
                />
                <span class="text-block type-body ${hashes.textBlockHash}" id="tauri-bg-music-vol-label" style="min-width:38px;text-align:right;">%${volPct}</span>
              </div>
            </div>

          </div>
        </div>
      </div>
    `;
  }

  function openTrackDropdownMenu(wrapper) {
    const menu = wrapper.querySelector("#tauri-bg-music-dropdown-menu");
    if (!menu) return;
    const items = Array.from(menu.querySelectorAll(".combo-box-item"));
    const selectedIndex = items.findIndex((item) => item.classList.contains("selected"));
    const activeIndex = selectedIndex !== -1 ? selectedIndex : 0;
    const btnWidth = wrapper.querySelector(".combo-box-button")?.offsetWidth || 230;
    const offset = 0.2 - activeIndex * 36;

    menu.style.setProperty("--fds-menu-offset", `${offset}px`, "important");
    menu.style.setProperty("top", "36px", "important");
    menu.style.setProperty("left", "0", "important");
    menu.style.setProperty("width", `${btnWidth + 8}px`, "important");
    menu.style.setProperty("min-width", `${btnWidth + 8}px`, "important");
    menu.style.setProperty("max-height", "256px", "important");
    menu.style.setProperty("overflow-y", "auto", "important");
    menu.style.setProperty("position", "absolute", "important");
    menu.style.setProperty("display", "block", "important");
    menu.style.setProperty("z-index", "1000", "important");
  }

  async function injectBgMusicSetting() {
    if (document.getElementById("tauri-bg-music-setting")) return;
    if (!window.location.pathname.includes("/settings")) return;

    const refCard =
      document.getElementById("tauri-super-opening-setting") ||
      document.getElementById("tauri-super-notifications-setting") ||
      document.getElementById("tauri-discord-rpc-setting");

    if (!refCard) return;

    await refreshTracks();
    if (document.getElementById("tauri-bg-music-setting")) return;

    const expanderHash =
      Array.from(refCard.classList).find((c) => c.startsWith("svelte-")) ||
      "svelte-1b1dfzj";
    const hashes = getSettingsHashes(refCard);
    const activeTrack = findTrackMeta(getActiveTrackId());

    const card = document.createElement("div");
    card.id = "tauri-bg-music-setting";
    card.className = `expander direction-down expandable ${expanderHash}`;
    card.setAttribute("role", "region");
    card.innerHTML = buildBgMusicCardHTML(isEnabled(), getVolume(), activeTrack, hashes);

    refCard.after(card);

    const header = card.querySelector("#tauri-bg-music-header");
    const content = card.querySelector("#tauri-bg-music-content");
    const chevron = card.querySelector("#tauri-bg-music-chevron");
    const headerActions = card.querySelector("#tauri-bg-music-header-actions");
    const subtitle = card.querySelector("#tauri-bg-music-subtitle");
    const feedback = card.querySelector("#tauri-bg-music-feedback");

    const toggle = card.querySelector("#tauri-bg-music-toggle");
    const statusText = card.querySelector("#tauri-bg-music-status-text");
    const volSlider = card.querySelector("#tauri-bg-music-volume");
    const volLabel = card.querySelector("#tauri-bg-music-vol-label");

    const dropdownWrapper = card.querySelector("#tauri-bg-music-dropdown-wrapper");
    const dropdownBtn = card.querySelector("#tauri-bg-music-dropdown-btn");
    const dropdownMenu = card.querySelector("#tauri-bg-music-dropdown-menu");
    const dropdownLabel = card.querySelector("#tauri-bg-music-dropdown-label");
    const addBtn = card.querySelector("#tauri-bg-music-add-btn");
    const removeBtn = card.querySelector("#tauri-bg-music-remove-btn");

    const DEFAULT_FEEDBACK = "MP3, TS, JS, WAV, OGG, M4A, FLAC ve WebM desteklenir.";

    function setFeedback(text, isError) {
      if (!feedback) return;
      feedback.textContent = text || DEFAULT_FEEDBACK;
      feedback.style.color = isError ? "#ff6b6b" : "";
    }

    function updateSelectedTrackUI(trackId) {
      const meta = findTrackMeta(trackId);
      if (dropdownLabel) dropdownLabel.textContent = meta.name;
      if (subtitle) subtitle.textContent = `${meta.name} — yalnızca ana pencerede, anime izlerken durur.`;
      if (removeBtn) removeBtn.style.display = meta.builtin ? "none" : "flex";
      if (dropdownMenu) {
        dropdownMenu.innerHTML = buildTrackMenuItemsHTML(meta.id, hashes.itemHash);
        bindMenuItems();
      }
    }

    function selectTrack(trackId) {
      setActiveTrackId(trackId);
      updateSelectedTrackUI(trackId);
      disposeAudio();
      if (isEnabled() && !detectAnimePlaying()) {
        isAnimePlaying = false;
        restartAndPlay(trackId);
      }
    }

    function bindMenuItems() {
      if (!dropdownMenu) return;
      dropdownMenu.querySelectorAll(".combo-box-item").forEach((item) => {
        item.addEventListener("click", (e) => {
          e.stopPropagation();
          const val = item.getAttribute("data-val");
          dropdownWrapper.classList.remove("open");
          dropdownMenu.style.setProperty("display", "none", "important");
          setFeedback(DEFAULT_FEEDBACK, false);
          if (val) selectTrack(val);
        });
      });
    }
    bindMenuItems();

    // Header tıklamalarında toggle/slider alanını yoksay
    if (headerActions) {
      headerActions.addEventListener("click", (e) => e.stopPropagation());
    }

    // Expander aç/kapat
    if (header && content) {
      header.addEventListener("click", () => {
        const isExpanded = card.classList.contains("expanded");
        if (dropdownWrapper) dropdownWrapper.classList.remove("open");
        if (dropdownMenu) dropdownMenu.style.setProperty("display", "none", "important");

        if (isExpanded) {
          card.classList.remove("expanded");
          header.setAttribute("aria-expanded", "false");
          content.style.setProperty("height", `${content.scrollHeight}px`, "important");
          content.offsetHeight;
          content.style.setProperty("height", "0px", "important");
          content.style.setProperty("overflow", "hidden", "important");
          setTimeout(() => {
            if (!card.classList.contains("expanded")) {
              content.style.setProperty("display", "none", "important");
            }
          }, 250);
        } else {
          card.classList.add("expanded");
          header.setAttribute("aria-expanded", "true");
          content.style.setProperty("display", "block", "important");
          const targetHeight = content.scrollHeight;
          content.style.setProperty("height", "0px", "important");
          content.style.setProperty("overflow", "hidden", "important");
          content.offsetHeight;
          content.style.setProperty("height", `${targetHeight}px`, "important");
          setTimeout(() => {
            if (card.classList.contains("expanded")) {
              content.style.setProperty("height", "auto", "important");
              content.style.setProperty("overflow", "visible", "important");
            }
          }, 250);
        }
      });

      if (chevron) {
        chevron.addEventListener("click", (e) => {
          e.stopPropagation();
          header.click();
        });
      }
    }

    if (dropdownBtn && dropdownMenu && dropdownWrapper) {
      dropdownBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const isOpen = dropdownWrapper.classList.contains("open");
        if (isOpen) {
          dropdownWrapper.classList.remove("open");
          dropdownMenu.style.setProperty("display", "none", "important");
        } else {
          dropdownWrapper.classList.add("open");
          openTrackDropdownMenu(dropdownWrapper);
        }
      });

      document.addEventListener("click", () => {
        dropdownWrapper.classList.remove("open");
        dropdownMenu.style.setProperty("display", "none", "important");
      });
    }

    if (addBtn) {
      addBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        if (!(await waitForTauriCore())) return;
        addBtn.disabled = true;
        try {
          const newTrack = await window.__TAURI__.core.invoke("add_custom_bg_music");
          if (newTrack && newTrack.id) {
            await refreshTracks();
            setFeedback(`Eklendi: ${newTrack.name}`, false);
            selectTrack(newTrack.id);
          }
        } catch (err) {
          const msg = String(err || "");
          if (msg !== "cancelled") {
            setFeedback(msg, true);
          }
        } finally {
          addBtn.disabled = false;
        }
      });
    }

    if (removeBtn) {
      removeBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const cur = findTrackMeta(getActiveTrackId());
        if (cur.builtin) return;
        if (!(await waitForTauriCore())) return;
        removeBtn.disabled = true;
        try {
          await window.__TAURI__.core.invoke("remove_custom_bg_music", { trackId: cur.id });
          await refreshTracks();
          setFeedback(`Silindi: ${cur.name}`, false);
          selectTrack(DEFAULT_TRACK_ID);
        } catch (err) {
          setFeedback(String(err || "Müzik silinemedi"), true);
        } finally {
          removeBtn.disabled = false;
        }
      });
    }

    if (toggle) {
      toggle.addEventListener("change", (e) => {
        e.stopPropagation();
        const checked = !!toggle.checked;
        setEnabled(checked);
        if (statusText) statusText.textContent = checked ? "Etkin" : "Devre Dışı";
        if (checked) {
          if (!detectAnimePlaying()) {
            isAnimePlaying = false;
            restartAndPlay();
          }
        } else {
          stopAndRewind();
        }
      });
    }

    if (volSlider) {
      volSlider.addEventListener("input", (e) => {
        e.stopPropagation();
        const pct = Math.max(0, Math.min(100, parseInt(volSlider.value, 10) || 0));
        setVolume(pct / 100);
        if (volLabel) volLabel.textContent = `%${pct}`;
      });
    }
  }

  function startBgMusicSettingsObserver() {
    if (!document.body) return;
    let _bgRafId = null;
    const observer = new MutationObserver(() => {
      if (!window.location.pathname.includes("/settings")) return;
      if (_bgRafId !== null) return;
      _bgRafId = requestAnimationFrame(() => {
        _bgRafId = null;
        if (window.location.pathname.includes("/settings") && !document.getElementById("tauri-bg-music-setting")) {
          injectBgMusicSetting();
        }
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });

    if (window.location.pathname.includes("/settings")) {
      injectBgMusicSetting();
    }
  }

  initBgMusic();

  if (document.body) {
    startBgMusicSettingsObserver();
  } else {
    document.addEventListener("DOMContentLoaded", startBgMusicSettingsObserver, { once: true });
  }

  window.injectBgMusicSetting = injectBgMusicSetting;
})();
