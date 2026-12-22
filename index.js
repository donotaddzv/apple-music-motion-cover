(function () {
  'use strict';

  const PLUGIN_ID = 'apple-music-motion-cover';
  const STYLE_ID = 'am-motion-styles';
  const OVERLAY_ID = 'am-mc-overlay';
  const PANEL_ID = 'am-mc-panel';
  const TOAST_ID = 'am-mc-toast';
  const MENU_SLOT = 'playerbar:menu';
  const HOST_CLASS = 'am-motion-host';
  const VIDEO_CLASS = 'am-motion-video';
  const FS_BG_LAYER_CLASS = 'am-fs-bg-layer';
  const FS_ENHANCED_CLASS = 'am-fs-enhanced';
  const FS_READY_CLASS = 'am-fs-ready';
  const FS_FULLBLEED_CLASS = 'am-fs-fullbleed';
  const FS_SOFT_EDGES_CLASS = 'am-fs-soft-edges';

  const DEFAULT_STOREFRONT = 'us';
  const MAX_CACHE_ENTRIES = 300;
  const POSITIVE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
  const NEGATIVE_TTL_MS = 7 * 24 * 60 * 60 * 1000;  // 7 days
  const TOKEN_REFRESH_MARGIN_MS = 5 * 60 * 1000;     // 5 minutes

  const ALLOWED_HOST_SUFFIXES = ['.apple.com', '.mzstatic.com'];
  const VALID_BACKDROP_MODES = ['auto', 'ambient', 'fullbleed', 'palette', 'off'];

  const DEFAULT_SETTINGS = {
    enabled: true,
    quality: '720p',        // '720p' | '1080p'
    pauseWhenPaused: false, // keep looping by default
    storefront: DEFAULT_STOREFRONT,
    fullscreenBackdrop: 'auto', // 'auto' | 'ambient' | 'fullbleed' | 'palette' | 'off'
    backdropBlur: 64,           // 30..100 px
    softCardEdges: false,       // optional edge-feathering on desktop card
    surfaces: {
      fullscreen: true,
      playerbar: true,
      albumDetail: true,
    },
  };

  const ICONS = {
    motion:
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><polygon points="10 8.5 16 12 10 15.5 10 8.5" fill="currentColor" stroke="none"/></svg>',
    close:
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    disc:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg>',
    search:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    settings:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function normalizeHex(raw) {
    if (typeof raw !== 'string') return null;
    const cleaned = raw.trim().replace(/^#/, '');
    if (!/^[0-9a-f]{6}$/i.test(cleaned)) return null;
    return `#${cleaned.toLowerCase()}`;
  }

  function parseHexRgb(hex) {
    const norm = normalizeHex(hex);
    if (!norm) return null;
    return [
      parseInt(norm.slice(1, 3), 16),
      parseInt(norm.slice(3, 5), 16),
      parseInt(norm.slice(5, 7), 16),
    ];
  }

  function clampRgbForWhiteText(rgb) {
    if (!rgb) return [12, 14, 22];
    const [r, g, b] = rgb;
    // Relative sRGB luminance (0..1)
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    if (lum <= 0.24) return [r, g, b];
    const scale = 0.24 / lum;
    return [
      Math.max(8, Math.round(r * scale)),
      Math.max(8, Math.round(g * scale)),
      Math.max(8, Math.round(b * scale)),
    ];
  }

  function extractPaletteFromFrame(frame) {
    if (!frame || typeof frame !== 'object') return null;
    const bg = normalizeHex(frame.bgColor);
    const c1 = normalizeHex(frame.textColor1);
    const c2 = normalizeHex(frame.textColor2);
    const c3 = normalizeHex(frame.textColor3);
    const c4 = normalizeHex(frame.textColor4);
    if (!bg && !c1 && !c2) return null;
    return { bg, c1, c2, c3, c4 };
  }

  function isAppleWebKit() {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const isIOS =
      /iPad|iPhone|iPod/i.test(ua) ||
      (navigator.platform === 'MacIntel' && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1);
    const isMacSafari = /Macintosh/i.test(ua) && /Safari/i.test(ua) && !/Chrome|Chromium|Edg|Android/i.test(ua);
    return isIOS || isMacSafari;
  }

  function createLoopingVideo(className) {
    const video = document.createElement('video');
    if (className) video.className = className;
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;
    video.autoplay = true;
    video.preload = 'auto';
    video.setAttribute('muted', '');
    video.setAttribute('autoplay', '');
    video.setAttribute('loop', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.setAttribute('aria-hidden', 'true');
    return video;
  }

  function isAllowedAppleUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:') return false;
      const host = parsed.hostname.toLowerCase();
      return ALLOWED_HOST_SUFFIXES.some((suffix) => {
        const bare = suffix.slice(1);
        return host === bare || host.endsWith(suffix);
      });
    } catch {
      return false;
    }
  }

  function normalizeText(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/\s*\([^)]*\)/g, ' ')
      .replace(/\s*\[[^\]]*\]/g, ' ')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function makeCacheKey(artist, album, title) {
    const a = normalizeText(artist);
    const al = normalizeText(album);
    const t = normalizeText(title);
    if (al) return `album|${a}|${al}`;
    return `track|${a}|${t}`;
  }

  function decodeJwtExpMs(token) {
    try {
      const parts = String(token || '').split('.');
      if (parts.length < 2) return 0;
      const padded = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padLen = (4 - (padded.length % 4)) % 4;
      const json = atob(padded + '='.repeat(padLen));
      const payload = JSON.parse(json);
      return typeof payload.exp === 'number' ? payload.exp * 1000 : 0;
    } catch {
      return 0;
    }
  }

  function resolveRelativeUrl(uri, baseUrl) {
    try {
      return new URL(uri, baseUrl).href;
    } catch {
      return null;
    }
  }

  function parseAttributeList(attrString) {
    const attrs = {};
    const regex = /([A-Z0-9-]+)=("([^"]*)"|[^,]*)/g;
    let match;
    while ((match = regex.exec(attrString)) !== null) {
      attrs[match[1]] = match[3] !== undefined ? match[3] : match[2];
    }
    return attrs;
  }

  function parseMasterPlaylist(m3u8Text, baseUrl) {
    const lines = String(m3u8Text || '').split(/\r?\n/);
    const variants = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line.startsWith('#EXT-X-STREAM-INF:')) continue;
      const attrs = parseAttributeList(line.slice('#EXT-X-STREAM-INF:'.length));
      let uri = null;
      for (let j = i + 1; j < lines.length; j++) {
        const next = lines[j].trim();
        if (!next || next.startsWith('#')) continue;
        uri = resolveRelativeUrl(next, baseUrl);
        i = j;
        break;
      }
      if (!uri || !isAllowedAppleUrl(uri)) continue;
      const resMatch = String(attrs.RESOLUTION || '').match(/(\d+)x(\d+)/);
      const width = resMatch ? parseInt(resMatch[1], 10) : 0;
      const height = resMatch ? parseInt(resMatch[2], 10) : 0;
      const bandwidth = parseInt(attrs.BANDWIDTH || '0', 10) || 0;
      const codecs = String(attrs.CODECS || '');
      const videoRange = String(attrs['VIDEO-RANGE'] || '').toUpperCase();
      variants.push({ uri, width, height, bandwidth, codecs, videoRange });
    }
    return variants;
  }

  function pickBestVariant(variants, maxHeight) {
    if (!variants.length) return null;
    // Prefer SDR H.264 (avc1) for universal WebView2 / WebKit / Android decoding
    const avcSdr = variants.filter((v) => /avc1/i.test(v.codecs) && (!v.videoRange || v.videoRange === 'SDR'));
    const avcAny = variants.filter((v) => /avc1/i.test(v.codecs));
    const pool = avcSdr.length ? avcSdr : avcAny.length ? avcAny : variants;

    const fitting = pool.filter((v) => (v.height || v.width) > 0 && Math.max(v.height, v.width) <= maxHeight);
    if (fitting.length) {
      fitting.sort((a, b) => (b.height * b.width - a.height * a.width) || (b.bandwidth - a.bandwidth));
      return fitting[0];
    }

    const sorted = pool.slice().sort((a, b) => (a.height * a.width - b.height * b.width) || (a.bandwidth - b.bandwidth));
    return sorted[0];
  }

  function extractVideoCodec(codecsString) {
    const parts = String(codecsString || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const videoCodec = parts.find((c) => /^(avc1|hvc1|hev1|mp4v)/i.test(c));
    return videoCodec || 'avc1.640028';
  }

  function parseMediaPlaylist(m3u8Text, baseUrl) {
    const lines = String(m3u8Text || '').split(/\r?\n/);
    let initUrl = null;
    const segments = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      if (line.startsWith('#EXT-X-MAP:')) {
        const attrs = parseAttributeList(line.slice('#EXT-X-MAP:'.length));
        if (attrs.URI) {
          const resolved = resolveRelativeUrl(attrs.URI, baseUrl);
          if (resolved && isAllowedAppleUrl(resolved)) initUrl = resolved;
        }
        continue;
      }
      if (line.startsWith('#')) continue;
      const resolved = resolveRelativeUrl(line, baseUrl);
      if (resolved && isAllowedAppleUrl(resolved)) segments.push(resolved);
    }

    return { initUrl, segments };
  }

  function scoreAlbumCandidate(item, targetArtist, targetAlbum) {
    const itemAlbum = normalizeText(item.collectionName || '');
    const itemArtist = normalizeText(item.artistName || '');
    let score = 0;

    if (targetAlbum) {
      if (itemAlbum === targetAlbum) score += 60;
      else if (itemAlbum.includes(targetAlbum) || targetAlbum.includes(itemAlbum)) score += 30;
    }

    if (targetArtist) {
      if (itemArtist === targetArtist) score += 40;
      else if (itemArtist.includes(targetArtist) || targetArtist.includes(itemArtist)) score += 20;
    }

    return score;
  }

  function waitForSourceBufferUpdate(sb, signal) {
    if (!sb.updating) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const onEnd = () => {
        cleanup();
        resolve();
      };
      const onErr = () => {
        cleanup();
        reject(new Error('SourceBuffer update error'));
      };
      const onAbort = () => {
        cleanup();
        reject(new Error('aborted'));
      };
      const cleanup = () => {
        sb.removeEventListener('updateend', onEnd);
        sb.removeEventListener('error', onErr);
        if (signal) signal.removeEventListener('abort', onAbort);
      };
      sb.addEventListener('updateend', onEnd, { once: true });
      sb.addEventListener('error', onErr, { once: true });
      if (signal) {
        if (signal.aborted) {
          cleanup();
          reject(new Error('aborted'));
          return;
        }
        signal.addEventListener('abort', onAbort, { once: true });
      }
    });
  }

  const AppleMusicMotionCover = {
    name: 'Apple Music Motion Cover',
    api: null,
    _settings: {
      ...DEFAULT_SETTINGS,
      surfaces: { ...DEFAULT_SETTINGS.surfaces },
    },
    _cache: new Map(),
    _mp4Cache: new Map(),
    _inFlight: new Map(),
    _token: null,
    _tokenExpMs: 0,
    _tokenPromise: null,
    _overlays: new Map(), // hostEl -> { video, key, variant, cleanup, abort }
    _fsBackdrop: null,    // { rootEl, layerEl, key, mode, blur, softEdges, video, abort, cleanup }
    _observer: null,
    _scanRaf: 0,
    _unsubs: [],
    _currentTrack: null,
    _isPlaying: false,
    _menuBtn: null,
    _overlayEl: null,
    _panelEl: null,
    _toastEl: null,
    _toastTimer: 0,
    _isOpen: false,
    _activeTab: 'now', // 'now' | 'search' | 'settings'
    _previewState: null, // { abort, cleanup, video }
    _searchResults: [],
    _selectedSearchItem: null,
    _destroyed: false,

    async init(api) {
      this.api = api;
      this._destroyed = false;

      await this._loadState();
      this._injectStyles();
      this._buildModal();
      this._registerMenuSlot();

      this._currentTrack = api.player.getCurrentTrack();
      this._isPlaying = Boolean(api.player.isPlaying());

      const onTrackChange = (data) => {
        this._currentTrack = data?.track || null;
        this._scheduleScan();
        if (this._isOpen && this._activeTab === 'now') {
          this._renderNowPlayingTab();
        }
      };
      const onPlayState = (data) => {
        this._isPlaying = Boolean(data?.isPlaying);
        this._syncPlaybackState();
      };
      const onVisibility = () => {
        this._syncPlaybackState();
      };
      const onKeyDown = (e) => {
        if (e.key === 'Escape' && this._isOpen) {
          this.closeUI();
        }
      };

      api.on('trackChange', onTrackChange);
      api.on('playStateChange', onPlayState);
      document.addEventListener('visibilitychange', onVisibility);
      document.addEventListener('keydown', onKeyDown);

      this._unsubs.push(() => api.off('trackChange', onTrackChange));
      this._unsubs.push(() => api.off('playStateChange', onPlayState));
      this._unsubs.push(() => document.removeEventListener('visibilitychange', onVisibility));
      this._unsubs.push(() => document.removeEventListener('keydown', onKeyDown));

      this._startObserver();
      this._scheduleScan();
    },

    start() {
      this._settings.enabled = true;
      this._updateMenuState();
      this._scheduleScan();
    },

    stop() {
      this.closeUI();
      this._clearAllOverlays();
      this._clearFullscreenBackdrop();
    },

    destroy() {
      this._destroyed = true;
      this.closeUI();
      if (this._scanRaf) {
        cancelAnimationFrame(this._scanRaf);
        this._scanRaf = 0;
      }
      if (this._toastTimer) {
        clearTimeout(this._toastTimer);
        this._toastTimer = 0;
      }
      if (this._observer) {
        this._observer.disconnect();
        this._observer = null;
      }
      for (const off of this._unsubs.splice(0)) off();
      this._clearAllOverlays();
      this._clearFullscreenBackdrop();
      this._clearPreview();
      this._inFlight.clear();
      this._mp4Cache.clear();
      try {
        this.api?.ui?.unregisterSlot?.(MENU_SLOT);
      } catch {
        // ignore if already unregistered
      }
      this._menuBtn = null;
      document.getElementById(OVERLAY_ID)?.remove();
      document.getElementById(PANEL_ID)?.remove();
      document.getElementById(TOAST_ID)?.remove();
      document.getElementById(STYLE_ID)?.remove();
      this._overlayEl = null;
      this._panelEl = null;
      this._toastEl = null;
    },

    openUI(tab) {
      if (!this._panelEl || !this._overlayEl) this._buildModal();
      this._isOpen = true;
      this._overlayEl.classList.add('open');
      this._panelEl.classList.add('open');
      if (tab) this._activeTab = tab;
      this._switchTab(this._activeTab);
    },

    closeUI() {
      this._isOpen = false;
      this._clearPreview();
      this._overlayEl?.classList.remove('open');
      this._panelEl?.classList.remove('open');
    },

    _showToast(message) {
      if (!this._toastEl) return;
      this._toastEl.textContent = String(message);
      this._toastEl.classList.add('show');
      if (this._toastTimer) clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => {
        this._toastEl?.classList.remove('show');
      }, 2200);
    },

    async _loadState() {
      try {
        const savedSettings = await this.api.storage.get('settings');
        if (savedSettings && typeof savedSettings === 'object') {
          const s = savedSettings.surfaces && typeof savedSettings.surfaces === 'object' ? savedSettings.surfaces : {};
          this._settings = {
            enabled: typeof savedSettings.enabled === 'boolean' ? savedSettings.enabled : DEFAULT_SETTINGS.enabled,
            quality: savedSettings.quality === '1080p' ? '1080p' : '720p',
            pauseWhenPaused:
              typeof savedSettings.pauseWhenPaused === 'boolean'
                ? savedSettings.pauseWhenPaused
                : DEFAULT_SETTINGS.pauseWhenPaused,
            storefront:
              typeof savedSettings.storefront === 'string' && /^[a-z]{2}$/i.test(savedSettings.storefront)
                ? savedSettings.storefront.toLowerCase()
                : DEFAULT_STOREFRONT,
            fullscreenBackdrop: VALID_BACKDROP_MODES.includes(savedSettings.fullscreenBackdrop)
              ? savedSettings.fullscreenBackdrop
              : DEFAULT_SETTINGS.fullscreenBackdrop,
            backdropBlur:
              typeof savedSettings.backdropBlur === 'number' && Number.isFinite(savedSettings.backdropBlur)
                ? Math.min(100, Math.max(30, Math.round(savedSettings.backdropBlur)))
                : DEFAULT_SETTINGS.backdropBlur,
            softCardEdges:
              typeof savedSettings.softCardEdges === 'boolean'
                ? savedSettings.softCardEdges
                : DEFAULT_SETTINGS.softCardEdges,
            surfaces: {
              fullscreen: typeof s.fullscreen === 'boolean' ? s.fullscreen : DEFAULT_SETTINGS.surfaces.fullscreen,
              playerbar: typeof s.playerbar === 'boolean' ? s.playerbar : DEFAULT_SETTINGS.surfaces.playerbar,
              albumDetail: typeof s.albumDetail === 'boolean' ? s.albumDetail : DEFAULT_SETTINGS.surfaces.albumDetail,
            },
          };
        }
      } catch {
        // keep defaults
      }

      try {
        const savedToken = await this.api.storage.get('webplay_token');
        if (savedToken && typeof savedToken.token === 'string' && typeof savedToken.exp === 'number') {
          if (savedToken.exp - Date.now() > TOKEN_REFRESH_MARGIN_MS) {
            this._token = savedToken.token;
            this._tokenExpMs = savedToken.exp;
          }
        }
      } catch {
        // ignore
      }

      try {
        const savedCache = await this.api.storage.get('artwork_cache_v3');
        if (Array.isArray(savedCache)) {
          this._cache.clear();
          for (const entry of savedCache) {
            if (Array.isArray(entry) && typeof entry[0] === 'string' && entry[1] && typeof entry[1] === 'object') {
              this._cache.set(entry[0], entry[1]);
            }
          }
        }
      } catch {
        // ignore
      }
    },

    async _saveSettings() {
      try {
        await this.api.storage.set('settings', this._settings);
      } catch {
        // ignore storage quota/rate-limit failures
      }
    },

    async _saveCache() {
      try {
        while (this._cache.size > MAX_CACHE_ENTRIES) {
          const oldestKey = this._cache.keys().next().value;
          if (oldestKey === undefined) break;
          this._cache.delete(oldestKey);
        }
        await this.api.storage.set('artwork_cache_v3', Array.from(this._cache.entries()));
      } catch {
        // ignore
      }
    },

    _injectStyles() {
      if (document.getElementById(STYLE_ID)) return;
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = `
        :root {
          --am-accent: #fa243c;
          --am-accent-hover: #e11d34;
          --am-accent-subtle: rgba(250, 36, 60, 0.14);
        }

        .${HOST_CLASS} {
          position: relative !important;
        }
        .${VIDEO_CLASS} {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          border-radius: inherit;
          pointer-events: none;
          opacity: 0;
          transition: opacity 320ms ease;
          z-index: 2;
        }
        .${VIDEO_CLASS}.is-ready {
          opacity: 1;
        }
        @media (prefers-reduced-motion: reduce) {
          .${VIDEO_CLASS} {
            display: none !important;
          }
          .${FS_BG_LAYER_CLASS} video {
            display: none !important;
          }
        }

        /* Seamless Apple Music fullscreen background */
        .${FS_BG_LAYER_CLASS} {
          position: absolute;
          inset: 0;
          z-index: 1;
          pointer-events: none;
          overflow: hidden;
          background: rgb(var(--am-bg-rgb, 10, 12, 18));
          opacity: 0;
          transition: opacity 600ms ease, background 650ms ease;
        }
        .${FS_ENHANCED_CLASS}.${FS_READY_CLASS} > .${FS_BG_LAYER_CLASS} {
          opacity: 1;
        }
        .${FS_ENHANCED_CLASS}.${FS_READY_CLASS} > .mesh-canvas,
        .${FS_ENHANCED_CLASS}.${FS_READY_CLASS} > .mesh-fallback {
          opacity: 0 !important;
          transition: opacity 600ms ease !important;
        }
        .${FS_BG_LAYER_CLASS} .am-fs-bg-video {
          position: absolute;
          inset: -12%;
          width: 124%;
          height: 124%;
          object-fit: cover;
          filter: blur(var(--am-blur, 64px)) saturate(1.85) brightness(0.68);
          transform: scale(1.06);
          opacity: 0;
          transition: opacity 650ms ease;
          will-change: opacity;
        }
        .${FS_BG_LAYER_CLASS} .am-fs-bg-video.is-ready {
          opacity: 0.92;
        }
        .${FS_BG_LAYER_CLASS} .am-fs-palette-bg {
          position: absolute;
          inset: -15%;
          width: 130%;
          height: 130%;
          background:
            radial-gradient(circle at 22% 24%, var(--am-c1, rgba(255, 255, 255, 0.14)) 0%, transparent 56%),
            radial-gradient(circle at 78% 28%, var(--am-c2, rgba(255, 255, 255, 0.10)) 0%, transparent 58%),
            radial-gradient(circle at 45% 84%, var(--am-c3, rgba(255, 255, 255, 0.08)) 0%, transparent 62%),
            rgb(var(--am-bg-rgb, 12, 14, 22));
          opacity: 0.85;
          filter: blur(42px) saturate(1.4);
          animation: amPaletteDrift 22s ease-in-out infinite alternate;
        }
        @keyframes amPaletteDrift {
          0% { transform: translate3d(-2%, -2%, 0) scale(1.02); }
          100% { transform: translate3d(2%, 2%, 0) scale(1.08); }
        }
        .${FS_BG_LAYER_CLASS} .am-fs-tall-video {
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 68%;
          object-fit: cover;
          object-position: center top;
          opacity: 0;
          transition: opacity 550ms ease;
          -webkit-mask-image: linear-gradient(to bottom, #000 44%, rgba(0, 0, 0, 0.72) 68%, transparent 100%);
          mask-image: linear-gradient(to bottom, #000 44%, rgba(0, 0, 0, 0.72) 68%, transparent 100%);
        }
        .${FS_BG_LAYER_CLASS} .am-fs-tall-video.is-ready {
          opacity: 1;
        }
        .${FS_ENHANCED_CLASS}.${FS_READY_CLASS} > .backdrop-layer {
          background:
            radial-gradient(ellipse at 25% 42%, rgba(var(--am-bg-rgb, 10, 12, 18), 0.12) 0%, transparent 62%),
            linear-gradient(
              to bottom,
              rgba(var(--am-bg-rgb, 10, 12, 18), 0.18) 0%,
              rgba(var(--am-bg-rgb, 10, 12, 18), 0.56) 58%,
              rgba(var(--am-bg-rgb, 10, 12, 18), 0.88) 100%
            ) !important;
          transition: background 650ms ease;
        }
        .${FS_ENHANCED_CLASS}.${FS_READY_CLASS} .desktop-art-wrapper {
          box-shadow:
            0 24px 72px rgba(var(--am-bg-rgb, 0, 0, 0), 0.78),
            0 10px 30px rgba(0, 0, 0, 0.42) !important;
          transition: box-shadow 500ms ease, -webkit-mask-image 400ms ease, mask-image 400ms ease;
        }
        .${FS_ENHANCED_CLASS}.${FS_READY_CLASS}.${FS_SOFT_EDGES_CLASS} .desktop-art-wrapper {
          box-shadow: 0 24px 80px rgba(var(--am-bg-rgb, 0, 0, 0), 0.55) !important;
          -webkit-mask-image: radial-gradient(ellipse 96% 96% at 50% 50%, #000 74%, transparent 100%);
          mask-image: radial-gradient(ellipse 96% 96% at 50% 50%, #000 74%, transparent 100%);
        }
        .${FS_ENHANCED_CLASS}.${FS_FULLBLEED_CLASS}.${FS_READY_CLASS} .art-container {
          opacity: 0 !important;
          box-shadow: none !important;
          border-color: transparent !important;
          transition: opacity 450ms ease !important;
        }
        .am-mc-swatches {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-top: 2px;
        }
        .am-mc-swatch {
          width: 18px;
          height: 18px;
          border-radius: 50%;
          border: 1px solid rgba(255, 255, 255, 0.22);
          flex-shrink: 0;
        }

        /* Playerbar / menu trigger button (matches youtube-music .ytm-pb-btn) */
        .am-mc-pb-btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 7px 14px;
          border-radius: var(--radius-full, 9999px);
          border: 1px solid var(--border-color, #404040);
          background: transparent;
          color: var(--text-primary, #ffffff);
          cursor: pointer;
          font-size: var(--font-size-xs, 12px);
          font-weight: 600;
          width: 100%;
          transition: background var(--transition-fast, 150ms ease), border-color var(--transition-fast, 150ms ease);
        }
        .am-mc-pb-btn:hover {
          background: var(--bg-highlight, #3e3e3e);
          border-color: var(--am-accent, #fa243c);
        }
        .am-mc-pb-btn svg {
          color: var(--am-accent, #fa243c);
          flex-shrink: 0;
        }
        .am-mc-pb-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          margin-left: auto;
          background: var(--text-subdued, #8e8e8e);
          flex-shrink: 0;
        }
        .am-mc-pb-dot.on {
          background: var(--am-accent, #fa243c);
        }

        /* Backdrop & modal panel */
        #${OVERLAY_ID} {
          position: fixed;
          inset: 0;
          z-index: 10000;
          background: rgba(0, 0, 0, 0.65);
          opacity: 0;
          visibility: hidden;
          transition: opacity var(--transition-fast, 150ms ease);
        }
        #${OVERLAY_ID}.open {
          opacity: 1;
          visibility: visible;
        }

        #${PANEL_ID} {
          position: fixed;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%) scale(0.98);
          width: min(680px, 94vw);
          height: min(84vh, 680px);
          background: var(--bg-elevated, #181818);
          border: 1px solid var(--border-color, #404040);
          border-radius: var(--radius-lg, 12px);
          display: flex;
          flex-direction: column;
          overflow: hidden;
          z-index: 10001;
          box-shadow: var(--shadow-lg, 0 12px 32px rgba(0, 0, 0, 0.6));
          opacity: 0;
          visibility: hidden;
          color: var(--text-primary, #ffffff);
          transition: transform var(--transition-normal, 200ms ease), opacity var(--transition-normal, 200ms ease);
        }
        #${PANEL_ID}.open {
          opacity: 1;
          visibility: visible;
          transform: translate(-50%, -50%) scale(1);
        }
        #${PANEL_ID} *:focus-visible {
          outline: 2px solid var(--accent-primary, #1db954);
          outline-offset: 2px;
        }

        @media (max-width: 600px) {
          #${PANEL_ID} {
            width: 100vw;
            height: 100dvh;
            border-radius: 0;
            border: none;
            top: 0;
            left: 0;
            transform: none !important;
            padding-top: var(--safe-area-top, 0px);
            padding-bottom: var(--safe-area-bottom, 0px);
          }
          #${PANEL_ID}.open {
            transform: none !important;
          }
        }

        .am-mc-header {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 12px 18px;
          border-bottom: 1px solid var(--border-color, #333333);
          flex-shrink: 0;
          min-height: 54px;
          background: var(--bg-elevated, #181818);
        }
        .am-mc-logo {
          color: var(--am-accent, #fa243c);
          display: flex;
          align-items: center;
          flex-shrink: 0;
        }
        .am-mc-title {
          font-size: var(--font-size-md, 15px);
          font-weight: 700;
          color: var(--text-primary, #ffffff);
          flex: 1;
          overflow: hidden;
          white-space: nowrap;
          text-overflow: ellipsis;
          letter-spacing: -0.2px;
        }
        .am-mc-icon-btn {
          background: transparent;
          border: none;
          color: var(--text-secondary, #c8c8c8);
          cursor: pointer;
          min-width: 36px;
          min-height: 36px;
          border-radius: var(--radius-sm, 6px);
          display: flex;
          align-items: center;
          justify-content: center;
          transition: background var(--transition-fast, 150ms ease), color var(--transition-fast, 150ms ease);
        }
        .am-mc-icon-btn:hover {
          background: var(--bg-highlight, #3e3e3e);
          color: var(--text-primary, #ffffff);
        }

        .am-mc-tabs {
          display: flex;
          gap: 4px;
          padding: 0 16px;
          border-bottom: 1px solid var(--border-color, #333333);
          flex-shrink: 0;
          overflow-x: auto;
          scrollbar-width: none;
          background: var(--bg-elevated, #181818);
        }
        .am-mc-tabs::-webkit-scrollbar {
          display: none;
        }
        .am-mc-tab {
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 12px 14px;
          font-size: var(--font-size-sm, 13px);
          font-weight: 600;
          color: var(--text-secondary, #c8c8c8);
          cursor: pointer;
          border: none;
          border-bottom: 2px solid transparent;
          background: none;
          white-space: nowrap;
          transition: color var(--transition-fast, 150ms ease), border-color var(--transition-fast, 150ms ease);
        }
        .am-mc-tab:hover {
          color: var(--text-primary, #ffffff);
        }
        .am-mc-tab.active {
          color: var(--text-primary, #ffffff);
          border-bottom-color: var(--am-accent, #fa243c);
        }

        .am-mc-body {
          flex: 1;
          overflow-y: auto;
          padding: 18px 20px;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        /* Now Playing & Preview */
        .am-mc-preview-card {
          display: flex;
          gap: 18px;
          align-items: flex-start;
          flex-wrap: wrap;
        }
        .am-mc-preview-box {
          position: relative;
          width: 220px;
          height: 220px;
          border-radius: 12px;
          overflow: hidden;
          background: var(--bg-surface, #282828);
          border: 1px solid var(--border-color, #333333);
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--text-subdued, #8e8e8e);
        }
        .am-mc-preview-box img,
        .am-mc-preview-box video {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .am-mc-preview-box video {
          opacity: 0;
          transition: opacity 300ms ease;
        }
        .am-mc-preview-box video.is-ready {
          opacity: 1;
        }
        .am-mc-preview-info {
          flex: 1;
          min-width: 180px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .am-mc-album-title {
          font-size: 18px;
          font-weight: 700;
          color: var(--text-primary, #ffffff);
          line-height: 1.25;
        }
        .am-mc-album-sub {
          font-size: 13px;
          color: var(--text-secondary, #c8c8c8);
        }
        .am-mc-badge {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 4px 10px;
          border-radius: 9999px;
          font-size: 12px;
          font-weight: 600;
          align-self: flex-start;
          background: var(--bg-surface, #282828);
          color: var(--text-secondary, #c8c8c8);
          border: 1px solid var(--border-color, #404040);
        }
        .am-mc-badge.ok {
          background: var(--am-accent-subtle);
          color: var(--am-accent, #fa243c);
          border-color: var(--am-accent, #fa243c);
        }
        .am-mc-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin-top: 6px;
        }

        .am-mc-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 8px 14px;
          border-radius: var(--radius-sm, 6px);
          border: 1px solid var(--border-color, #404040);
          background: var(--bg-surface, #282828);
          color: var(--text-primary, #ffffff);
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          min-height: 34px;
          transition: background var(--transition-fast, 150ms ease), border-color var(--transition-fast, 150ms ease);
        }
        .am-mc-btn:hover {
          background: var(--bg-highlight, #3e3e3e);
        }
        .am-mc-btn.primary {
          background: var(--am-accent, #fa243c);
          border-color: var(--am-accent, #fa243c);
          color: #ffffff;
        }
        .am-mc-btn.primary:hover {
          background: var(--am-accent-hover, #e11d34);
        }

        /* Search */
        .am-mc-search-row {
          display: flex;
          gap: 8px;
        }
        .am-mc-input {
          flex: 1;
          padding: 9px 12px;
          border-radius: var(--radius-sm, 6px);
          border: 1px solid var(--border-color, #404040);
          background: var(--bg-surface, #282828);
          color: var(--text-primary, #ffffff);
          font-size: 13px;
          outline: none;
          box-sizing: border-box;
        }
        .am-mc-input:focus {
          border-color: var(--am-accent, #fa243c);
        }
        .am-mc-results {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .am-mc-result-item {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 8px 10px;
          border-radius: 8px;
          border: 1px solid transparent;
          background: transparent;
          color: inherit;
          text-align: left;
          cursor: pointer;
          width: 100%;
          transition: background var(--transition-fast, 150ms ease), border-color var(--transition-fast, 150ms ease);
        }
        .am-mc-result-item:hover {
          background: var(--bg-surface, #282828);
        }
        .am-mc-result-item.selected {
          background: var(--bg-surface, #282828);
          border-color: var(--am-accent, #fa243c);
        }
        .am-mc-result-thumb {
          width: 44px;
          height: 44px;
          border-radius: 6px;
          object-fit: cover;
          background: var(--bg-surface, #282828);
          flex-shrink: 0;
        }
        .am-mc-result-meta {
          flex: 1;
          min-width: 0;
        }
        .am-mc-result-title {
          font-size: 13px;
          font-weight: 600;
          color: var(--text-primary, #ffffff);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .am-mc-result-sub {
          font-size: 12px;
          color: var(--text-secondary, #c8c8c8);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        /* Settings */
        .am-mc-field-label {
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.8px;
          color: var(--text-secondary, #c8c8c8);
          margin: 0 0 6px;
        }
        .am-mc-field-hint {
          font-size: 12px;
          color: var(--text-subdued, #8e8e8e);
          margin: 0 0 10px;
          line-height: 1.45;
        }
        .am-mc-setting-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 10px 12px;
          border-radius: 8px;
          background: var(--bg-surface, #282828);
          border: 1px solid var(--border-color, #333333);
        }
        .am-mc-setting-row label {
          font-size: 13px;
          color: var(--text-primary, #ffffff);
          cursor: pointer;
        }
        .am-mc-divider {
          border: none;
          border-top: 1px solid var(--border-color, #333333);
          margin: 4px 0;
        }
        .am-mc-empty {
          font-size: 13px;
          color: var(--text-subdued, #8e8e8e);
          text-align: center;
          padding: 28px 16px;
        }

        /* Toast */
        #${TOAST_ID} {
          position: fixed;
          left: 50%;
          bottom: 92px;
          transform: translateX(-50%);
          z-index: 10010;
          background: var(--bg-elevated, #181818);
          color: var(--text-primary, #ffffff);
          border: 1px solid var(--border-color, #404040);
          border-radius: 9999px;
          padding: 8px 16px;
          font-size: 12px;
          font-weight: 600;
          box-shadow: var(--shadow-lg, 0 8px 24px rgba(0, 0, 0, 0.5));
          opacity: 0;
          pointer-events: none;
          transition: opacity var(--transition-fast, 150ms ease);
        }
        #${TOAST_ID}.show {
          opacity: 1;
        }
      `;
      document.head.appendChild(style);
    },

    _buildModal() {
      document.getElementById(OVERLAY_ID)?.remove();
      document.getElementById(PANEL_ID)?.remove();
      document.getElementById(TOAST_ID)?.remove();

      const overlay = el('div');
      overlay.id = OVERLAY_ID;
      overlay.addEventListener('click', () => this.closeUI());
      document.body.appendChild(overlay);
      this._overlayEl = overlay;

      const panel = el('div');
      panel.id = PANEL_ID;
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      panel.setAttribute('aria-label', 'Apple Music Motion Cover');

      const header = el('div', 'am-mc-header');
      const logo = el('div', 'am-mc-logo');
      logo.innerHTML = ICONS.motion;
      const title = el('div', 'am-mc-title', 'Apple Music Motion Cover');
      const closeBtn = el('button', 'am-mc-icon-btn');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', 'Close');
      closeBtn.innerHTML = ICONS.close;
      closeBtn.addEventListener('click', () => this.closeUI());
      header.appendChild(logo);
      header.appendChild(title);
      header.appendChild(closeBtn);
      panel.appendChild(header);

      const tabs = el('div', 'am-mc-tabs');
      const tabDefs = [
        { id: 'now', label: 'Now Playing', icon: ICONS.disc },
        { id: 'search', label: 'Search', icon: ICONS.search },
        { id: 'settings', label: 'Settings', icon: ICONS.settings },
      ];
      for (const def of tabDefs) {
        const btn = el('button', 'am-mc-tab');
        btn.type = 'button';
        btn.dataset.tab = def.id;
        const iconSpan = el('span');
        iconSpan.style.display = 'inline-flex';
        iconSpan.innerHTML = def.icon;
        btn.appendChild(iconSpan);
        btn.appendChild(el('span', '', def.label));
        btn.addEventListener('click', () => this._switchTab(def.id));
        tabs.appendChild(btn);
      }
      panel.appendChild(tabs);

      const body = el('div', 'am-mc-body');
      body.dataset.role = 'body';
      panel.appendChild(body);

      document.body.appendChild(panel);
      this._panelEl = panel;

      const toast = el('div');
      toast.id = TOAST_ID;
      document.body.appendChild(toast);
      this._toastEl = toast;
    },

    _switchTab(tabId) {
      this._activeTab = tabId;
      this._clearPreview();
      if (!this._panelEl) return;

      for (const btn of this._panelEl.querySelectorAll('.am-mc-tab')) {
        btn.classList.toggle('active', btn.dataset.tab === tabId);
      }

      if (tabId === 'now') {
        void this._renderNowPlayingTab();
      } else if (tabId === 'search') {
        this._renderSearchTab();
      } else {
        this._renderSettingsTab();
      }
    },

    _clearPreview() {
      if (!this._previewState) return;
      const st = this._previewState;
      this._previewState = null;
      try {
        st.abort.abort();
      } catch {
        // ignore
      }
      if (st.cleanup) {
        try {
          st.cleanup();
        } catch {
          // ignore
        }
      }
      if (st.video) {
        try {
          st.video.pause();
          st.video.removeAttribute('src');
          st.video.load();
          st.video.remove();
        } catch {
          // ignore
        }
      }
    },

    async _mountPreviewVideo(boxEl, streamUrl) {
      this._clearPreview();
      if (!streamUrl || !isAllowedAppleUrl(streamUrl)) return;

      const abort = new AbortController();
      const video = createLoopingVideo('');

      const st = { abort, cleanup: null, video };
      this._previewState = st;

      const reveal = () => {
        if (this._previewState !== st || abort.signal.aborted) return;
        video.classList.add('is-ready');
        const p = video.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      };
      video.addEventListener('loadeddata', reveal, { once: true });
      video.addEventListener('canplay', reveal, { once: true });
      boxEl.appendChild(video);

      try {
        st.cleanup = await this._playHlsOnVideo(video, streamUrl, abort.signal);
        if (video.readyState >= 2) reveal();
      } catch (err) {
        console.warn(`[${PLUGIN_ID}] Preview playback failed:`, err);
        if (this._previewState === st) this._clearPreview();
      }
    },

    async _renderNowPlayingTab() {
      const body = this._panelEl?.querySelector('[data-role="body"]');
      if (!body) return;
      body.textContent = '';

      const track = this._currentTrack;
      if (!track || (!track.album && !track.title)) {
        body.appendChild(el('div', 'am-mc-empty', 'Play a track to inspect and preview its Apple Music animated cover.'));
        return;
      }

      const meta = {
        artist: track.artist || '',
        album: track.album || '',
        title: track.title || '',
      };
      const key = makeCacheKey(meta.artist, meta.album, meta.title);

      const card = el('div', 'am-mc-preview-card');
      const box = el('div', 'am-mc-preview-box');
      if (track.cover_url && /^https?:\/\//i.test(track.cover_url)) {
        const img = document.createElement('img');
        img.src = track.cover_url;
        img.alt = meta.album || meta.title;
        box.appendChild(img);
      } else {
        box.textContent = 'No static cover';
      }

      const info = el('div', 'am-mc-preview-info');
      info.appendChild(el('div', 'am-mc-album-title', meta.album || meta.title));
      info.appendChild(el('div', 'am-mc-album-sub', meta.artist || 'Unknown artist'));
      const badge = el('span', 'am-mc-badge', this._settings.enabled ? 'Checking Apple Music…' : 'Plugin disabled');
      info.appendChild(badge);

      const actions = el('div', 'am-mc-actions');
      const refreshBtn = el('button', 'am-mc-btn', 'Refresh lookup');
      refreshBtn.type = 'button';
      refreshBtn.addEventListener('click', () => {
        this._cache.delete(key);
        void this._saveCache();
        this._clearAllOverlays();
        this._clearFullscreenBackdrop();
        this._scheduleScan();
        void this._renderNowPlayingTab();
      });
      actions.appendChild(refreshBtn);

      const copyBtn = el('button', 'am-mc-btn', 'Copy .mp4 URL');
      copyBtn.type = 'button';
      copyBtn.style.display = 'none';
      actions.appendChild(copyBtn);

      const swatchesEl = el('div', 'am-mc-swatches');
      swatchesEl.style.display = 'none';
      info.appendChild(swatchesEl);

      info.appendChild(actions);
      card.appendChild(box);
      card.appendChild(info);
      body.appendChild(card);

      const artwork = await this._getMotionArtwork(key, meta);
      if (!this._isOpen || this._activeTab !== 'now' || !body.isConnected) return;

      if (artwork && (artwork.square || artwork.tall)) {
        const url = artwork.square || artwork.tall;
        badge.className = 'am-mc-badge ok';
        badge.textContent = artwork.tall ? 'Animated (Square + Tall)' : 'Animated (Square)';
        if (artwork.palette) {
          const colors = [artwork.palette.bg, artwork.palette.c1, artwork.palette.c2, artwork.palette.c3].filter(Boolean);
          if (colors.length) {
            swatchesEl.style.display = 'flex';
            for (const hex of colors) {
              const sw = el('span', 'am-mc-swatch');
              sw.style.backgroundColor = hex;
              sw.title = hex;
              swatchesEl.appendChild(sw);
            }
          }
        }
        copyBtn.style.display = 'inline-flex';
        copyBtn.addEventListener('click', async () => {
          try {
            const media = await this._resolveStreamMedia(url, new AbortController().signal).catch(() => null);
            const toCopy = media?.mp4Url || url;
            await navigator.clipboard.writeText(toCopy);
            this._showToast(media?.mp4Url ? 'Copied .mp4 URL' : 'Copied .m3u8 URL');
          } catch {
            this._showToast('Could not copy URL');
          }
        });
        void this._mountPreviewVideo(box, url);
      } else {
        badge.className = 'am-mc-badge';
        badge.textContent = 'Static cover only';
      }
    },

    _renderSearchTab() {
      const body = this._panelEl?.querySelector('[data-role="body"]');
      if (!body) return;
      body.textContent = '';

      const row = el('form', 'am-mc-search-row');
      const input = document.createElement('input');
      input.type = 'search';
      input.className = 'am-mc-input';
      input.placeholder = 'Search Apple Music albums…';
      input.value = this._lastSearchQuery || '';
      const submitBtn = el('button', 'am-mc-btn primary', 'Search');
      submitBtn.type = 'submit';
      row.appendChild(input);
      row.appendChild(submitBtn);
      body.appendChild(row);

      const previewWrap = el('div');
      body.appendChild(previewWrap);

      const resultsEl = el('div', 'am-mc-results');
      body.appendChild(resultsEl);

      const renderSelectedPreview = async (item) => {
        previewWrap.textContent = '';
        this._clearPreview();
        if (!item) return;

        const card = el('div', 'am-mc-preview-card');
        card.style.paddingBottom = '8px';
        const box = el('div', 'am-mc-preview-box');
        if (item.artworkUrl) {
          const img = document.createElement('img');
          img.src = item.artworkUrl.replace(/\/\d+x\d+bb\./, '/600x600bb.');
          img.alt = item.collectionName;
          box.appendChild(img);
        }

        const info = el('div', 'am-mc-preview-info');
        info.appendChild(el('div', 'am-mc-album-title', item.collectionName));
        info.appendChild(el('div', 'am-mc-album-sub', item.artistName));
        const badge = el('span', 'am-mc-badge', 'Checking motion artwork…');
        info.appendChild(badge);
        const actions = el('div', 'am-mc-actions');
        const copyBtn = el('button', 'am-mc-btn', 'Copy .mp4 URL');
        copyBtn.type = 'button';
        copyBtn.style.display = 'none';
        actions.appendChild(copyBtn);
        info.appendChild(actions);

        card.appendChild(box);
        card.appendChild(info);
        previewWrap.appendChild(card);

        const storefront = this._settings.storefront || DEFAULT_STOREFRONT;
        const editorial = await this._fetchEditorialVideo(storefront, String(item.collectionId));
        if (!this._isOpen || this._activeTab !== 'search' || !previewWrap.isConnected) return;

        if (editorial && (editorial.square || editorial.tall)) {
          const url = editorial.square || editorial.tall;
          badge.className = 'am-mc-badge ok';
          badge.textContent = editorial.tall ? 'Animated (Square + Tall)' : 'Animated (Square)';
          copyBtn.style.display = 'inline-flex';
          copyBtn.addEventListener('click', async () => {
            try {
              const media = await this._resolveStreamMedia(url, new AbortController().signal).catch(() => null);
              const toCopy = media?.mp4Url || url;
              await navigator.clipboard.writeText(toCopy);
              this._showToast(media?.mp4Url ? 'Copied .mp4 URL' : 'Copied .m3u8 URL');
            } catch {
              this._showToast('Could not copy URL');
            }
          });
          void this._mountPreviewVideo(box, url);
        } else {
          badge.textContent = 'No animated cover available';
        }
      };

      const renderResults = () => {
        resultsEl.textContent = '';
        if (!this._searchResults.length) {
          resultsEl.appendChild(el('div', 'am-mc-empty', 'Search for an album to check if Apple Music has motion artwork for it.'));
          return;
        }
        for (const item of this._searchResults) {
          const btn = el('button', 'am-mc-result-item');
          btn.type = 'button';
          if (this._selectedSearchItem?.collectionId === item.collectionId) {
            btn.classList.add('selected');
          }
          if (item.artworkUrl) {
            const thumb = document.createElement('img');
            thumb.className = 'am-mc-result-thumb';
            thumb.src = item.artworkUrl;
            thumb.alt = '';
            btn.appendChild(thumb);
          }
          const meta = el('div', 'am-mc-result-meta');
          meta.appendChild(el('div', 'am-mc-result-title', item.collectionName));
          meta.appendChild(el('div', 'am-mc-result-sub', item.artistName));
          btn.appendChild(meta);
          btn.addEventListener('click', () => {
            this._selectedSearchItem = item;
            renderResults();
            void renderSelectedPreview(item);
          });
          resultsEl.appendChild(btn);
        }
      };

      row.addEventListener('submit', async (e) => {
        e.preventDefault();
        const q = input.value.trim();
        if (!q) return;
        this._lastSearchQuery = q;
        submitBtn.disabled = true;
        submitBtn.textContent = 'Searching…';
        try {
          const storefront = this._settings.storefront || DEFAULT_STOREFRONT;
          const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=album&limit=12&country=${storefront}`;
          const res = await this.api.fetch(url);
          if (res && res.ok) {
            const data = await res.json();
            this._searchResults = (Array.isArray(data?.results) ? data.results : [])
              .filter((r) => r.collectionId && r.collectionName)
              .map((r) => ({
                collectionId: r.collectionId,
                collectionName: r.collectionName,
                artistName: r.artistName || '',
                artworkUrl: r.artworkUrl100 || '',
              }));
            this._selectedSearchItem = null;
            previewWrap.textContent = '';
            this._clearPreview();
            renderResults();
          } else {
            this._showToast('Search failed');
          }
        } catch {
          this._showToast('Search error');
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Search';
        }
      });

      renderResults();
      if (this._selectedSearchItem) {
        void renderSelectedPreview(this._selectedSearchItem);
      }
    },

    _renderSettingsTab() {
      const body = this._panelEl?.querySelector('[data-role="body"]');
      if (!body) return;
      body.textContent = '';

      const makeToggleRow = (labelText, checked, onChange) => {
        const row = el('div', 'am-mc-setting-row');
        const id = `am-mc-set-${Math.random().toString(36).slice(2, 8)}`;
        const label = el('label', '', labelText);
        label.htmlFor = id;
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.id = id;
        input.checked = Boolean(checked);
        input.style.accentColor = 'var(--am-accent, #fa243c)';
        input.style.width = '16px';
        input.style.height = '16px';
        input.addEventListener('change', () => onChange(input.checked));
        row.appendChild(label);
        row.appendChild(input);
        return row;
      };

      body.appendChild(el('div', 'am-mc-field-label', 'General'));
      body.appendChild(
        makeToggleRow('Enable animated album covers', this._settings.enabled, (val) => {
          this._settings.enabled = val;
          void this._saveSettings();
          this._updateMenuState();
          if (!val) {
            this._clearAllOverlays();
            this._clearFullscreenBackdrop();
          } else {
            this._scheduleScan();
          }
        })
      );
      body.appendChild(
        makeToggleRow('Pause animation when audio is paused', this._settings.pauseWhenPaused, (val) => {
          this._settings.pauseWhenPaused = val;
          void this._saveSettings();
          this._syncPlaybackState();
        })
      );

      body.appendChild(el('hr', 'am-mc-divider'));
      body.appendChild(el('div', 'am-mc-field-label', 'Display Surfaces'));
      body.appendChild(
        makeToggleRow('Fullscreen Player (Desktop & Mobile)', this._settings.surfaces.fullscreen, (val) => {
          this._settings.surfaces.fullscreen = val;
          void this._saveSettings();
          this._scheduleScan();
        })
      );
      body.appendChild(
        makeToggleRow('Player Bar thumbnail', this._settings.surfaces.playerbar, (val) => {
          this._settings.surfaces.playerbar = val;
          void this._saveSettings();
          this._scheduleScan();
        })
      );
      body.appendChild(
        makeToggleRow('Album Detail header', this._settings.surfaces.albumDetail, (val) => {
          this._settings.surfaces.albumDetail = val;
          void this._saveSettings();
          this._scheduleScan();
        })
      );

      body.appendChild(el('hr', 'am-mc-divider'));
      body.appendChild(el('div', 'am-mc-field-label', 'Fullscreen Background'));

      const bgModeRow = el('div', 'am-mc-setting-row');
      bgModeRow.appendChild(el('span', '', 'Backdrop style'));
      const bgModeSelect = document.createElement('select');
      bgModeSelect.className = 'am-mc-input';
      bgModeSelect.style.cssText = 'flex: 0 0 auto; width: 200px; padding: 6px 8px;';
      const bgModes = [
        { value: 'auto', label: 'Auto (Ambient / Mobile Full-Bleed)' },
        { value: 'ambient', label: 'Ambient Blurred Video' },
        { value: 'fullbleed', label: 'Full-Bleed Edge-Fade (Mobile)' },
        { value: 'palette', label: 'Apple Palette Only (Low-Power)' },
        { value: 'off', label: 'Off (Use Audion Default)' },
      ];
      for (const m of bgModes) {
        const opt = document.createElement('option');
        opt.value = m.value;
        opt.textContent = m.label;
        if (this._settings.fullscreenBackdrop === m.value) opt.selected = true;
        bgModeSelect.appendChild(opt);
      }
      bgModeSelect.addEventListener('change', () => {
        this._settings.fullscreenBackdrop = VALID_BACKDROP_MODES.includes(bgModeSelect.value)
          ? bgModeSelect.value
          : 'auto';
        void this._saveSettings();
        this._clearFullscreenBackdrop();
        this._scheduleScan();
        this._showToast('Fullscreen backdrop updated');
      });
      bgModeRow.appendChild(bgModeSelect);
      body.appendChild(bgModeRow);

      const blurRow = el('div', 'am-mc-setting-row');
      const blurLabel = el('span', '', `Ambient blur (${this._settings.backdropBlur}px)`);
      const blurInput = document.createElement('input');
      blurInput.type = 'range';
      blurInput.min = '30';
      blurInput.max = '100';
      blurInput.step = '2';
      blurInput.value = String(this._settings.backdropBlur);
      blurInput.style.cssText = 'width: 140px; accent-color: var(--am-accent, #fa243c);';
      blurInput.addEventListener('input', () => {
        const val = Math.min(100, Math.max(30, parseInt(blurInput.value, 10) || 64));
        this._settings.backdropBlur = val;
        blurLabel.textContent = `Ambient blur (${val}px)`;
        this._reconcileFullscreenBackdrop();
      });
      blurInput.addEventListener('change', () => {
        void this._saveSettings();
      });
      blurRow.appendChild(blurLabel);
      blurRow.appendChild(blurInput);
      body.appendChild(blurRow);

      body.appendChild(
        makeToggleRow('Feather desktop cover edges into backdrop', this._settings.softCardEdges, (val) => {
          this._settings.softCardEdges = val;
          void this._saveSettings();
          this._reconcileFullscreenBackdrop();
        })
      );

      body.appendChild(el('hr', 'am-mc-divider'));
      body.appendChild(el('div', 'am-mc-field-label', 'Video Quality & Region'));

      const qRow = el('div', 'am-mc-setting-row');
      qRow.appendChild(el('span', '', 'Preferred resolution'));
      const qSelect = document.createElement('select');
      qSelect.className = 'am-mc-input';
      qSelect.style.cssText = 'flex: 0 0 auto; width: 120px; padding: 6px 8px;';
      for (const optVal of ['720p', '1080p']) {
        const opt = document.createElement('option');
        opt.value = optVal;
        opt.textContent = optVal;
        if (this._settings.quality === optVal) opt.selected = true;
        qSelect.appendChild(opt);
      }
      qSelect.addEventListener('change', () => {
        this._settings.quality = qSelect.value === '1080p' ? '1080p' : '720p';
        void this._saveSettings();
        this._clearAllOverlays();
        this._clearFullscreenBackdrop();
        this._scheduleScan();
        this._showToast(`Quality set to ${this._settings.quality}`);
      });
      qRow.appendChild(qSelect);
      body.appendChild(qRow);

      const sfRow = el('div', 'am-mc-setting-row');
      sfRow.appendChild(el('span', '', 'Apple Music storefront (2-letter code)'));
      const sfInput = document.createElement('input');
      sfInput.type = 'text';
      sfInput.maxLength = 2;
      sfInput.className = 'am-mc-input';
      sfInput.style.cssText = 'flex: 0 0 auto; width: 72px; padding: 6px 8px; text-transform: lowercase; text-align: center;';
      sfInput.value = this._settings.storefront;
      sfInput.addEventListener('change', () => {
        const val = sfInput.value.trim().toLowerCase();
        if (/^[a-z]{2}$/.test(val)) {
          this._settings.storefront = val;
          void this._saveSettings();
          this._showToast(`Storefront set to ${val}`);
        } else {
          sfInput.value = this._settings.storefront;
          this._showToast('Use a 2-letter country code (e.g. us, gb, jp)');
        }
      });
      sfRow.appendChild(sfInput);
      body.appendChild(sfRow);

      body.appendChild(el('hr', 'am-mc-divider'));
      body.appendChild(el('div', 'am-mc-field-label', 'Cache'));
      body.appendChild(
        el(
          'p',
          'am-mc-field-hint',
          `${this._cache.size} / ${MAX_CACHE_ENTRIES} album lookups cached locally (30d positive, 7d negative).`
        )
      );
      const clearBtn = el('button', 'am-mc-btn', 'Clear artwork cache');
      clearBtn.type = 'button';
      clearBtn.addEventListener('click', async () => {
        this._cache.clear();
        this._mp4Cache.clear();
        await this._saveCache();
        this._clearAllOverlays();
        this._clearFullscreenBackdrop();
        this._scheduleScan();
        this._showToast('Artwork cache cleared');
        this._renderSettingsTab();
      });
      body.appendChild(clearBtn);
    },

    _registerMenuSlot() {
      const btn = el('button', 'am-mc-pb-btn');
      btn.type = 'button';
      btn.id = 'am-mc-menu-btn';
      const iconSpan = el('span');
      iconSpan.style.display = 'inline-flex';
      iconSpan.innerHTML = ICONS.motion;
      btn.appendChild(iconSpan);
      btn.appendChild(el('span', '', 'Motion Cover'));
      const dot = el('span', 'am-mc-pb-dot');
      dot.dataset.role = 'dot';
      btn.appendChild(dot);

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openUI('now');
      });

      this._menuBtn = btn;
      this._updateMenuState();
      this.api.ui.registerSlot(MENU_SLOT, btn, 65);
    },

    _updateMenuState() {
      const dot = this._menuBtn?.querySelector('[data-role="dot"]');
      if (dot) {
        dot.classList.toggle('on', Boolean(this._settings.enabled));
      }
    },

    _startObserver() {
      if (this._observer) this._observer.disconnect();
      const isPluginNode = (node) =>
        node &&
        node.nodeType === 1 &&
        (node.classList?.contains(VIDEO_CLASS) ||
          node.classList?.contains(FS_BG_LAYER_CLASS) ||
          node.classList?.contains('am-fs-bg-video') ||
          node.classList?.contains('am-fs-tall-video') ||
          node.classList?.contains('am-fs-palette-bg') ||
          node.id === PANEL_ID ||
          node.id === OVERLAY_ID ||
          node.id === TOAST_ID);
      this._observer = new MutationObserver((mutations) => {
        for (const m of mutations) {
          if (
            m.target &&
            (m.target.id === PANEL_ID ||
              m.target.id === OVERLAY_ID ||
              m.target.id === TOAST_ID ||
              (m.target.closest && m.target.closest(`#${PANEL_ID}`)))
          ) {
            continue;
          }
          const changed = [...m.addedNodes, ...m.removedNodes];
          if (changed.length > 0 && changed.every(isPluginNode)) {
            continue;
          }
          this._scheduleScan();
          return;
        }
      });
      this._observer.observe(document.body, {
        childList: true,
        subtree: true,
      });
    },

    _scheduleScan() {
      if (this._destroyed || this._scanRaf) return;
      this._scanRaf = requestAnimationFrame(() => {
        this._scanRaf = 0;
        if (!this._destroyed) this._reconcileSurfaces();
      });
    },

    _collectTargets() {
      const targets = [];
      if (!this._settings.enabled) return targets;
      const surfaces = this._settings.surfaces || DEFAULT_SETTINGS.surfaces;

      const track = this._currentTrack;
      if (track && (track.album || track.title)) {
        const trackMeta = {
          artist: track.artist || '',
          album: track.album || '',
          title: track.title || '',
        };
        const trackKey = makeCacheKey(trackMeta.artist, trackMeta.album, trackMeta.title);

        if (surfaces.fullscreen) {
          const fsDesktop = document.querySelector('.desktop-art-wrapper');
          if (fsDesktop) {
            targets.push({ host: fsDesktop, key: trackKey, meta: trackMeta, variant: 'square' });
          }

          const fsMobile = document.querySelector('.fullscreen-player .art-container');
          if (fsMobile) {
            targets.push({ host: fsMobile, key: trackKey, meta: trackMeta, variant: 'tall' });
          }
        }

        if (surfaces.playerbar) {
          const playerBarArt = document.querySelector('.player-bar .album-art, button.album-art');
          if (playerBarArt) {
            targets.push({ host: playerBarArt, key: trackKey, meta: trackMeta, variant: 'square' });
          }
          const mobileMiniCover = document.querySelector('.mini-cover');
          if (mobileMiniCover) {
            targets.push({ host: mobileMiniCover, key: trackKey, meta: trackMeta, variant: 'square' });
          }
        }
      }

      if (surfaces.albumDetail) {
        const albumCovers = document.querySelectorAll('.album-cover');
        for (const coverEl of albumCovers) {
          const header = coverEl.parentElement;
          if (!header) continue;
          const titleEl = header.querySelector('.album-info .album-title');
          const albumName = titleEl?.textContent?.trim() || '';
          if (!albumName) continue;
          const artistEl = header.querySelector('.album-info .album-artist');
          const artistName = artistEl?.textContent?.trim() || '';
          const meta = { artist: artistName, album: albumName, title: '' };
          const key = makeCacheKey(meta.artist, meta.album, meta.title);
          targets.push({ host: coverEl, key, meta, variant: 'square' });
        }
      }

      return targets;
    },

    _reconcileSurfaces() {
      const targets = this._collectTargets();
      const activeHosts = new Set(targets.map((t) => t.host));

      for (const [host] of this._overlays) {
        if (!host.isConnected || !activeHosts.has(host)) {
          this._removeOverlay(host);
        }
      }

      for (const target of targets) {
        const existing = this._overlays.get(target.host);
        if (existing && existing.key === target.key && existing.variant === target.variant) {
          continue;
        }
        this._attachOverlay(target);
      }

      this._reconcileFullscreenBackdrop();
    },

    _clearFullscreenBackdrop() {
      const fb = this._fsBackdrop;
      if (!fb) return;
      this._fsBackdrop = null;
      try {
        fb.abort.abort();
      } catch {
        // ignore
      }
      if (fb.cleanup) {
        try {
          fb.cleanup();
        } catch {
          // ignore
        }
      }
      if (fb.video) {
        try {
          fb.video.pause();
          fb.video.removeAttribute('src');
          fb.video.load();
          fb.video.remove();
        } catch {
          // ignore
        }
      }
      if (fb.layerEl) {
        try {
          fb.layerEl.remove();
        } catch {
          // ignore
        }
      }
      if (fb.rootEl) {
        fb.rootEl.classList.remove(FS_ENHANCED_CLASS, FS_READY_CLASS, FS_FULLBLEED_CLASS, FS_SOFT_EDGES_CLASS);
        fb.rootEl.style.removeProperty('--am-bg-rgb');
        fb.rootEl.style.removeProperty('--am-c1');
        fb.rootEl.style.removeProperty('--am-c2');
        fb.rootEl.style.removeProperty('--am-c3');
        fb.rootEl.style.removeProperty('--am-blur');
      }
    },

    _getEffectiveFullscreenMode(fsEl, isMobile) {
      const pref = this._settings.fullscreenBackdrop || 'auto';
      if (pref === 'off' || !this._settings.enabled || !this._settings.surfaces?.fullscreen) return 'off';

      // Respect OS-level prefers-reduced-motion, but do NOT disable video on Audion's
      // .reduced-effects-player (which defaults on for iOS WKWebView due to 4-core clamping).
      const reducedMotion =
        typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reducedMotion) return 'palette';

      const inLyricsOrCompact =
        isMobile &&
        Boolean(
          fsEl.querySelector('.player-content.mobile-view.lyrics-mode') ||
            fsEl.querySelector('.player-content.mobile-view.compact-landscape') ||
            fsEl.querySelector('.player-content.mobile-view.wide-mobile')
        );

      if (pref === 'auto') {
        if (isMobile && !inLyricsOrCompact) return 'fullbleed';
        return 'ambient';
      }
      if (pref === 'fullbleed') {
        if (isMobile && inLyricsOrCompact) return 'ambient';
        return isMobile ? 'fullbleed' : 'ambient';
      }
      return pref; // 'ambient' | 'palette'
    },

    _reconcileFullscreenBackdrop() {
      const fsEl = document.querySelector('.fullscreen-player');
      const track = this._currentTrack;
      if (!fsEl || !track || (!track.album && !track.title)) {
        this._clearFullscreenBackdrop();
        return;
      }

      const mobileContainer = fsEl.querySelector('.mobile-player-container');
      const isMobile = fsEl.classList.contains('mobile-mode') || Boolean(mobileContainer);
      const rootEl = isMobile ? mobileContainer : fsEl;
      if (!rootEl) {
        this._clearFullscreenBackdrop();
        return;
      }

      const mode = this._getEffectiveFullscreenMode(fsEl, isMobile);
      if (mode === 'off') {
        this._clearFullscreenBackdrop();
        return;
      }

      const meta = {
        artist: track.artist || '',
        album: track.album || '',
        title: track.title || '',
      };
      const key = makeCacheKey(meta.artist, meta.album, meta.title);
      const blur = this._settings.backdropBlur || DEFAULT_SETTINGS.backdropBlur;
      const softEdges = !isMobile && Boolean(this._settings.softCardEdges);

      const cur = this._fsBackdrop;
      if (cur && cur.rootEl === rootEl && cur.key === key && cur.mode === mode) {
        // Lightweight live updates for blur slider & soft card edges without restarting video
        if (cur.blur !== blur) {
          cur.blur = blur;
          rootEl.style.setProperty('--am-blur', `${blur}px`);
        }
        if (cur.softEdges !== softEdges) {
          cur.softEdges = softEdges;
          rootEl.classList.toggle(FS_SOFT_EDGES_CLASS, softEdges);
        }
        return;
      }

      void this._attachFullscreenBackdrop(rootEl, key, meta, mode, isMobile, blur, softEdges);
    },

    async _attachFullscreenBackdrop(rootEl, key, meta, mode, isMobile, blur, softEdges) {
      this._clearFullscreenBackdrop();

      const abort = new AbortController();
      const state = {
        rootEl,
        layerEl: null,
        key,
        mode,
        blur,
        softEdges,
        video: null,
        abort,
        cleanup: null,
      };
      this._fsBackdrop = state;

      const artwork = await this._getMotionArtwork(key, meta);
      if (this._destroyed || abort.signal.aborted || this._fsBackdrop !== state || !rootEl.isConnected) return;

      // Static-only tracks: restore Audion's native MeshGradientBg untouched
      if (!artwork || (!artwork.square && !artwork.tall)) {
        this._clearFullscreenBackdrop();
        return;
      }

      const safeRgb = clampRgbForWhiteText(parseHexRgb(artwork.palette?.bg));
      rootEl.style.setProperty('--am-bg-rgb', `${safeRgb[0]}, ${safeRgb[1]}, ${safeRgb[2]}`);
      if (artwork.palette?.c1) rootEl.style.setProperty('--am-c1', artwork.palette.c1);
      if (artwork.palette?.c2) rootEl.style.setProperty('--am-c2', artwork.palette.c2);
      if (artwork.palette?.c3) rootEl.style.setProperty('--am-c3', artwork.palette.c3);
      rootEl.style.setProperty('--am-blur', `${blur}px`);

      const useFullBleed = mode === 'fullbleed' && isMobile && Boolean(artwork.tall);
      const effectiveMode = useFullBleed ? 'fullbleed' : mode === 'fullbleed' ? 'ambient' : mode;

      rootEl.classList.add(FS_ENHANCED_CLASS);
      rootEl.classList.toggle(FS_FULLBLEED_CLASS, effectiveMode === 'fullbleed');
      rootEl.classList.toggle(FS_SOFT_EDGES_CLASS, softEdges);

      const layerEl = el('div', FS_BG_LAYER_CLASS);
      layerEl.setAttribute('aria-hidden', 'true');

      const backdropEl = rootEl.querySelector(':scope > .backdrop-layer');
      if (backdropEl) {
        rootEl.insertBefore(layerEl, backdropEl);
      } else {
        rootEl.prepend(layerEl);
      }
      state.layerEl = layerEl;

      if (effectiveMode === 'palette') {
        layerEl.appendChild(el('div', 'am-fs-palette-bg'));
        requestAnimationFrame(() => {
          if (this._fsBackdrop === state && !abort.signal.aborted) {
            rootEl.classList.add(FS_READY_CLASS);
          }
        });
        return;
      }

      const streamUrl = effectiveMode === 'fullbleed' ? artwork.tall : artwork.square || artwork.tall;
      if (!streamUrl || !isAllowedAppleUrl(streamUrl)) {
        this._clearFullscreenBackdrop();
        return;
      }

      const video = createLoopingVideo(effectiveMode === 'fullbleed' ? 'am-fs-tall-video' : 'am-fs-bg-video');

      const reveal = () => {
        if (this._fsBackdrop !== state || abort.signal.aborted) return;
        this._syncFullscreenVideoToForeground(video);
        video.classList.add('is-ready');
        rootEl.classList.add(FS_READY_CLASS);
        this._applyPlaybackToVideo(video);
      };
      video.addEventListener('loadeddata', reveal, { once: true });
      video.addEventListener('canplay', reveal, { once: true });

      layerEl.appendChild(video);
      state.video = video;

      try {
        state.cleanup = await this._playHlsOnVideo(video, streamUrl, abort.signal, () => {
          if (this._fsBackdrop === state) {
            // Fall back smoothly to Apple palette gradient if background video fails
            video.remove();
            state.video = null;
            layerEl.appendChild(el('div', 'am-fs-palette-bg'));
            rootEl.classList.remove(FS_FULLBLEED_CLASS);
            rootEl.classList.add(FS_READY_CLASS);
          }
        });
        if (video.readyState >= 2) reveal();
      } catch (err) {
        console.warn(`[${PLUGIN_ID}] Fullscreen backdrop video failed:`, err);
        if (!abort.signal.aborted && this._fsBackdrop === state) {
          video.remove();
          state.video = null;
          layerEl.appendChild(el('div', 'am-fs-palette-bg'));
          rootEl.classList.remove(FS_FULLBLEED_CLASS);
          rootEl.classList.add(FS_READY_CLASS);
        }
      }
    },

    _syncFullscreenVideoToForeground(bgVideo) {
      if (!bgVideo || !Number.isFinite(bgVideo.duration) || bgVideo.duration <= 0) return;
      for (const [host, st] of this._overlays) {
        if (!st.video || !host.isConnected) continue;
        if (host.classList.contains('desktop-art-wrapper') || host.classList.contains('art-container')) {
          const fgTime = st.video.currentTime;
          if (Number.isFinite(fgTime) && Math.abs(bgVideo.currentTime - fgTime) > 0.35) {
            try {
              bgVideo.currentTime = fgTime % bgVideo.duration;
            } catch {
              // ignore seek errors before metadata is ready
            }
          }
          break;
        }
      }
    },

    _clearAllOverlays() {
      for (const host of Array.from(this._overlays.keys())) {
        this._removeOverlay(host);
      }
    },

    _removeOverlay(host) {
      const state = this._overlays.get(host);
      if (!state) return;
      this._overlays.delete(host);
      try {
        state.abort.abort();
      } catch {
        // ignore
      }
      if (state.cleanup) {
        try {
          state.cleanup();
        } catch {
          // ignore
        }
      }
      if (state.video) {
        try {
          state.video.pause();
          state.video.removeAttribute('src');
          state.video.load();
          state.video.remove();
        } catch {
          // ignore
        }
      }
      host.classList.remove(HOST_CLASS);
    },

    _detachVideoOnly(host, state) {
      if (!state) return;
      if (state.cleanup) {
        try {
          state.cleanup();
        } catch {
          // ignore
        }
        state.cleanup = null;
      }
      if (state.video) {
        try {
          state.video.pause();
          state.video.removeAttribute('src');
          state.video.load();
          state.video.remove();
        } catch {
          // ignore
        }
        state.video = null;
      }
      host.classList.remove(HOST_CLASS);
    },

    async _attachOverlay(target) {
      this._removeOverlay(target.host);

      const abort = new AbortController();
      const state = {
        video: null,
        key: target.key,
        variant: target.variant,
        abort,
        cleanup: null,
        failed: false,
      };
      this._overlays.set(target.host, state);

      const artwork = await this._getMotionArtwork(target.key, target.meta);
      if (this._destroyed || abort.signal.aborted || this._overlays.get(target.host) !== state) return;
      if (!artwork) return;

      const streamUrl = target.variant === 'tall' ? artwork.tall || artwork.square : artwork.square || artwork.tall;
      if (!streamUrl || !isAllowedAppleUrl(streamUrl)) return;

      const video = createLoopingVideo(VIDEO_CLASS);

      const reveal = () => {
        if (abort.signal.aborted || this._overlays.get(target.host) !== state) return;
        video.classList.add('is-ready');
        this._applyPlaybackToVideo(video);
      };
      video.addEventListener('loadeddata', reveal, { once: true });
      video.addEventListener('canplay', reveal, { once: true });

      target.host.classList.add(HOST_CLASS);
      target.host.appendChild(video);
      state.video = video;

      try {
        state.cleanup = await this._playHlsOnVideo(video, streamUrl, abort.signal, () => {
          // Terminal playback failure: detach <video> but keep state in _overlays so MutationObserver never loops
          if (this._overlays.get(target.host) === state) {
            state.failed = true;
            this._detachVideoOnly(target.host, state);
          }
        });
        if (video.readyState >= 2) reveal();
      } catch (err) {
        console.warn(`[${PLUGIN_ID}] Overlay playback failed for ${target.key}:`, err);
        if (!abort.signal.aborted && this._overlays.get(target.host) === state) {
          state.failed = true;
          this._detachVideoOnly(target.host, state);
        }
      }
    },

    _shouldPlayNow() {
      if (document.hidden) return false;
      if (this._settings.pauseWhenPaused && !this._isPlaying) return false;
      return true;
    },

    _applyPlaybackToVideo(video) {
      if (!video) return;
      if (this._shouldPlayNow()) {
        const playPromise = video.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {});
        }
      } else {
        video.pause();
      }
    },

    _syncPlaybackState() {
      for (const state of this._overlays.values()) {
        if (state.video) this._applyPlaybackToVideo(state.video);
      }
      if (this._fsBackdrop?.video) {
        if (this._shouldPlayNow()) {
          this._syncFullscreenVideoToForeground(this._fsBackdrop.video);
        }
        this._applyPlaybackToVideo(this._fsBackdrop.video);
      }
    },

    async _getMotionArtwork(cacheKey, meta) {
      const cached = this._cache.get(cacheKey);
      if (cached) {
        const age = Date.now() - (cached.fetchedAt || 0);
        const ttl = cached.square || cached.tall ? POSITIVE_TTL_MS : NEGATIVE_TTL_MS;
        if (age >= 0 && age < ttl) {
          // Bump recency for LRU eviction
          this._cache.delete(cacheKey);
          this._cache.set(cacheKey, cached);
          return cached.square || cached.tall ? cached : null;
        }
      }

      if (this._inFlight.has(cacheKey)) {
        return this._inFlight.get(cacheKey);
      }

      const task = (async () => {
        try {
          const storefront = this._settings.storefront || DEFAULT_STOREFRONT;
          const albumId = await this._resolveAlbumId(meta, storefront);
          if (!albumId) {
            this._cache.set(cacheKey, { square: null, tall: null, fetchedAt: Date.now() });
            void this._saveCache();
            return null;
          }

          const editorial = await this._fetchEditorialVideo(storefront, albumId);
          const result = {
            square: editorial?.square || null,
            tall: editorial?.tall || null,
            palette: editorial?.palette || null,
            albumId,
            fetchedAt: Date.now(),
          };
          this._cache.set(cacheKey, result);
          void this._saveCache();
          return result.square || result.tall ? result : null;
        } catch (err) {
          console.warn(`[${PLUGIN_ID}] Artwork lookup failed:`, err);
          return null;
        } finally {
          this._inFlight.delete(cacheKey);
        }
      })();

      this._inFlight.set(cacheKey, task);
      return task;
    },

    async _resolveAlbumId(meta, storefront) {
      const targetArtist = normalizeText(meta.artist);
      const targetAlbum = normalizeText(meta.album);

      if (meta.album) {
        const term = encodeURIComponent([meta.artist, meta.album].filter(Boolean).join(' ').trim());
        const url = `https://itunes.apple.com/search?term=${term}&entity=album&limit=8&country=${storefront}`;
        const res = await this.api.fetch(url);
        if (res && res.ok) {
          const data = await res.json();
          const items = Array.isArray(data?.results) ? data.results : [];
          let best = null;
          let bestScore = -1;
          for (const item of items) {
            if (!item.collectionId) continue;
            const score = scoreAlbumCandidate(item, targetArtist, targetAlbum);
            if (score > bestScore) {
              bestScore = score;
              best = item;
            }
          }
          if (best && bestScore >= 40) return String(best.collectionId);
        }
      }

      if (meta.title) {
        const term = encodeURIComponent([meta.artist, meta.title].filter(Boolean).join(' ').trim());
        const url = `https://itunes.apple.com/search?term=${term}&entity=song&limit=6&country=${storefront}`;
        const res = await this.api.fetch(url);
        if (res && res.ok) {
          const data = await res.json();
          const items = Array.isArray(data?.results) ? data.results : [];
          const targetTitle = normalizeText(meta.title);
          const match = items.find((item) => {
            if (!item.collectionId) return false;
            const t = normalizeText(item.trackName || '');
            const a = normalizeText(item.artistName || '');
            const titleOk = t === targetTitle || t.includes(targetTitle) || targetTitle.includes(t);
            const artistOk = !targetArtist || a.includes(targetArtist) || targetArtist.includes(a);
            return titleOk && artistOk;
          });
          if (match) return String(match.collectionId);
        }
      }

      return null;
    },

    async _fetchEditorialVideo(storefront, albumId) {
      const pageUrl = `https://music.apple.com/${encodeURIComponent(storefront)}/album/${encodeURIComponent(albumId)}`;
      const res = await this.api.fetch(pageUrl, {
        headers: {
          Accept: 'text/html',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      if (!res || !res.ok) return null;

      const html = await res.text();
      if (!html) return null;

      let square = null;
      let tall = null;
      let palette = null;

      // Primary: parse Apple Music's embedded serialized-server-data JSON (no auth token required)
      const ssdMatch = html.match(/<script[^>]+id="serialized-server-data"[^>]*>([\s\S]*?)<\/script>/i);
      if (ssdMatch && ssdMatch[1]) {
        try {
          const parsed = JSON.parse(ssdMatch[1]);
          const scan = (node, depth) => {
            if (!node || typeof node !== 'object' || depth > 14 || (square && tall && palette)) return;
            if (Array.isArray(node)) {
              for (let i = 0; i < node.length; i++) {
                scan(node[i], depth + 1);
                if (square && tall && palette) return;
              }
              return;
            }
            if (!square) {
              const sqObj = node.motionDetailSquare || node.motionSquareVideo1x1;
              const sq = sqObj?.video;
              if (typeof sq === 'string' && isAllowedAppleUrl(sq)) {
                square = sq;
                if (!palette) palette = extractPaletteFromFrame(sqObj.previewFrame);
              }
            }
            if (!tall) {
              const tlObj = node.motionDetailTall || node.motionTallVideo3x4;
              const tl = tlObj?.video;
              if (typeof tl === 'string' && isAllowedAppleUrl(tl)) {
                tall = tl;
                if (!palette) palette = extractPaletteFromFrame(tlObj.previewFrame);
              }
            }
            for (const key of Object.keys(node)) {
              scan(node[key], depth + 1);
              if (square && tall && palette) return;
            }
          };
          scan(parsed, 0);
        } catch {
          // fall through to regex fallback
        }
      }

      // Fallback: regex extract from HTML if serialized-server-data JSON changes shape
      if (!square) {
        const m = html.match(/"motion(?:DetailSquare|SquareVideo1x1)"\s*:\s*\{[^}]*"video"\s*:\s*"(https:[^"]+\.m3u8)"/i);
        if (m && m[1]) {
          const url = m[1].replace(/\\\//g, '/');
          if (isAllowedAppleUrl(url)) square = url;
        }
      }
      if (!tall) {
        const m = html.match(/"motion(?:DetailTall|TallVideo3x4)"\s*:\s*\{[^}]*"video"\s*:\s*"(https:[^"]+\.m3u8)"/i);
        if (m && m[1]) {
          const url = m[1].replace(/\\\//g, '/');
          if (isAllowedAppleUrl(url)) tall = url;
        }
      }

      if (!square && !tall) return null;
      return { square, tall, palette };
    },

    async _fetchBinaryViaBlob(url, signal) {
      if (signal.aborted) throw new Error('aborted');
      const blobUrl = await this.api.fetchBlob(url, 'video/mp4');
      try {
        if (signal.aborted) throw new Error('aborted');
        const resp = await fetch(blobUrl);
        if (!resp.ok) throw new Error(`blob read failed: ${resp.status}`);
        return await resp.arrayBuffer();
      } finally {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {
          // ignore
        }
      }
    },

    async _resolveStreamMedia(m3u8Url, signal) {
      const quality = this._settings.quality === '1080p' ? '1080p' : '720p';
      const cacheKey = `${m3u8Url}|${quality}`;
      if (this._mp4Cache.has(cacheKey)) {
        return this._mp4Cache.get(cacheKey);
      }

      const masterRes = await this.api.fetch(m3u8Url);
      if (!masterRes || !masterRes.ok) throw new Error(`master playlist fetch failed (${masterRes?.status})`);
      const masterText = await masterRes.text();
      if (signal.aborted) throw new Error('aborted');

      // 800 cap includes Apple's 768x768 SDR H.264 variant; 1080 picks 1080x1080
      const maxHeight = quality === '1080p' ? 1080 : 800;
      const variants = parseMasterPlaylist(masterText, m3u8Url);
      const chosen = pickBestVariant(variants, maxHeight);
      if (!chosen) throw new Error('no compatible HLS variant');

      const mediaRes = await this.api.fetch(chosen.uri);
      if (!mediaRes || !mediaRes.ok) throw new Error(`media playlist fetch failed (${mediaRes?.status})`);
      const mediaText = await mediaRes.text();
      if (signal.aborted) throw new Error('aborted');

      const playlist = parseMediaPlaylist(mediaText, chosen.uri);
      if (!playlist.segments.length) throw new Error('no media segments');

      const uniqueUrls = Array.from(new Set([playlist.initUrl, ...playlist.segments].filter(Boolean)));
      const mp4Url =
        uniqueUrls.length === 1 && isAllowedAppleUrl(uniqueUrls[0]) ? uniqueUrls[0] : null;

      const resolved = { mp4Url, uniqueUrls, codecs: chosen.codecs };
      this._mp4Cache.set(cacheKey, resolved);
      return resolved;
    },

    async _playHlsOnVideo(video, m3u8Url, signal, onFatalError) {
      // On iOS / macOS WebKit (AVFoundation), native HLS (.m3u8) plays Apple's hlsf streams
      // reliably in hardware, whereas raw fragmented hlsf .mp4 can fail or hang.
      const canNativeHls = video.canPlayType('application/vnd.apple.mpegurl');
      if (isAppleWebKit() && (canNativeHls === 'probably' || canNativeHls === 'maybe')) {
        let fallbackCleanup = null;
        let triedMp4Fallback = false;

        const onNativeError = async () => {
          if (signal.aborted) return;
          if (!triedMp4Fallback) {
            triedMp4Fallback = true;
            console.warn(`[${PLUGIN_ID}] Native WebKit HLS failed (code=${video.error?.code}), falling back to direct MP4`);
            try {
              const resolved = await this._resolveStreamMedia(m3u8Url, signal);
              if (signal.aborted) return;
              if (resolved.mp4Url) {
                video.src = resolved.mp4Url;
                video.load();
                return;
              }
            } catch (err) {
              console.warn(`[${PLUGIN_ID}] MP4 fallback after native HLS failed:`, err);
            }
          }
          if (typeof onFatalError === 'function') onFatalError();
        };

        video.addEventListener('error', onNativeError);
        video.src = m3u8Url;
        return () => {
          video.removeEventListener('error', onNativeError);
          if (fallbackCleanup) fallbackCleanup();
        };
      }

      // On Chromium / WebView2 / Android, resolve master + media .m3u8 to a direct H.264 SDR .mp4 URL.
      const resolved = await this._resolveStreamMedia(m3u8Url, signal);
      if (signal.aborted) throw new Error('aborted');

      if (resolved.mp4Url) {
        let blobUrl = null;
        let triedBlobFallback = false;

        const onVideoError = async () => {
          if (signal.aborted) return;
          const errCode = video.error?.code;
          if (!triedBlobFallback) {
            triedBlobFallback = true;
            console.warn(`[${PLUGIN_ID}] Direct MP4 playback failed (code=${errCode}), retrying via fetchBlob:`, resolved.mp4Url);
            try {
              blobUrl = await this.api.fetchBlob(resolved.mp4Url, 'video/mp4');
              if (signal.aborted) {
                URL.revokeObjectURL(blobUrl);
                blobUrl = null;
                return;
              }
              video.src = blobUrl;
              video.load();
              return;
            } catch (blobErr) {
              console.warn(`[${PLUGIN_ID}] fetchBlob MP4 fallback failed:`, blobErr);
            }
          }
          console.warn(`[${PLUGIN_ID}] Video playback failed permanently (code=${errCode}):`, resolved.mp4Url);
          if (typeof onFatalError === 'function') onFatalError();
        };

        video.addEventListener('error', onVideoError);
        video.src = resolved.mp4Url;

        return () => {
          video.removeEventListener('error', onVideoError);
          if (blobUrl) {
            try {
              URL.revokeObjectURL(blobUrl);
            } catch {
              // ignore
            }
            blobUrl = null;
          }
        };
      }

      // Multi-segment fallback: native HLS (WebKit) or MSE
      const canNative = video.canPlayType('application/vnd.apple.mpegurl');
      if (canNative === 'probably') {
        const onVideoError = () => {
          if (!signal.aborted && typeof onFatalError === 'function') onFatalError();
        };
        video.addEventListener('error', onVideoError, { once: true });
        video.src = m3u8Url;
        return () => {
          video.removeEventListener('error', onVideoError);
        };
      }

      if (typeof MediaSource === 'undefined') {
        throw new Error('MSE unavailable');
      }

      const videoCodec = extractVideoCodec(resolved.codecs);
      const mime = `video/mp4; codecs="${videoCodec}"`;
      if (!MediaSource.isTypeSupported(mime)) {
        throw new Error(`codec not supported: ${mime}`);
      }

      const mediaSource = new MediaSource();
      const objectUrl = URL.createObjectURL(mediaSource);
      video.src = objectUrl;

      const cleanup = () => {
        try {
          if (mediaSource.readyState === 'open') {
            mediaSource.endOfStream();
          }
        } catch {
          // ignore
        }
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {
          // ignore
        }
      };

      const sourceOpenPromise = new Promise((resolve, reject) => {
        const onOpen = () => {
          signal.removeEventListener('abort', onAbort);
          resolve();
        };
        const onAbort = () => {
          mediaSource.removeEventListener('sourceopen', onOpen);
          reject(new Error('aborted'));
        };
        if (signal.aborted) {
          reject(new Error('aborted'));
          return;
        }
        mediaSource.addEventListener('sourceopen', onOpen, { once: true });
        signal.addEventListener('abort', onAbort, { once: true });
      });

      await sourceOpenPromise;
      if (signal.aborted || mediaSource.readyState !== 'open') {
        cleanup();
        throw new Error('aborted');
      }

      const sb = mediaSource.addSourceBuffer(mime);
      for (const url of resolved.uniqueUrls) {
        if (signal.aborted || mediaSource.readyState !== 'open') break;
        const bytes = await this._fetchBinaryViaBlob(url, signal);
        if (signal.aborted || mediaSource.readyState !== 'open') break;
        await waitForSourceBufferUpdate(sb, signal);
        sb.appendBuffer(bytes);
        await waitForSourceBufferUpdate(sb, signal);
      }

      if (!signal.aborted && mediaSource.readyState === 'open') {
        try {
          mediaSource.endOfStream();
        } catch {
          // ignore
        }
      }

      return cleanup;
    },
  };

  if (typeof Audion !== 'undefined' && Audion.register) {
    Audion.register(AppleMusicMotionCover);
  } else {
    window.AppleMusicMotionCover = AppleMusicMotionCover;
    window.AudionPlugin = AppleMusicMotionCover;
  }
})();
