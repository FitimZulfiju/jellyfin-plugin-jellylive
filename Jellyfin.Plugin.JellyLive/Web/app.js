(() => {
  if (window.__jellyliveLoaded) return;
  window.__jellyliveLoaded = true;

  const CAT_ALL = "__ALL__";
  const CAT_FAV = "__FAV__";
  const CAT_RECENT = "__RECENT__";
  const TAB_LIVE = "live";
  const TAB_EPG = "epg";
  const TAB_VOD = "vod";

  const svgIcon = (paths, cls = "lf-ico") =>
    `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

  const ICONS = {
    home: svgIcon('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>'),
    tv: svgIcon('<rect x="2" y="7" width="20" height="15" rx="2"/><polyline points="17 2 12 7 7 2"/>'),
    film: svgIcon('<rect x="2" y="2" width="20" height="20" rx="2.18"/><line x1="7" y1="2" x2="7" y2="22"/><line x1="17" y1="2" x2="17" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="2" y1="7" x2="7" y2="7"/><line x1="2" y1="17" x2="7" y2="17"/><line x1="17" y1="17" x2="22" y2="17"/><line x1="17" y1="7" x2="22" y2="7"/>'),
    series: svgIcon('<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>'),
    calendar: svgIcon('<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>'),
    search: svgIcon('<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>'),
    layout: svgIcon('<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>'),
    list: svgIcon('<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>'),
    chevUp: svgIcon('<polyline points="18 15 12 9 6 15"/>'),
    chevDown: svgIcon('<polyline points="6 9 12 15 18 9"/>'),
    maximize: svgIcon('<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>'),
    info: svgIcon('<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>'),
    plus: svgIcon('<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>'),
    stop: svgIcon('<rect x="6" y="6" width="12" height="12" rx="1.5"/>'),
  };

  const state = {
    bootstrapped: false,
    wasOnLiveTv: false,
    lastVisKey: "",
    enabled: true,
    replaceDefault: true,
    defaultTab: TAB_LIVE,
    showVodTab: true,
    vodLibraryMode: "iptv_only",
    customVodLibraries: "",
    showEpgTab: true,
    hasFallbackEpg: false,
    classicOverride: false,
    loading: false,
    activeTab: TAB_LIVE,
    categories: [],
    byNumber: {},
    byName: {},
    channels: [],
    selectedCategory: CAT_ALL,
    search: "",
    selectedChannelId: null,
    hls: null,
    activeSession: null,
    epgRequestId: 0,
    epgGridRequestId: 0,
    vodLibraries: [],
    vodLibraryId: null,
    vodItems: [],
    vodTotal: 0,
    vodStartIndex: 0,
    vodLoading: false,
    vodSearchTimer: null,
    selectedVodId: null,
    vodHls: null,
    vodSession: null,
    streamCtrl: {},
  };

  let rootEl = null;
  let reopenPill = null;
  let detailsModalEl = null;
  let searchDialogEl = null;
  let hlsScriptPromise = null;

  function normalizeName(raw) {
    return String(raw || "").trim().replace(/\s+/g, " ").toLowerCase();
  }

  function isLiveTvRoute() {
    const hash = (window.location.hash || "").toLowerCase();
    const path = (window.location.pathname || "").toLowerCase();
    // Never hijack Jellyfin Admin Dashboard routes (#/dashboard/livetv, #/dashboard/...)
    if (hash.includes("/dashboard") || path.includes("/dashboard")) return false;
    // Match ONLY the viewer Live TV screen (#/livetv, #!/livetv, #/livetv?..., #/livetv.html)
    return /^#!?\/livetv(?:$|[/?#]|\.html)/.test(hash) || /\/livetv(?:$|[/?#])/.test(path);
  }

  function getApi() {
    return window.ApiClient || null;
  }

  function parseRgb(colorStr) {
    const m = String(colorStr || "").match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([0-9.]+))?\s*\)/i);
    if (!m) return null;
    const a = m[4] === undefined ? 1 : parseFloat(m[4]);
    return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a };
  }

  function syncThemeFromJellyfin() {
    if (!rootEl) return;
    const bodyStyle = window.getComputedStyle(document.body);
    const rootStyle = window.getComputedStyle(document.documentElement);

    // 1. Background color from Jellyfin's backgroundContainer or body
    let bgColor = "";
    for (const sel of [".backgroundContainer:not(.withBackdrop)", "body", "html"]) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const c = window.getComputedStyle(el).backgroundColor;
      const rgb = parseRgb(c);
      if (rgb && rgb.a > 0.2) {
        bgColor = `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
        break;
      }
    }
    if (!bgColor) bgColor = "#101010";

    const bgRgb = parseRgb(bgColor) || { r: 16, g: 16, b: 16 };
    const luminance = (0.2126 * bgRgb.r + 0.7152 * bgRgb.g + 0.0722 * bgRgb.b) / 255;
    const isLight = luminance > 0.55;

    // 2. Text color & font family from Jellyfin body
    const textRgb = parseRgb(bodyStyle.color);
    const textColor = textRgb && textRgb.a > 0.2
      ? `rgb(${textRgb.r}, ${textRgb.g}, ${textRgb.b})`
      : isLight ? "#0f172a" : "#f1f5f9";

    // 3. Accent color from SleekFin / Jellyfin CSS vars or active controls
    let accent =
      rootStyle.getPropertyValue("--sleekfin-accent").trim() ||
      rootStyle.getPropertyValue("--accent").trim() ||
      rootStyle.getPropertyValue("--jf-palette-primary-main").trim() ||
      rootStyle.getPropertyValue("--theme-primary-color").trim();

    if (!accent) {
      const probe = document.querySelector(".button-submit, .emby-tab-button-active, .navMenuOption-selected");
      if (probe) {
        const ps = window.getComputedStyle(probe);
        const bgP = parseRgb(ps.backgroundColor);
        const fgP = parseRgb(ps.color);
        if (bgP && bgP.a > 0.4 && !(bgP.r === bgP.g && bgP.g === bgP.b)) {
          accent = `rgb(${bgP.r}, ${bgP.g}, ${bgP.b})`;
        } else if (fgP && fgP.a > 0.4 && !(fgP.r === fgP.g && fgP.g === fgP.b)) {
          accent = `rgb(${fgP.r}, ${fgP.g}, ${fgP.b})`;
        }
      }
    }
    if (!accent) accent = "#00a4dc";

    // 4. Apply tokens to root so JellyLive + details modal + reopen pill stay 100% consistent
    const targets = [rootEl, detailsModalEl, reopenPill].filter(Boolean);
    for (const el of targets) {
      el.style.setProperty("--lf-bg", bgColor);
      el.style.setProperty("--lf-text", textColor);
      el.style.setProperty("--lf-accent", accent);
      el.style.setProperty("--lf-font", bodyStyle.fontFamily || "inherit");
      el.style.setProperty(
        "--lf-surface",
        isLight
          ? `color-mix(in srgb, ${bgColor} 94%, #000 6%)`
          : `color-mix(in srgb, ${bgColor} 90%, #fff 10%)`
      );
      el.style.setProperty(
        "--lf-surface-2",
        isLight
          ? `color-mix(in srgb, ${bgColor} 88%, #000 12%)`
          : `color-mix(in srgb, ${bgColor} 84%, #fff 16%)`
      );
      el.style.setProperty(
        "--lf-surface-hover",
        isLight
          ? `color-mix(in srgb, ${bgColor} 82%, #000 18%)`
          : `color-mix(in srgb, ${bgColor} 78%, #fff 22%)`
      );
      el.style.setProperty(
        "--lf-stage-bg",
        isLight
          ? `color-mix(in srgb, ${bgColor} 96%, #000 4%)`
          : `color-mix(in srgb, ${bgColor} 92%, #000 8%)`
      );
    }
  }

  function recentsKey() {
    const api = getApi();
    const uid = api?.getCurrentUserId?.() || "anon";
    return `jellylive:recents:${uid}`;
  }

  function getRecents() {
    try {
      const raw = localStorage.getItem(recentsKey());
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function pushRecent(channelId) {
    const list = [channelId, ...getRecents().filter((id) => id !== channelId)].slice(0, 25);
    try {
      localStorage.setItem(recentsKey(), JSON.stringify(list));
    } catch {
      /* ignore */
    }
  }

  function formatTime(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function programProgress(prog) {
    if (!prog?.StartDate || !prog?.EndDate) return 0;
    const start = Date.parse(prog.StartDate);
    const end = Date.parse(prog.EndDate);
    const now = Date.now();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
    return Math.max(0, Math.min(100, Math.round(((now - start) / (end - start)) * 100)));
  }

  function resolveCategory(ch) {
    const num = String(ch.ChannelNumber || ch.Number || "").trim();
    if (num && state.byNumber[num]) return state.byNumber[num];
    const norm = normalizeName(ch.Name);
    if (norm && state.byName[norm]) return state.byName[norm];
    if (Array.isArray(ch.Tags) && ch.Tags.length > 0) return ch.Tags[0];
    return "Uncategorized";
  }

  async function apiJson(path, opts = {}) {
    const api = getApi();
    if (!api) throw new Error("Jellyfin ApiClient not ready");
    const url = api.getUrl(path);
    const token = api.accessToken?.() || "";
    const headers = {
      ...(opts.headers || {}),
      Authorization: `MediaBrowser Token="${token}"`,
    };
    const res = await fetch(url, { ...opts, headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (res.status === 204) return null;
    return res.json();
  }

  async function ensureHlsJs() {
    if (window.Hls) return window.Hls;
    if (!hlsScriptPromise) {
      hlsScriptPromise = new Promise((resolve) => {
        const s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/hls.js@1.5.18/dist/hls.min.js";
        s.onload = () => resolve(window.Hls || null);
        s.onerror = () => resolve(null);
        document.head.appendChild(s);
      });
    }
    return hlsScriptPromise;
  }

  function updateLiveDot() {
    const dot = rootEl?.querySelector(".lf-live-dot");
    if (!dot) return;
    const liveVid = rootEl?.querySelector("#lf-video");
    const vodVid = rootEl?.querySelector("#lf-vod-video");
    const livePlaying = !!(liveVid && !liveVid.paused && !liveVid.ended && liveVid.readyState >= 2);
    const vodPlaying = !!(vodVid && !vodVid.paused && !vodVid.ended && vodVid.readyState >= 2);
    dot.classList.toggle("is-live", livePlaying);
    dot.classList.toggle("is-vod", !livePlaying && vodPlaying);
    dot.title = livePlaying
      ? `Live: ${state.selectedChannel?.Name || "Playing"}`
      : vodPlaying
        ? `VOD: ${state.selectedVodItem?.Name || "Playing"}`
        : "Idle";
  }

  function getStopBtn(hlsKey) {
    return rootEl?.querySelector(hlsKey === "vodHls" ? "#lf-vod-btn-stop" : "#lf-btn-stop");
  }

  function clearStreamControl(hlsKey) {
    const prev = state.streamCtrl[hlsKey];
    if (prev) {
      if (prev.timer) window.clearTimeout(prev.timer);
      try { prev.abort?.abort(); } catch { /* noop */ }
      prev.aborted = true;
    }
    const nextSeq = (prev?.seq || 0) + 1;
    state.streamCtrl[hlsKey] = { seq: nextSeq, abort: null, timer: null, aborted: false };
    const stopBtn = getStopBtn(hlsKey);
    if (stopBtn) stopBtn.hidden = true;
    return state.streamCtrl[hlsKey];
  }

  async function teardownSession(hlsKey, sessionKey, videoEl) {
    clearStreamControl(hlsKey);
    if (state[hlsKey]) {
      try { state[hlsKey].destroy(); } catch { /* noop */ }
      state[hlsKey] = null;
    }
    if (videoEl) {
      try {
        videoEl.pause();
        videoEl.removeAttribute("src");
        videoEl.load();
      } catch { /* noop */ }
    }
    const sess = state[sessionKey];
    state[sessionKey] = null;
    updateLiveDot();
    if (!sess) return;
    try {
      if (sess.playSessionId) {
        await apiJson(
          `Videos/ActiveEncodings?deviceId=${encodeURIComponent(sess.deviceId)}&playSessionId=${encodeURIComponent(sess.playSessionId)}`,
          { method: "DELETE" }
        );
      }
      if (sess.liveStreamId) {
        await apiJson(`LiveStreams/Close?liveStreamId=${encodeURIComponent(sess.liveStreamId)}`, {
          method: "POST",
        });
      }
    } catch {
      /* best-effort cleanup */
    }
  }

  async function stopActiveStream() {
    await teardownSession("hls", "activeSession", rootEl?.querySelector("#lf-video"));
  }

  async function stopVodStream() {
    await teardownSession("vodHls", "vodSession", rootEl?.querySelector("#lf-vod-video"));
  }

  async function startJellyfinHls({ itemId, videoEl, hlsKey, sessionKey, onStatus, autoOpenLive }) {
    const api = getApi();
    const userId = api?.getCurrentUserId?.();
    const deviceId = api?.deviceId?.() || `jellylive-${Date.now()}`;
    if (!api || !userId) {
      onStatus("Sign in to Jellyfin to watch.");
      return;
    }

    const ctrl = clearStreamControl(hlsKey);
    const seq = ctrl.seq;
    const abort = new AbortController();
    ctrl.abort = abort;
    const isStale = () => state.streamCtrl[hlsKey]?.seq !== seq || abort.signal.aborted;

    const stopBtn = getStopBtn(hlsKey);
    if (stopBtn) stopBtn.hidden = false;

    const clearWatchdog = () => {
      if (ctrl.timer) {
        window.clearTimeout(ctrl.timer);
        ctrl.timer = null;
      }
    };

    // 18-second startup watchdog so dead/hung streams never spin forever
    ctrl.timer = window.setTimeout(() => {
      if (isStale()) return;
      void teardownSession(hlsKey, sessionKey, videoEl).then(() => {
        onStatus("Stream timed out (channel offline or unavailable). Pick another title or try again.");
      });
    }, 18000);

    const onMediaReady = () => {
      clearWatchdog();
      if (!isStale()) onStatus("");
    };
    videoEl.addEventListener("playing", onMediaReady, { once: true });
    videoEl.addEventListener("loadeddata", onMediaReady, { once: true });

    let playbackInfo;
    try {
      playbackInfo = await apiJson(`Items/${itemId}/PlaybackInfo?UserId=${encodeURIComponent(userId)}`, {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          UserId: userId,
          AutoOpenLiveStream: !!autoOpenLive,
          DeviceProfile: {
            Name: "JellyLive Web",
            MaxStreamingBitrate: 30000000,
            TranscodingProfiles: [
              {
                Container: "ts",
                Type: "Video",
                VideoCodec: "h264",
                AudioCodec: "aac",
                Protocol: "hls",
                Context: "Streaming",
                MaxAudioChannels: "2",
                MinSegments: 1,
                BreakOnNonKeyFrames: true,
              },
            ],
            DirectPlayProfiles: [],
          },
        }),
      });
    } catch (err) {
      clearWatchdog();
      if (isStale() || err?.name === "AbortError") return;
      if (stopBtn) stopBtn.hidden = true;
      onStatus(`Could not start stream (${err?.message || "request failed"}).`);
      return;
    }

    if (isStale()) return;

    const source = playbackInfo?.MediaSources?.[0];
    if (!source) {
      clearWatchdog();
      if (stopBtn) stopBtn.hidden = true;
      onStatus("No playable stream returned by Jellyfin.");
      return;
    }

    const playSessionId = playbackInfo.PlaySessionId || "";
    state[sessionKey] = {
      liveStreamId: source.LiveStreamId || null,
      playSessionId,
      deviceId,
    };

    const token = api.accessToken?.() || "";
    const streamUrl = source.TranscodingUrl
      ? api.getUrl(source.TranscodingUrl.replace(/^\//, ""))
      : api.getUrl(
          `Videos/${itemId}/master.m3u8?MediaSourceId=${encodeURIComponent(source.Id)}&PlaySessionId=${encodeURIComponent(playSessionId)}&DeviceId=${encodeURIComponent(deviceId)}&VideoCodec=h264&AudioCodec=aac&MaxAudioChannels=2&TranscodingMaxAudioChannels=2&SegmentContainer=ts&BreakOnNonKeyFrames=true&api_key=${encodeURIComponent(token)}`
        );

    const HlsCtor = await ensureHlsJs();
    if (isStale()) return;

    if (HlsCtor && HlsCtor.isSupported()) {
      const hls = new HlsCtor({
        enableWorker: true,
        lowLatencyMode: false,
        backBufferLength: 30,
        manifestLoadingTimeOut: 12000,
        manifestLoadingMaxRetry: 1,
        levelLoadingTimeOut: 12000,
        levelLoadingMaxRetry: 1,
      });
      state[hlsKey] = hls;
      let networkRetries = 0;
      let mediaRetries = 0;

      hls.on(HlsCtor.Events.MANIFEST_PARSED, () => {
        if (isStale()) return;
        onStatus("");
        videoEl.play().catch(() => {});
      });
      hls.on(HlsCtor.Events.ERROR, (_ev, data) => {
        if (isStale() || !data?.fatal) return;
        const httpCode = data?.response?.code || 0;
        const hardFail = httpCode === 403 || httpCode === 404 || httpCode >= 500;
        if (data.type === HlsCtor.ErrorTypes.NETWORK_ERROR && !hardFail && networkRetries < 2) {
          networkRetries++;
          hls.startLoad();
        } else if (data.type === HlsCtor.ErrorTypes.MEDIA_ERROR && mediaRetries < 2) {
          mediaRetries++;
          hls.recoverMediaError();
        } else {
          const detail = httpCode ? `HTTP ${httpCode}` : (data.details || "stream unavailable");
          void teardownSession(hlsKey, sessionKey, videoEl).then(() => {
            onStatus(`Stream failed (${detail}). Pick another title or click to retry.`);
          });
        }
      });
      hls.loadSource(streamUrl);
      hls.attachMedia(videoEl);
    } else if (videoEl.canPlayType("application/vnd.apple.mpegurl")) {
      videoEl.src = streamUrl;
      videoEl.addEventListener("loadedmetadata", () => {
        if (isStale()) return;
        onStatus("");
        videoEl.play().catch(() => {});
      }, { once: true });
    } else {
      clearWatchdog();
      if (stopBtn) stopBtn.hidden = true;
      onStatus("Browser does not support HLS playback.");
    }
  }

  function setPlayerStatus(text) {
    const el = rootEl?.querySelector("#lf-player-status");
    if (!el) return;
    if (!text) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.textContent = text;
  }

  async function playChannel(channel) {
    if (!channel) return;
    state.selectedChannelId = channel.Id;
    pushRecent(channel.Id);
    renderChannels();
    renderNowBar(channel);
    void loadChannelEpg(channel);

    await stopActiveStream();
    setPlayerStatus(`Tuning ${channel.Name}…`);
    try {
      await startJellyfinHls({
        itemId: channel.Id,
        videoEl: rootEl.querySelector("#lf-video"),
        hlsKey: "hls",
        sessionKey: "activeSession",
        onStatus: setPlayerStatus,
        autoOpenLive: true,
      });
    } catch (err) {
      setPlayerStatus(`Could not start ${channel.Name}: ${err?.message || "Playback error"}`);
    }
  }

  async function loadChannelEpg(channel) {
    const reqId = ++state.epgRequestId;
    const listEl = rootEl?.querySelector("#lf-epg-list");
    if (!listEl) return;
    listEl.innerHTML = `<div class="lf-epg-row"><span class="lf-epg-time">Loading…</span><span>Fetching guide…</span></div>`;

    try {
      const api = getApi();
      const userId = api?.getCurrentUserId?.();
      const nowIso = new Date().toISOString();
      const data = await apiJson(
        `LiveTv/Programs?ChannelIds=${encodeURIComponent(channel.Id)}&UserId=${encodeURIComponent(userId)}&MinEndDate=${encodeURIComponent(nowIso)}&Limit=6&SortBy=StartDate`
      );
      if (reqId !== state.epgRequestId) return;
      let items = data?.Items || [];
      if (!items.length && state.hasFallbackEpg && channel.Name) {
        const fb = await apiJson(`JellyLive/epg?names=${encodeURIComponent(channel.Name)}`).catch(() => null);
        const fbList = fb?.programsByKey?.[channel.Name] || [];
        items = fbList.map((p) => ({
          Name: p.Title ?? p.title,
          Overview: p.Overview ?? p.overview,
          StartDate: p.StartDate ?? p.startDate,
          EndDate: p.EndDate ?? p.endDate,
        }));
      }
      if (!items.length) {
        listEl.innerHTML = `<div class="lf-epg-row"><span class="lf-epg-time">EPG</span><span>No upcoming program guide available for this channel.</span></div>`;
        return;
      }
      listEl.replaceChildren();
      items.forEach((p, idx) => {
        const row = document.createElement("div");
        row.className = `lf-epg-row${idx === 0 ? " now" : ""}`;
        const time = document.createElement("div");
        time.className = "lf-epg-time";
        time.textContent = `${formatTime(p.StartDate)} – ${formatTime(p.EndDate)}`;
        const info = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = p.Name || "Live Broadcast";
        info.append(title);
        if (p.Overview) {
          const ov = document.createElement("div");
          ov.style.color = "var(--lf-muted)";
          ov.style.fontSize = "0.75rem";
          ov.style.marginTop = "2px";
          ov.textContent = p.Overview.slice(0, 160);
          info.append(ov);
        }
        row.append(time, info);
        listEl.append(row);
      });
    } catch {
      if (reqId === state.epgRequestId) {
        listEl.innerHTML = `<div class="lf-epg-row"><span class="lf-epg-time">EPG</span><span>Guide unavailable.</span></div>`;
      }
    }
  }

  function channelMatchesQuery(ch, q) {
    if (!q) return true;
    return (
      (ch.Name || "").toLowerCase().includes(q) ||
      String(ch.ChannelNumber || ch.Number || "").toLowerCase().includes(q) ||
      (ch.CurrentProgram?.Name || "").toLowerCase().includes(q) ||
      (ch.__category || "").toLowerCase().includes(q)
    );
  }

  function filteredChannels() {
    const q = state.search.trim().toLowerCase();
    const recents = state.selectedCategory === CAT_RECENT ? getRecents() : null;

    let list = state.channels.filter((ch) => {
      if (state.selectedCategory === CAT_FAV && !ch.UserData?.IsFavorite) return false;
      if (state.selectedCategory === CAT_RECENT && !recents.includes(ch.Id)) return false;
      if (
        state.selectedCategory !== CAT_ALL &&
        state.selectedCategory !== CAT_FAV &&
        state.selectedCategory !== CAT_RECENT &&
        ch.__category !== state.selectedCategory
      ) {
        return false;
      }
      return channelMatchesQuery(ch, q);
    });

    if (recents) {
      const order = new Map(recents.map((id, i) => [id, i]));
      list = list.sort((a, b) => (order.get(a.Id) ?? 999) - (order.get(b.Id) ?? 999));
    }
    return list;
  }

  function renderCategorySidebar(containerId) {
    const wrap = rootEl?.querySelector(containerId);
    if (!wrap) return;
    wrap.replaceChildren();

    const q = state.search.trim().toLowerCase();
    const matching = q ? state.channels.filter((ch) => channelMatchesQuery(ch, q)) : state.channels;
    const recentIds = new Set(getRecents());

    const counts = new Map();
    let favCount = 0;
    let recentCount = 0;
    for (const ch of matching) {
      counts.set(ch.__category, (counts.get(ch.__category) || 0) + 1);
      if (ch.UserData?.IsFavorite) favCount++;
      if (recentIds.has(ch.Id)) recentCount++;
    }

    const entries = [
      { id: CAT_ALL, label: "All Channels", count: matching.length },
      { id: CAT_FAV, label: "★ Favorites", count: favCount },
      { id: CAT_RECENT, label: "◷ Recently Watched", count: recentCount },
    ];

    const seen = new Set();
    for (const cat of state.categories) {
      if (counts.has(cat)) {
        entries.push({ id: cat, label: cat, count: counts.get(cat) });
        seen.add(cat);
      }
    }
    for (const [cat, cnt] of [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      if (!seen.has(cat)) entries.push({ id: cat, label: cat, count: cnt });
    }

    const countEl = rootEl?.querySelector(
      containerId === "#lf-epg-categories" ? "#lf-epg-cat-count" : "#lf-cat-count"
    );
    if (countEl) countEl.textContent = String(counts.size);

    for (const entry of entries) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `lf-cat-item${state.selectedCategory === entry.id ? " active" : ""}`;
      btn.innerHTML = `<span class="lf-cat-name"></span><span class="lf-cat-count"></span>`;
      btn.querySelector(".lf-cat-name").textContent = entry.label;
      btn.querySelector(".lf-cat-count").textContent = String(entry.count);
      btn.addEventListener("click", () => {
        state.selectedCategory = entry.id;
        renderCategories();
        renderChannels();
        if (state.activeTab === TAB_EPG) void renderEpgGrid();
      });
      wrap.append(btn);
    }
  }

  function renderCategories() {
    renderCategorySidebar("#lf-categories");
    renderCategorySidebar("#lf-epg-categories");
  }

  const CHANNELS_PAGE_SIZE = 150;

  function renderChannels(limit = CHANNELS_PAGE_SIZE) {
    const wrap = rootEl?.querySelector("#lf-channels");
    const countLabel = rootEl?.querySelector("#lf-ch-count");
    if (!wrap) return;

    const list = filteredChannels();
    if (countLabel) countLabel.textContent = `${list.length}`;
    wrap.replaceChildren();

    if (!list.length) {
      const empty = document.createElement("div");
      empty.style.padding = "24px 12px";
      empty.style.color = "var(--lf-muted)";
      empty.style.fontSize = "0.85rem";
      empty.textContent = "No channels match this filter.";
      wrap.append(empty);
      return;
    }

    const api = getApi();
    const frag = document.createDocumentFragment();
    const visible = list.slice(0, limit);
    for (const ch of visible) {
      const row = document.createElement("div");
      row.className = `lf-ch-item${state.selectedChannelId === ch.Id ? " active" : ""}`;
      row.setAttribute("role", "button");
      row.tabIndex = 0;

      const numEl = document.createElement("span");
      numEl.className = "lf-ch-num";
      numEl.textContent = ch.ChannelNumber || ch.Number || "—";

      let logoEl;
      if (ch.ImageTags?.Primary && api) {
        logoEl = document.createElement("img");
        logoEl.className = "lf-ch-logo";
        logoEl.loading = "lazy";
        logoEl.alt = "";
        logoEl.src = api.getUrl(`Items/${ch.Id}/Images/Primary`, { maxHeight: 56, tag: ch.ImageTags.Primary });
      } else {
        logoEl = document.createElement("span");
        logoEl.className = "lf-ch-logo-fallback";
        logoEl.textContent = (ch.Name || "TV").slice(0, 3).toUpperCase();
      }

      const meta = document.createElement("div");
      meta.className = "lf-ch-meta";
      const nameEl = document.createElement("div");
      nameEl.className = "lf-ch-name";
      nameEl.textContent = ch.Name || "Channel";

      const progEl = document.createElement("div");
      progEl.className = "lf-ch-prog";
      progEl.textContent = ch.CurrentProgram?.Name || ch.__category || "Live";

      meta.append(nameEl, progEl);

      const pct = programProgress(ch.CurrentProgram);
      if (pct > 0) {
        const track = document.createElement("div");
        track.className = "lf-progress-track";
        const bar = document.createElement("div");
        bar.className = "lf-progress-bar";
        bar.style.width = `${pct}%`;
        track.append(bar);
        meta.append(track);
      }

      const favBtn = document.createElement("button");
      favBtn.type = "button";
      const isFav = !!ch.UserData?.IsFavorite;
      favBtn.className = `lf-fav-btn${isFav ? " is-fav" : ""}`;
      favBtn.title = isFav ? "Remove favorite" : "Add to favorites";
      favBtn.textContent = isFav ? "★" : "☆";
      favBtn.addEventListener("click", async (ev) => {
        ev.stopPropagation();
        const userId = api?.getCurrentUserId?.();
        if (!api || !userId) return;
        const nextFav = !ch.UserData?.IsFavorite;
        ch.UserData = { ...(ch.UserData || {}), IsFavorite: nextFav };
        renderCategories();
        renderChannels();
        try {
          await apiJson(`Users/${encodeURIComponent(userId)}/FavoriteItems/${encodeURIComponent(ch.Id)}`, {
            method: nextFav ? "POST" : "DELETE",
          });
        } catch {
          ch.UserData.IsFavorite = !nextFav;
          renderCategories();
          renderChannels();
        }
      });

      row.append(numEl, logoEl, meta, favBtn);
      row.addEventListener("click", () => void playChannel(ch));
      row.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          void playChannel(ch);
        }
      });
      frag.append(row);
    }
    if (list.length > visible.length) {
      const moreWrap = document.createElement("div");
      moreWrap.style.cssText = "display:flex;justify-content:center;padding:12px 0;";
      const moreBtn = document.createElement("button");
      moreBtn.type = "button";
      moreBtn.className = "lf-btn lf-btn-primary";
      moreBtn.textContent = `Show more (${list.length - visible.length} remaining)`;
      moreBtn.addEventListener("click", () => renderChannels(limit + 200));
      moreWrap.append(moreBtn);
      frag.append(moreWrap);
    }
    wrap.append(frag);
  }

  function renderNowBar(channel) {
    const chEl = rootEl?.querySelector("#lf-now-channel");
    const subEl = rootEl?.querySelector("#lf-now-sub");
    if (!chEl || !subEl) return;
    if (!channel) {
      chEl.textContent = "Select a channel to start watching";
      subEl.textContent = "Use ↑ / ↓ to zap channels, or / to search.";
      return;
    }
    chEl.textContent = `${channel.ChannelNumber || channel.Number ? `#${channel.ChannelNumber || channel.Number} · ` : ""}${channel.Name}`;
    subEl.textContent = `${channel.__category}${channel.CurrentProgram?.Name ? ` · ${channel.CurrentProgram.Name}` : ""}`;
  }

  /* ── EPG Timeline Grid ────────────────────────────────────────────── */
  async function renderEpgGrid() {
    const gridWrap = rootEl?.querySelector("#lf-epg-grid");
    if (!gridWrap) return;
    const reqId = ++state.epgGridRequestId;

    const channels = filteredChannels().slice(0, 60);
    if (!channels.length) {
      gridWrap.innerHTML = `<div style="padding:24px;color:var(--lf-muted);">No channels match this filter.</div>`;
      return;
    }

    gridWrap.innerHTML = `<div style="padding:24px;color:var(--lf-muted);">Loading TV Guide for ${channels.length} channels…</div>`;

    const slotMinutes = 30;
    const slotWidthPx = 180;
    const totalHours = 6;
    const totalSlots = (totalHours * 60) / slotMinutes;
    const now = Date.now();
    const startMs = Math.floor(now / (slotMinutes * 60000)) * (slotMinutes * 60000);
    const endMs = startMs + totalHours * 3600000;
    const totalWidthPx = totalSlots * slotWidthPx;

    let programsByChannel = new Map();
    try {
      const api = getApi();
      const userId = api?.getCurrentUserId?.();
      const ids = channels.map((c) => c.Id).join(",");
      const data = await apiJson(
        `LiveTv/Programs?ChannelIds=${encodeURIComponent(ids)}&UserId=${encodeURIComponent(userId)}&MinEndDate=${encodeURIComponent(new Date(startMs).toISOString())}&MaxStartDate=${encodeURIComponent(new Date(endMs).toISOString())}&SortBy=StartDate`
      );
      if (reqId !== state.epgGridRequestId) return;
      for (const p of data?.Items || []) {
        const list = programsByChannel.get(p.ChannelId) || [];
        list.push(p);
        programsByChannel.set(p.ChannelId, list);
      }
      if (programsByChannel.size === 0 && state.hasFallbackEpg) {
        const namesParam = channels.map((c) => c.Name).filter(Boolean).join("|");
        const fb = await apiJson(`JellyLive/epg?names=${encodeURIComponent(namesParam)}`).catch(() => null);
        const byKey = fb?.programsByKey || {};
        for (const ch of channels) {
          const list = byKey[ch.Name];
          if (Array.isArray(list) && list.length) {
            programsByChannel.set(
              ch.Id,
              list.map((p) => ({
                ChannelId: ch.Id,
                Name: p.Title ?? p.title,
                Overview: p.Overview ?? p.overview,
                StartDate: p.StartDate ?? p.startDate,
                EndDate: p.EndDate ?? p.endDate,
              }))
            );
          }
        }
      }
    } catch {
      if (reqId !== state.epgGridRequestId) return;
    }

    gridWrap.replaceChildren();

    const header = document.createElement("div");
    header.className = "lf-epg-timeline-header";
    const corner = document.createElement("div");
    corner.className = "lf-epg-corner";
    corner.textContent = `Channels (${channels.length})`;
    header.append(corner);

    for (let i = 0; i < totalSlots; i++) {
      const slot = document.createElement("div");
      slot.className = "lf-epg-slot-head";
      slot.textContent = formatTime(new Date(startMs + i * slotMinutes * 60000).toISOString());
      header.append(slot);
    }
    gridWrap.append(header);

    const api = getApi();
    const frag = document.createDocumentFragment();
    for (const ch of channels) {
      const row = document.createElement("div");
      row.className = "lf-epg-ch-row";

      const chCell = document.createElement("div");
      chCell.className = "lf-epg-ch-cell";
      chCell.title = `Watch ${ch.Name}`;
      if (ch.ImageTags?.Primary && api) {
        const img = document.createElement("img");
        img.className = "lf-ch-logo";
        img.loading = "lazy";
        img.src = api.getUrl(`Items/${ch.Id}/Images/Primary`, { maxHeight: 48, tag: ch.ImageTags.Primary });
        chCell.append(img);
      }
      const chName = document.createElement("div");
      chName.className = "lf-ch-name";
      chName.textContent = `${ch.ChannelNumber || ch.Number ? `${ch.ChannelNumber || ch.Number} · ` : ""}${ch.Name}`;
      chCell.append(chName);
      chCell.addEventListener("click", () => {
        switchTab(TAB_LIVE);
        void playChannel(ch);
      });

      const track = document.createElement("div");
      track.className = "lf-epg-track";
      track.style.width = `${totalWidthPx}px`;

      const progs = programsByChannel.get(ch.Id) || (ch.CurrentProgram ? [ch.CurrentProgram] : []);
      if (!progs.length) {
        const block = document.createElement("div");
        block.className = "lf-epg-block";
        block.style.left = "4px";
        block.style.width = `${slotWidthPx * 2 - 8}px`;
        block.innerHTML = `<div class="lf-epg-block-title">Live Broadcast</div><div class="lf-epg-block-time">No EPG info</div>`;
        block.addEventListener("click", () => {
          switchTab(TAB_LIVE);
          void playChannel(ch);
        });
        track.append(block);
      } else {
        for (const p of progs) {
          const pStart = Math.max(startMs, Date.parse(p.StartDate || ""));
          const pEnd = Math.min(endMs, Date.parse(p.EndDate || ""));
          if (!Number.isFinite(pStart) || !Number.isFinite(pEnd) || pEnd <= pStart) continue;
          const leftPx = ((pStart - startMs) / (slotMinutes * 60000)) * slotWidthPx;
          const widthPx = Math.max(60, ((pEnd - pStart) / (slotMinutes * 60000)) * slotWidthPx - 4);
          const isNow = Date.parse(p.StartDate) <= now && Date.parse(p.EndDate) >= now;

          const block = document.createElement("div");
          block.className = `lf-epg-block${isNow ? " now" : ""}`;
          block.style.left = `${leftPx + 2}px`;
          block.style.width = `${widthPx}px`;
          block.title = `${p.Name || "Live"} (${formatTime(p.StartDate)} – ${formatTime(p.EndDate)})`;

          const t = document.createElement("div");
          t.className = "lf-epg-block-title";
          t.textContent = p.Name || "Live";
          const tm = document.createElement("div");
          tm.className = "lf-epg-block-time";
          tm.textContent = `${formatTime(p.StartDate)} – ${formatTime(p.EndDate)}`;
          block.append(t, tm);
          block.addEventListener("click", () => {
            switchTab(TAB_LIVE);
            void playChannel(ch);
          });
          track.append(block);
        }
      }

      row.append(chCell, track);
      frag.append(row);
    }
    gridWrap.append(frag);
  }

  /* ── VOD (IPTV Movies & Series from Jellyfin) ─────────────────────── */
  async function loadVodLibraries() {
    if (state.vodLibraries.length) return;
    const api = getApi();
    const userId = api?.getCurrentUserId?.();
    if (!api || !userId) return;

    const views = await apiJson(`Users/${encodeURIComponent(userId)}/Views`);
    let libs = (views?.Items || []).filter((v) =>
      ["movies", "tvshows"].includes((v.CollectionType || "").toLowerCase())
    );
    const mode = (state.vodLibraryMode || "iptv_only").toLowerCase();
    if (mode === "iptv_only") {
      libs = libs.filter((v) => /iptv|vod/i.test(v.Name || ""));
    } else if (mode === "custom") {
      const allowed = new Set(
        (state.customVodLibraries || "")
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
      );
      libs = allowed.size ? libs.filter((v) => allowed.has((v.Name || "").trim().toLowerCase())) : [];
    }
    // Prioritize IPTV / VOD libraries first
    libs.sort((a, b) => {
      const aIptv = /iptv|vod/i.test(a.Name || "") ? 0 : 1;
      const bIptv = /iptv|vod/i.test(b.Name || "") ? 0 : 1;
      return aIptv - bIptv || (a.Name || "").localeCompare(b.Name || "");
    });
    // Fetch live item count for each VOD library so every pill shows its count
    await Promise.all(
      libs.map(async (lib) => {
        try {
          const r = await apiJson(
            `Users/${encodeURIComponent(userId)}/Items?ParentId=${encodeURIComponent(lib.Id)}&Recursive=true&IncludeItemTypes=Movie,Series&Limit=0`
          );
          lib.__count = r?.TotalRecordCount ?? 0;
        } catch {
          lib.__count = null;
        }
      })
    );
    state.vodLibraries = libs;
    if (!libs.some((l) => l.Id === state.vodLibraryId)) {
      state.vodLibraryId = libs.length ? libs[0].Id : null;
    }
    renderVodToolbar();
    if (!libs.length) {
      const grid = rootEl?.querySelector("#lf-vod-grid");
      if (grid) {
        grid.innerHTML = `<div class="lf-empty">No matching VOD libraries found. Configure <strong>VOD Tab Libraries</strong> in Dashboard → Plugins → JellyLive (or include all Jellyfin libraries).</div>`;
      }
    }
  }

  function renderVodToolbar() {
    const bar = rootEl?.querySelector("#lf-vod-toolbar");
    if (!bar) return;
    bar.replaceChildren();
    for (const lib of state.vodLibraries) {
      const isActive = state.vodLibraryId === lib.Id;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `lf-pill${isActive ? " active" : ""}`;
      const isShows = (lib.CollectionType || "").toLowerCase() === "tvshows";
      btn.insertAdjacentHTML("beforeend", isShows ? ICONS.series : ICONS.film);
      const nameSpan = document.createElement("span");
      nameSpan.textContent = lib.Name;
      btn.append(nameSpan);
      const countVal = isActive ? state.vodTotal : lib.__count;
      if (typeof countVal === "number") {
        const cnt = document.createElement("span");
        cnt.className = "lf-pill-count";
        cnt.textContent = String(countVal);
        btn.append(cnt);
      }
      btn.addEventListener("click", () => {
        state.vodLibraryId = lib.Id;
        state.selectedVodId = null;
        const scroller = rootEl?.querySelector("#lf-view-vod .lf-scroll");
        if (scroller) scroller.scrollTop = 0;
        renderVodToolbar();
        void loadVodItems(true);
      });
      bar.append(btn);
    }
  }

  function updateTopResultCount() {
    const el = rootEl?.querySelector("#lf-result-count");
    if (!el) return;
    if (state.activeTab === TAB_VOD) {
      el.textContent = state.vodLoading
        ? "Loading…"
        : `${state.vodTotal.toLocaleString()} title${state.vodTotal === 1 ? "" : "s"}`;
    } else {
      const n = filteredChannels().length;
      el.textContent = `${n.toLocaleString()} ch`;
    }
  }

  async function loadVodItems(reset = false) {
    if (state.vodLoading) return;
    await loadVodLibraries();
    if (!state.vodLibraryId) {
      const grid = rootEl?.querySelector("#lf-vod-grid");
      if (grid) grid.innerHTML = `<div style="color:var(--lf-muted);">No Movie or Series libraries found in Jellyfin.</div>`;
      return;
    }

    if (reset) {
      state.vodStartIndex = 0;
      state.vodItems = [];
    }

    state.vodLoading = true;
    try {
      const api = getApi();
      const userId = api?.getCurrentUserId?.();
      const q = state.search.trim();
      const params = new URLSearchParams({
        ParentId: state.vodLibraryId,
        Recursive: "true",
        IncludeItemTypes: "Movie,Series",
        SortBy: q ? "SortName" : "DateCreated,SortName",
        SortOrder: q ? "Ascending" : "Descending",
        StartIndex: String(state.vodStartIndex),
        Limit: "60",
        Fields: "Overview,ProductionYear,CommunityRating",
      });
      if (q) params.set("SearchTerm", q);

      const res = await apiJson(`Users/${encodeURIComponent(userId)}/Items?${params.toString()}`);
      const items = res?.Items || [];
      state.vodTotal = res?.TotalRecordCount ?? items.length;
      state.vodItems = reset ? items : [...state.vodItems, ...items];
      state.vodStartIndex = state.vodItems.length;
      renderVodToolbar();
      renderVodList();
    } finally {
      state.vodLoading = false;
      updateTopResultCount();
    }
  }

  function setVodStatus(text) {
    const el = rootEl?.querySelector("#lf-vod-status");
    if (!el) return;
    if (!text) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.textContent = text;
  }

  function renderVodList() {
    const listEl = rootEl?.querySelector("#lf-vod-list");
    const countEl = rootEl?.querySelector("#lf-vod-count");
    const moreBtn = rootEl?.querySelector("#lf-vod-more");
    if (!listEl) return;
    if (countEl) countEl.textContent = String(state.vodTotal);
    listEl.replaceChildren();

    if (!state.vodItems.length) {
      listEl.innerHTML = `<div style="padding:20px 10px;color:var(--lf-muted);font-size:0.84rem;">No VOD titles found.</div>`;
      if (moreBtn) moreBtn.hidden = true;
      return;
    }

    const api = getApi();
    const frag = document.createDocumentFragment();
    for (const item of state.vodItems) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = `lf-vod-card${state.selectedVodId === item.Id ? " active" : ""}`;

      if (item.ImageTags?.Primary && api) {
        const img = document.createElement("img");
        img.className = "lf-vod-poster";
        img.loading = "lazy";
        img.alt = "";
        img.src = api.getUrl(`Items/${item.Id}/Images/Primary`, { maxWidth: 260, tag: item.ImageTags.Primary });
        card.append(img);
      } else {
        const empty = document.createElement("span");
        empty.className = "lf-vod-poster-empty";
        empty.textContent = item.Name || (item.Type === "Series" ? "Series" : "VOD");
        card.append(empty);
      }

      const meta = document.createElement("div");
      meta.className = "lf-vod-meta";
      const title = document.createElement("div");
      title.className = "lf-vod-title";
      title.textContent = item.Name || "Untitled";
      const sub = document.createElement("div");
      sub.className = "lf-vod-sub";
      const bits = [];
      if (item.ProductionYear) bits.push(String(item.ProductionYear));
      if (item.CommunityRating) bits.push(`★ ${Number(item.CommunityRating).toFixed(1)}`);
      bits.push(item.Type === "Series" ? "Series" : "Movie");
      sub.textContent = bits.join(" · ");
      meta.append(title, sub);
      card.append(meta);
      card.addEventListener("click", () => void selectVodItem(item));
      frag.append(card);
    }
    listEl.append(frag);

    if (moreBtn) {
      moreBtn.hidden = state.vodItems.length >= state.vodTotal;
      moreBtn.textContent = `Load more (${state.vodItems.length} / ${state.vodTotal})`;
    }
  }

  function closeDetailsModal() {
    if (detailsModalEl) detailsModalEl.hidden = true;
  }

  async function openDetailsModal(item) {
    if (!detailsModalEl || !item) return;
    detailsModalEl.hidden = false;
    const heroEl = detailsModalEl.querySelector("#lf-dm-hero");
    const bodyEl = detailsModalEl.querySelector("#lf-dm-body");
    heroEl.style.backgroundImage = "";
    bodyEl.innerHTML = `<div style="color:var(--lf-muted);">Loading details…</div>`;

    try {
      const api = getApi();
      const userId = api?.getCurrentUserId?.();
      const full = await apiJson(`Users/${encodeURIComponent(userId)}/Items/${encodeURIComponent(item.Id)}`);
      const posterUrl = full.ImageTags?.Primary
        ? api.getUrl(`Items/${full.Id}/Images/Primary`, { maxWidth: 300, tag: full.ImageTags.Primary })
        : "";
      const backdropTag = full.BackdropImageTags?.[0];
      if (backdropTag) {
        const bgUrl = api.getUrl(`Items/${full.Id}/Images/Backdrop/0`, { maxWidth: 1000, tag: backdropTag });
        heroEl.style.backgroundImage = `url("${bgUrl}")`;
      }

      const runtimeMin = full.RunTimeTicks ? Math.round(full.RunTimeTicks / 600000000) : 0;
      const chips = [];
      if (full.ProductionYear) chips.push(String(full.ProductionYear));
      if (full.OfficialRating) chips.push(full.OfficialRating);
      if (runtimeMin > 0) chips.push(`${runtimeMin} min`);
      if (full.CommunityRating) chips.push(`★ ${Number(full.CommunityRating).toFixed(1)}`);
      if (full.CriticRating) chips.push(`🍅 ${full.CriticRating}%`);
      for (const g of (full.Genres || []).slice(0, 5)) chips.push(g);

      heroEl.querySelector("#lf-dm-poster").src = posterUrl;
      heroEl.querySelector("#lf-dm-poster").hidden = !posterUrl;
      heroEl.querySelector("#lf-dm-title").textContent = full.Name || item.Name || "Details";
      const chipWrap = heroEl.querySelector("#lf-dm-chips");
      chipWrap.replaceChildren();
      for (const c of chips) {
        const sp = document.createElement("span");
        sp.className = "lf-detail-chip";
        sp.textContent = c;
        chipWrap.append(sp);
      }

      bodyEl.replaceChildren();
      if (full.Taglines?.[0]) {
        const tl = document.createElement("div");
        tl.style.fontStyle = "italic";
        tl.style.color = "var(--lf-accent)";
        tl.textContent = full.Taglines[0];
        bodyEl.append(tl);
      }

      const ov = document.createElement("div");
      ov.textContent = full.Overview || "No synopsis available.";
      bodyEl.append(ov);

      const people = (full.People || []).filter((p) => p.Name).slice(0, 14);
      if (people.length) {
        const castLabel = document.createElement("div");
        castLabel.className = "lf-epg-title";
        castLabel.textContent = "Cast & Crew";
        const castGrid = document.createElement("div");
        castGrid.className = "lf-cast-grid";
        for (const p of people) {
          const chip = document.createElement("span");
          chip.className = "lf-cast-chip";
          chip.textContent = p.Role ? `${p.Name} (${p.Role})` : `${p.Name}${p.Type === "Director" ? " · Director" : ""}`;
          castGrid.append(chip);
        }
        bodyEl.append(castLabel, castGrid);
      }

      const studios = (full.Studios || []).map((s) => s.Name).filter(Boolean);
      if (studios.length) {
        const stEl = document.createElement("div");
        stEl.style.color = "var(--lf-muted)";
        stEl.style.fontSize = "0.78rem";
        stEl.textContent = `Studio: ${studios.join(", ")}`;
        bodyEl.append(stEl);
      }
    } catch (err) {
      bodyEl.textContent = `Could not load details: ${err?.message || "error"}`;
    }
  }

  async function selectVodItem(item) {
    if (!item) return;
    state.selectedVodId = item.Id;
    renderVodList();
    await stopActiveStream();
    await stopVodStream();

    const titleEl = rootEl.querySelector("#lf-vod-now-title");
    const subEl = rootEl.querySelector("#lf-vod-now-sub");
    const detailsCard = rootEl.querySelector("#lf-vod-details-card");
    const detailsTitle = rootEl.querySelector("#lf-vod-details-title");
    const detailsBody = rootEl.querySelector("#lf-vod-details-body");
    const openJfBtn = rootEl.querySelector("#lf-vod-btn-jf");

    titleEl.textContent = `${item.Name}${item.ProductionYear ? ` (${item.ProductionYear})` : ""}`;
    subEl.textContent = [
      item.Type === "Series" ? "Series" : "Movie",
      item.CommunityRating ? `★ ${Number(item.CommunityRating).toFixed(1)}` : "",
    ].filter(Boolean).join(" · ");

    openJfBtn.onclick = () => void openDetailsModal(item);
    openJfBtn.hidden = false;

    detailsBody.replaceChildren();
    if (item.Overview) {
      const ov = document.createElement("div");
      ov.style.color = "var(--lf-muted)";
      ov.style.fontSize = "0.82rem";
      ov.style.lineHeight = "1.45";
      ov.textContent = item.Overview;
      detailsBody.append(ov);
    }

    const videoEl = rootEl.querySelector("#lf-vod-video");
    if (item.Type === "Movie") {
      detailsTitle.textContent = "Overview";
      detailsCard.hidden = !item.Overview;
      setVodStatus(`Loading ${item.Name}…`);
      try {
        await startJellyfinHls({
          itemId: item.Id,
          videoEl,
          hlsKey: "vodHls",
          sessionKey: "vodSession",
          onStatus: setVodStatus,
          autoOpenLive: false,
        });
      } catch (err) {
        setVodStatus(`Playback error: ${err?.message || "failed"}`);
      }
      return;
    }

    // Series: load episodes, group by season, and auto-play first/next episode just like Movies
    detailsTitle.textContent = "Episodes";
    detailsCard.hidden = false;
    setVodStatus(`Loading ${item.Name} episodes…`);
    const seasonBar = document.createElement("div");
    seasonBar.style.display = "flex";
    seasonBar.style.flexWrap = "wrap";
    seasonBar.style.gap = "5px";
    seasonBar.style.marginBottom = "6px";
    const epWrap = document.createElement("div");
    epWrap.className = "lf-ep-list";
    epWrap.innerHTML = `<div style="color:var(--lf-muted);font-size:0.82rem;">Loading episodes…</div>`;
    detailsBody.append(seasonBar, epWrap);

    try {
      const api = getApi();
      const userId = api?.getCurrentUserId?.();
      const res = await apiJson(`Shows/${encodeURIComponent(item.Id)}/Episodes?UserId=${encodeURIComponent(userId)}&Limit=200`);
      const eps = res?.Items || [];
      epWrap.replaceChildren();
      if (!eps.length) {
        setVodStatus("No episodes available for this series yet.");
        epWrap.innerHTML = `<div style="color:var(--lf-muted);font-size:0.82rem;">No episodes available yet.</div>`;
        return;
      }

      const playEpisode = async (ep, btnEl) => {
        for (const b of epWrap.querySelectorAll(".lf-ep-item")) b.classList.remove("active");
        if (btnEl) btnEl.classList.add("active");
        const code = `S${String(ep.ParentIndexNumber ?? 1).padStart(2, "0")}E${String(ep.IndexNumber ?? 0).padStart(2, "0")}`;
        subEl.textContent = `${code} · ${ep.Name || "Episode"}`;
        await stopVodStream();
        setVodStatus(`Loading ${item.Name} ${code}…`);
        try {
          await startJellyfinHls({
            itemId: ep.Id,
            videoEl,
            hlsKey: "vodHls",
            sessionKey: "vodSession",
            onStatus: setVodStatus,
            autoOpenLive: false,
          });
        } catch (err) {
          setVodStatus(`Playback error: ${err?.message || "failed"}`);
        }
      };

      const seasons = [...new Set(eps.map((e) => e.ParentIndexNumber ?? 1))].sort((a, b) => a - b);
      let activeSeason = seasons[0];

      const renderSeasonEpisodes = (seasonNum) => {
        activeSeason = seasonNum;
        for (const sb of seasonBar.querySelectorAll(".lf-pill")) {
          sb.classList.toggle("active", Number(sb.dataset.season) === seasonNum);
        }
        epWrap.replaceChildren();
        const seasonEps = eps.filter((e) => (e.ParentIndexNumber ?? 1) === seasonNum);
        const buttons = [];
        for (const ep of seasonEps) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "lf-ep-item";
          const code = `S${String(ep.ParentIndexNumber ?? 1).padStart(2, "0")}E${String(ep.IndexNumber ?? 0).padStart(2, "0")}`;
          btn.innerHTML = `<span><strong>${code}</strong> · ${ep.Name || "Episode"}</span><span style="color:var(--lf-accent);font-size:0.78rem;">▶ Play</span>`;
          btn.addEventListener("click", () => void playEpisode(ep, btn));
          epWrap.append(btn);
          buttons.push({ ep, btn });
        }
        return buttons;
      };

      if (seasons.length > 1) {
        for (const sNum of seasons) {
          const sb = document.createElement("button");
          sb.type = "button";
          sb.className = "lf-pill";
          sb.dataset.season = String(sNum);
          sb.textContent = `Season ${sNum}`;
          sb.addEventListener("click", () => renderSeasonEpisodes(sNum));
          seasonBar.append(sb);
        }
      }

      const initialButtons = renderSeasonEpisodes(activeSeason);
      if (initialButtons.length > 0) {
        // Auto-start first unwatched episode (or S01E01) immediately
        const firstUnwatched = initialButtons.find((x) => !x.ep.UserData?.Played) || initialButtons[0];
        void playEpisode(firstUnwatched.ep, firstUnwatched.btn);
      }
    } catch {
      setVodStatus("Failed to load episodes.");
      epWrap.innerHTML = `<div style="color:var(--lf-muted);font-size:0.82rem;">Failed to load episodes.</div>`;
    }
  }

  function switchTab(tab) {
    state.activeTab = tab;
    for (const btn of rootEl.querySelectorAll(".lf-tab")) {
      btn.classList.toggle("active", btn.dataset.tab === tab);
    }
    rootEl.querySelector("#lf-view-live").hidden = tab !== TAB_LIVE;
    rootEl.querySelector("#lf-view-epg").hidden = tab !== TAB_EPG;
    rootEl.querySelector("#lf-view-vod").hidden = tab !== TAB_VOD;
    rootEl.querySelector("#lf-vod-toolbar").hidden = tab !== TAB_VOD;

    const searchInput = rootEl.querySelector("#lf-search");
    if (searchInput) {
      searchInput.placeholder =
        tab === TAB_VOD ? "Search VOD movies & series… (/)" : "Search channels, numbers, or shows… (/)";
    }

    if (tab !== TAB_LIVE) {
      void stopActiveStream();
    }
    if (tab !== TAB_VOD) {
      void stopVodStream();
    }
    if (tab === TAB_EPG) {
      void renderEpgGrid();
    } else if (tab === TAB_VOD) {
      void loadVodItems(state.vodItems.length === 0);
    }
    updateTopResultCount();
  }

  function zap(delta) {
    const list = filteredChannels();
    if (!list.length) return;
    const idx = list.findIndex((c) => c.Id === state.selectedChannelId);
    const nextIdx = idx < 0 ? 0 : (idx + delta + list.length) % list.length;
    void playChannel(list[nextIdx]);
  }

  function buildUi() {
    if (rootEl) return;
    rootEl = document.createElement("div");
    rootEl.id = "jellylive-root";
    rootEl.hidden = true;
    rootEl.innerHTML = `
      <header class="lf-topbar">
        <button type="button" id="lf-btn-home" class="lf-btn">${ICONS.home}<span>Home</span></button>
        <div class="lf-brand">
          <img class="lf-brand-logo" src="/JellyLive/logo.png" alt="" />
          <span>JellyLive</span>
          <span class="lf-live-dot" title="Idle"></span>
        </div>
        <nav class="lf-tabs" aria-label="JellyLive sections">
          <button type="button" class="lf-tab active" data-tab="live">${ICONS.tv}<span>Live TV</span></button>
          <button type="button" class="lf-tab" data-tab="vod">${ICONS.film}<span>VOD</span></button>
          <button type="button" class="lf-tab" data-tab="epg">${ICONS.calendar}<span>EPG Guide</span></button>
        </nav>
        <div class="lf-search-wrap">
          <button type="button" id="lf-search-btn" class="lf-search-icon" title="Search" aria-label="Search">${ICONS.search}</button>
          <input id="lf-search" class="lf-search" type="text" inputmode="search" enterkeyhint="search" tabindex="0" placeholder="Search channels, numbers, or shows… (/)" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" />
          <button type="button" id="lf-search-clear" class="lf-search-clear" title="Clear search" aria-label="Clear search" hidden>×</button>
        </div>
        <div id="lf-vod-toolbar" class="lf-vod-inline-bar" hidden></div>
        <span id="lf-result-count" class="lf-result-count"></span>
        <div class="lf-topbar-actions">
          <button type="button" id="lf-btn-classic" class="lf-btn">${ICONS.layout}<span>Classic View</span></button>
        </div>
      </header>

      <div id="lf-global-loader" class="lf-global-loader" hidden>
        <div class="lf-loader-ring"></div>
        <div id="lf-loader-text" class="lf-loader-text">Loading JellyLive…</div>
      </div>

      <div id="lf-view-live" class="lf-view">
        <div id="lf-live-main" class="lf-main">
          <aside id="lf-live-cat-pane" class="lf-pane lf-cats-pane" style="border-right:0;">
            <div class="lf-pane-header"><span class="lf-pane-title">${ICONS.list}<span>Categories</span></span><span id="lf-cat-count">0</span></div>
            <div id="lf-categories" class="lf-scroll"></div>
          </aside>
          <div id="lf-live-split-1" class="lf-splitter" role="separator" aria-orientation="vertical" title="Drag to resize (double-click to reset)">
            <div class="lf-split-controls">
              <button type="button" class="lf-split-toggle" data-side="left" title="Collapse / expand Categories">‹</button>
              <button type="button" class="lf-split-toggle" data-side="right" title="Collapse / expand Channels">›</button>
            </div>
          </div>
          <section id="lf-live-ch-pane" class="lf-pane" style="border-right:0;">
            <div class="lf-pane-header">
              <span class="lf-pane-title">${ICONS.tv}<span>Channels</span></span>
              <span id="lf-ch-count">0</span>
            </div>
            <div id="lf-channels" class="lf-scroll"></div>
          </section>
          <div id="lf-live-split-2" class="lf-splitter" role="separator" aria-orientation="vertical" title="Drag to resize (double-click to reset)">
            <div class="lf-split-controls">
              <button type="button" class="lf-split-toggle" data-side="left" title="Collapse / expand Channels">‹</button>
              <button type="button" class="lf-split-toggle" data-side="right" title="Collapse / expand Player">›</button>
            </div>
          </div>
          <main id="lf-live-stage" class="lf-stage">
            <div class="lf-stage-top">
              <div class="lf-player-box">
                <video id="lf-video" class="lf-video" controls playsinline></video>
                <div id="lf-player-status" class="lf-player-status">Pick a channel from the list to start watching live.</div>
              </div>
            </div>
            <div id="lf-live-hsplit" class="lf-hsplitter" role="separator" aria-orientation="horizontal" title="Drag to resize Player / Guide (double-click to reset)">
              <div class="lf-hsplit-controls">
                <button type="button" class="lf-hsplit-toggle" data-side="top" title="Collapse / expand Player">▲</button>
                <button type="button" class="lf-hsplit-toggle" data-side="bottom" title="Collapse / expand Guide">▼</button>
              </div>
            </div>
            <div class="lf-stage-bottom">
              <div class="lf-controls-bar">
                <div class="lf-now-info">
                  <div id="lf-now-channel" class="lf-now-channel">Select a channel</div>
                  <div id="lf-now-sub" class="lf-now-sub">Live TV powered by Jellyfin</div>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <button type="button" id="lf-btn-stop" class="lf-btn" hidden>${ICONS.stop}<span>Stop</span></button>
                  <button type="button" id="lf-btn-prev" class="lf-btn">${ICONS.chevUp}<span>Prev</span></button>
                  <button type="button" id="lf-btn-next" class="lf-btn">${ICONS.chevDown}<span>Next</span></button>
                  <button type="button" id="lf-btn-fs" class="lf-btn lf-btn-primary">${ICONS.maximize}<span>Fullscreen</span></button>
                </div>
              </div>
              <div class="lf-epg-card">
                <div class="lf-epg-title">${ICONS.calendar}<span>Program Guide (Now & Next)</span></div>
                <div id="lf-epg-list"></div>
              </div>
            </div>
          </main>
        </div>
      </div>

      <div id="lf-view-epg" class="lf-view" hidden>
        <div class="lf-epg-grid-shell">
          <aside class="lf-pane lf-cats-pane">
            <div class="lf-pane-header"><span class="lf-pane-title">${ICONS.list}<span>Categories</span></span><span id="lf-epg-cat-count">0</span></div>
            <div id="lf-epg-categories" class="lf-scroll"></div>
          </aside>
          <div id="lf-epg-grid" class="lf-epg-grid-wrap"></div>
        </div>
      </div>

      <div id="lf-view-vod" class="lf-view" hidden>
        <div id="lf-vod-main" class="lf-vod-main">
          <section id="lf-vod-pane" class="lf-pane" style="border-right:0;">
            <div class="lf-pane-header">
              <span class="lf-pane-title">${ICONS.film}<span>VOD Titles</span></span>
              <span id="lf-vod-count">0</span>
            </div>
            <div class="lf-scroll">
              <div id="lf-vod-list" class="lf-vod-grid"></div>
              <div style="display:flex;justify-content:center;padding:12px 0;">
                <button type="button" id="lf-vod-more" class="lf-btn lf-btn-primary" hidden>${ICONS.plus}<span>Load more</span></button>
              </div>
            </div>
          </section>
          <div id="lf-vod-splitter" class="lf-splitter" role="separator" aria-orientation="vertical" title="Drag to resize (double-click to reset 50/50)">
            <div class="lf-split-controls">
              <button type="button" class="lf-split-toggle" data-side="left" title="Collapse / expand VOD list">‹</button>
              <button type="button" class="lf-split-toggle" data-side="right" title="Collapse / expand Player">›</button>
            </div>
          </div>
          <main id="lf-vod-stage" class="lf-stage">
            <div class="lf-stage-top">
              <div class="lf-player-box">
                <video id="lf-vod-video" class="lf-video" controls playsinline></video>
                <div id="lf-vod-status" class="lf-player-status">Pick a movie or series from the list to start watching.</div>
              </div>
            </div>
            <div id="lf-vod-hsplit" class="lf-hsplitter" role="separator" aria-orientation="horizontal" title="Drag to resize Player / Description (double-click to reset)">
              <div class="lf-hsplit-controls">
                <button type="button" class="lf-hsplit-toggle" data-side="top" title="Collapse / expand Player">▲</button>
                <button type="button" class="lf-hsplit-toggle" data-side="bottom" title="Collapse / expand Description & Episodes">▼</button>
              </div>
            </div>
            <div class="lf-stage-bottom">
              <div class="lf-controls-bar">
                <div class="lf-now-info">
                  <div id="lf-vod-now-title" class="lf-now-channel">Select a title</div>
                  <div id="lf-vod-now-sub" class="lf-now-sub">VOD powered by Jellyfin</div>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <button type="button" id="lf-vod-btn-stop" class="lf-btn" hidden>${ICONS.stop}<span>Stop</span></button>
                  <button type="button" id="lf-vod-btn-jf" class="lf-btn" hidden>${ICONS.info}<span>Details</span></button>
                  <button type="button" id="lf-vod-btn-fs" class="lf-btn lf-btn-primary">${ICONS.maximize}<span>Fullscreen</span></button>
                </div>
              </div>
              <div id="lf-vod-details-card" class="lf-epg-card" hidden>
                <div id="lf-vod-details-title" class="lf-epg-title">Overview</div>
                <div id="lf-vod-details-body"></div>
              </div>
            </div>
          </main>
        </div>
      </div>
    `;
    document.body.appendChild(rootEl);

    detailsModalEl = document.createElement("div");
    detailsModalEl.className = "lf-modal-backdrop";
    detailsModalEl.hidden = true;
    detailsModalEl.innerHTML = `
      <div class="lf-modal" role="dialog" aria-modal="true">
        <div id="lf-dm-hero" class="lf-modal-hero">
          <button type="button" id="lf-dm-close" class="lf-btn lf-modal-close">✕ Close</button>
          <img id="lf-dm-poster" class="lf-modal-poster" alt="" />
          <div>
            <h2 id="lf-dm-title" style="margin:0;font-size:1.25rem;line-height:1.2;"></h2>
            <div id="lf-dm-chips" class="lf-detail-chips"></div>
          </div>
        </div>
        <div id="lf-dm-body" class="lf-modal-body"></div>
      </div>
    `;
    detailsModalEl.addEventListener("click", (ev) => {
      if (ev.target === detailsModalEl) closeDetailsModal();
    });
    detailsModalEl.querySelector("#lf-dm-close").addEventListener("click", closeDetailsModal);
    document.body.appendChild(detailsModalEl);

    searchDialogEl = document.createElement("dialog");
    searchDialogEl.id = "lf-search-dialog";
    searchDialogEl.innerHTML = `
      <form method="dialog" class="lf-sd-row">
        <input id="lf-sd-input" class="lf-sd-input" type="text" inputmode="search" enterkeyhint="search" placeholder="Search channels, numbers, or shows…" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" />
        <button type="button" id="lf-sd-clear" class="lf-btn">Clear</button>
        <button type="submit" class="lf-btn lf-btn-primary">Done</button>
      </form>
    `;
    document.body.appendChild(searchDialogEl);

    reopenPill = document.createElement("button");
    reopenPill.id = "jellylive-reopen-pill";
    reopenPill.type = "button";
    reopenPill.hidden = true;
    reopenPill.textContent = "● Open JellyLive TV";
    reopenPill.addEventListener("click", () => {
      state.classicOverride = false;
      syncVisibility();
    });
    document.body.appendChild(reopenPill);

    for (const vid of [rootEl.querySelector("#lf-video"), rootEl.querySelector("#lf-vod-video")]) {
      if (!vid) continue;
      for (const evt of ["playing", "pause", "ended", "emptied"]) {
        vid.addEventListener(evt, updateLiveDot);
      }
    }

    for (const btn of rootEl.querySelectorAll(".lf-tab")) {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    }

    const searchEl = rootEl.querySelector("#lf-search");
    const searchBtn = rootEl.querySelector("#lf-search-btn");
    const searchClear = rootEl.querySelector("#lf-search-clear");
    let liveSearchTimer = null;

    const triggerSearchUpdate = () => {
      state.search = searchEl.value || "";
      if (searchClear) searchClear.hidden = !state.search;
      if (state.activeTab === TAB_LIVE) {
        window.clearTimeout(liveSearchTimer);
        liveSearchTimer = window.setTimeout(() => {
          renderCategories();
          renderChannels();
          updateTopResultCount();
        }, 120);
      } else if (state.activeTab === TAB_EPG) {
        window.clearTimeout(liveSearchTimer);
        liveSearchTimer = window.setTimeout(() => {
          renderCategories();
          void renderEpgGrid();
          updateTopResultCount();
        }, 150);
      } else if (state.activeTab === TAB_VOD) {
        window.clearTimeout(state.vodSearchTimer);
        state.vodSearchTimer = window.setTimeout(() => void loadVodItems(true), 250);
      }
    };

    const sdInput = searchDialogEl.querySelector("#lf-sd-input");
    const sdClear = searchDialogEl.querySelector("#lf-sd-clear");

    const openMobileSearchDialog = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (!searchDialogEl || typeof searchDialogEl.showModal !== "function") {
        searchEl.focus();
        return;
      }
      if (!searchDialogEl.open) {
        sdInput.value = searchEl.value || "";
        sdInput.placeholder = searchEl.placeholder;
        searchDialogEl.showModal();
      }
      sdInput.focus();
      try {
        const len = sdInput.value.length;
        sdInput.setSelectionRange(len, len);
      } catch { /* noop */ }
    };

    sdInput.addEventListener("input", () => {
      searchEl.value = sdInput.value;
      triggerSearchUpdate();
    });
    sdClear.addEventListener("click", () => {
      sdInput.value = "";
      searchEl.value = "";
      triggerSearchUpdate();
      sdInput.focus();
    });
    searchDialogEl.addEventListener("click", (ev) => {
      if (ev.target === searchDialogEl) searchDialogEl.close();
    });

    const isMobileViewport = () => window.matchMedia("(max-width: 860px)").matches;

    const forceSearchFocus = (ev) => {
      if (isMobileViewport()) {
        openMobileSearchDialog(ev);
        return;
      }
      ev.stopPropagation();
      searchEl.readOnly = false;
      searchEl.disabled = false;
      searchEl.focus();
      try {
        const len = searchEl.value.length;
        searchEl.setSelectionRange(len, len);
      } catch { /* noop */ }
    };

    searchBtn?.addEventListener("click", forceSearchFocus);
    searchEl.addEventListener("click", forceSearchFocus);
    searchEl.addEventListener("input", triggerSearchUpdate);
    searchEl.addEventListener("search", triggerSearchUpdate);
    searchEl.addEventListener("change", triggerSearchUpdate);
    searchClear?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      searchEl.value = "";
      triggerSearchUpdate();
      searchEl.focus();
    });

    // Dual-button collapsible + draggable splitters for Live TV panes
    const liveMain = rootEl.querySelector("#lf-live-main");
    const liveCatPane = rootEl.querySelector("#lf-live-cat-pane");
    const liveChPane = rootEl.querySelector("#lf-live-ch-pane");
    const liveStage = rootEl.querySelector("#lf-live-stage");
    const liveSplit1 = rootEl.querySelector("#lf-live-split-1");
    const liveSplit2 = rootEl.querySelector("#lf-live-split-2");

    const liveLayout = {
      catW: Math.max(140, Math.min(380, parseFloat(localStorage.getItem("jellylive:liveCatW") || "230") || 230)),
      chW: Math.max(220, Math.min(620, parseFloat(localStorage.getItem("jellylive:liveChW") || "340") || 340)),
      catCollapsed: false,
      chCollapsed: false,
      stageCollapsed: false,
    };

    const applyLiveLayout = () => {
      liveMain.style.setProperty("--lf-live-cat-w", liveLayout.catCollapsed ? "0px" : `${liveLayout.catW}px`);
      liveMain.style.setProperty(
        "--lf-live-ch-w",
        liveLayout.chCollapsed ? "0px" : liveLayout.stageCollapsed ? "minmax(0, 1fr)" : `${liveLayout.chW}px`
      );
      liveMain.style.setProperty("--lf-live-stage-w", liveLayout.stageCollapsed ? "0px" : "minmax(0, 1fr)");

      liveCatPane.classList.toggle("lf-pane-collapsed", liveLayout.catCollapsed);
      liveChPane.classList.toggle("lf-pane-collapsed", liveLayout.chCollapsed);
      liveStage.classList.toggle("lf-pane-collapsed", liveLayout.stageCollapsed);

      const s1L = liveSplit1.querySelector('[data-side="left"]');
      const s1R = liveSplit1.querySelector('[data-side="right"]');
      const s2L = liveSplit2.querySelector('[data-side="left"]');
      const s2R = liveSplit2.querySelector('[data-side="right"]');

      s1L.textContent = liveLayout.catCollapsed ? "›" : "‹";
      s1L.classList.toggle("active", liveLayout.catCollapsed);
      s1R.textContent = liveLayout.chCollapsed ? "‹" : "›";
      s1R.classList.toggle("active", liveLayout.chCollapsed);
      s2L.textContent = liveLayout.chCollapsed ? "›" : "‹";
      s2L.classList.toggle("active", liveLayout.chCollapsed);
      s2R.textContent = liveLayout.stageCollapsed ? "‹" : "›";
      s2R.classList.toggle("active", liveLayout.stageCollapsed);
    };
    applyLiveLayout();

    const wireSplitBtn = (btn, handler) => {
      btn.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        handler();
        applyLiveLayout();
      });
    };

    wireSplitBtn(liveSplit1.querySelector('[data-side="left"]'), () => {
      liveLayout.catCollapsed = !liveLayout.catCollapsed;
    });
    wireSplitBtn(liveSplit1.querySelector('[data-side="right"]'), () => {
      liveLayout.chCollapsed = !liveLayout.chCollapsed;
      if (liveLayout.chCollapsed) liveLayout.stageCollapsed = false;
    });
    wireSplitBtn(liveSplit2.querySelector('[data-side="left"]'), () => {
      liveLayout.chCollapsed = !liveLayout.chCollapsed;
      if (liveLayout.chCollapsed) liveLayout.stageCollapsed = false;
    });
    wireSplitBtn(liveSplit2.querySelector('[data-side="right"]'), () => {
      liveLayout.stageCollapsed = !liveLayout.stageCollapsed;
      if (liveLayout.stageCollapsed) liveLayout.chCollapsed = false;
    });

    const wireLiveDrag = (handleEl, onDrag, onReset) => {
      handleEl.addEventListener("dblclick", () => {
        onReset();
        applyLiveLayout();
      });
      handleEl.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        handleEl.classList.add("dragging");
        handleEl.setPointerCapture(ev.pointerId);
        const onMove = (moveEv) => {
          onDrag(moveEv);
          applyLiveLayout();
        };
        const onUp = () => {
          handleEl.classList.remove("dragging");
          handleEl.removeEventListener("pointermove", onMove);
          handleEl.removeEventListener("pointerup", onUp);
          handleEl.removeEventListener("pointercancel", onUp);
        };
        handleEl.addEventListener("pointermove", onMove);
        handleEl.addEventListener("pointerup", onUp);
        handleEl.addEventListener("pointercancel", onUp);
      });
    };

    wireLiveDrag(
      liveSplit1,
      (ev) => {
        liveLayout.catCollapsed = false;
        liveLayout.catW = Math.max(140, Math.min(380, Math.round(ev.clientX - liveMain.getBoundingClientRect().left)));
        try { localStorage.setItem("jellylive:liveCatW", String(liveLayout.catW)); } catch { /* noop */ }
      },
      () => {
        liveLayout.catCollapsed = false;
        liveLayout.catW = 230;
        try { localStorage.setItem("jellylive:liveCatW", "230"); } catch { /* noop */ }
      }
    );

    wireLiveDrag(
      liveSplit2,
      (ev) => {
        liveLayout.chCollapsed = false;
        liveLayout.stageCollapsed = false;
        const catRight = liveCatPane.getBoundingClientRect().right + 6;
        liveLayout.chW = Math.max(220, Math.min(620, Math.round(ev.clientX - catRight)));
        try { localStorage.setItem("jellylive:liveChW", String(liveLayout.chW)); } catch { /* noop */ }
      },
      () => {
        liveLayout.chCollapsed = false;
        liveLayout.stageCollapsed = false;
        liveLayout.chW = 340;
        try { localStorage.setItem("jellylive:liveChW", "340"); } catch { /* noop */ }
      }
    );

    // Dual-button collapsible + draggable 50/50 VOD splitter (persisted in localStorage)
    const vodMain = rootEl.querySelector("#lf-vod-main");
    const vodPane = rootEl.querySelector("#lf-vod-pane");
    const vodStage = rootEl.querySelector("#lf-vod-stage");
    const splitter = rootEl.querySelector("#lf-vod-splitter");
    const vodLeftBtn = splitter.querySelector('[data-side="left"]');
    const vodRightBtn = splitter.querySelector('[data-side="right"]');
    let vodLastSplit = 50;
    let vodCollapsedSide = null; // null | "left" | "right"

    const savedSplit = parseFloat(localStorage.getItem("jellylive:vodSplit") || "50");
    if (Number.isFinite(savedSplit) && savedSplit >= 22 && savedSplit <= 78) {
      vodLastSplit = savedSplit;
    }

    const applyVodSplit = (collapsedSide, pct = vodLastSplit) => {
      vodCollapsedSide = collapsedSide;
      if (collapsedSide === null) vodLastSplit = pct;

      if (collapsedSide === "left") {
        vodMain.style.setProperty("--lf-vod-split", "0px");
        vodMain.style.setProperty("--lf-vod-stage", "minmax(0, 1fr)");
      } else if (collapsedSide === "right") {
        vodMain.style.setProperty("--lf-vod-split", "minmax(0, 1fr)");
        vodMain.style.setProperty("--lf-vod-stage", "0px");
      } else {
        vodMain.style.setProperty("--lf-vod-split", `${vodLastSplit}%`);
        vodMain.style.setProperty("--lf-vod-stage", "minmax(0, 1fr)");
      }

      vodPane.classList.toggle("lf-pane-collapsed", collapsedSide === "left");
      vodStage.classList.toggle("lf-pane-collapsed", collapsedSide === "right");
      vodLeftBtn.textContent = collapsedSide === "left" ? "›" : "‹";
      vodLeftBtn.classList.toggle("active", collapsedSide === "left");
      vodRightBtn.textContent = collapsedSide === "right" ? "‹" : "›";
      vodRightBtn.classList.toggle("active", collapsedSide === "right");
    };
    applyVodSplit(null, vodLastSplit);

    vodLeftBtn.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    vodLeftBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      applyVodSplit(vodCollapsedSide === "left" ? null : "left");
    });
    vodRightBtn.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    vodRightBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      applyVodSplit(vodCollapsedSide === "right" ? null : "right");
    });

    splitter.addEventListener("dblclick", () => {
      applyVodSplit(null, 50);
      try { localStorage.setItem("jellylive:vodSplit", "50"); } catch { /* noop */ }
    });
    splitter.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      splitter.classList.add("dragging");
      splitter.setPointerCapture(ev.pointerId);
      const onMove = (moveEv) => {
        const rect = vodMain.getBoundingClientRect();
        if (!rect.width) return;
        const pct = Math.max(22, Math.min(78, ((moveEv.clientX - rect.left) / rect.width) * 100));
        applyVodSplit(null, Number(pct.toFixed(1)));
        try { localStorage.setItem("jellylive:vodSplit", pct.toFixed(1)); } catch { /* noop */ }
      };
      const onUp = () => {
        splitter.classList.remove("dragging");
        splitter.removeEventListener("pointermove", onMove);
        splitter.removeEventListener("pointerup", onUp);
        splitter.removeEventListener("pointercancel", onUp);
      };
      splitter.addEventListener("pointermove", onMove);
      splitter.addEventListener("pointerup", onUp);
      splitter.addEventListener("pointercancel", onUp);
    });

    // Reusable horizontal splitter (Player top / Info & Guide bottom) for Live TV & VOD
    const bindHorizontalSplitter = (stageEl, handleEl, storageKey, defaultPct = 66) => {
      const topPane = stageEl.querySelector(".lf-stage-top");
      const botPane = stageEl.querySelector(".lf-stage-bottom");
      const topBtn = handleEl.querySelector('[data-side="top"]');
      const botBtn = handleEl.querySelector('[data-side="bottom"]');
      let lastPct = defaultPct;
      let collapsedSide = null; // null | "top" | "bottom"

      const saved = parseFloat(localStorage.getItem(storageKey) || "");
      if (Number.isFinite(saved) && saved >= 20 && saved <= 85) lastPct = saved;

      const applyHSplit = (side, pct = lastPct) => {
        collapsedSide = side;
        if (side === null) lastPct = pct;

        if (side === "top") {
          stageEl.style.setProperty("--lf-stage-top", "0px");
          stageEl.style.setProperty("--lf-stage-bot", "minmax(0, 1fr)");
        } else if (side === "bottom") {
          stageEl.style.setProperty("--lf-stage-top", "minmax(0, 1fr)");
          stageEl.style.setProperty("--lf-stage-bot", "0px");
        } else {
          stageEl.style.setProperty("--lf-stage-top", `${lastPct}%`);
          stageEl.style.setProperty("--lf-stage-bot", "minmax(0, 1fr)");
        }

        topPane.classList.toggle("lf-pane-collapsed", side === "top");
        botPane.classList.toggle("lf-pane-collapsed", side === "bottom");
        topBtn.textContent = side === "top" ? "▼" : "▲";
        topBtn.classList.toggle("active", side === "top");
        botBtn.textContent = side === "bottom" ? "▲" : "▼";
        botBtn.classList.toggle("active", side === "bottom");
      };
      applyHSplit(null, lastPct);

      topBtn.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      topBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        applyHSplit(collapsedSide === "top" ? null : "top");
      });
      botBtn.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      botBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        applyHSplit(collapsedSide === "bottom" ? null : "bottom");
      });

      handleEl.addEventListener("dblclick", () => {
        applyHSplit(null, defaultPct);
        try { localStorage.setItem(storageKey, String(defaultPct)); } catch { /* noop */ }
      });
      handleEl.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        handleEl.classList.add("dragging");
        handleEl.setPointerCapture(ev.pointerId);
        const onMove = (moveEv) => {
          const rect = stageEl.getBoundingClientRect();
          if (!rect.height) return;
          const pct = Math.max(20, Math.min(85, ((moveEv.clientY - rect.top) / rect.height) * 100));
          applyHSplit(null, Number(pct.toFixed(1)));
          try { localStorage.setItem(storageKey, pct.toFixed(1)); } catch { /* noop */ }
        };
        const onUp = () => {
          handleEl.classList.remove("dragging");
          handleEl.removeEventListener("pointermove", onMove);
          handleEl.removeEventListener("pointerup", onUp);
          handleEl.removeEventListener("pointercancel", onUp);
        };
        handleEl.addEventListener("pointermove", onMove);
        handleEl.addEventListener("pointerup", onUp);
        handleEl.addEventListener("pointercancel", onUp);
      });
    };

    bindHorizontalSplitter(liveStage, rootEl.querySelector("#lf-live-hsplit"), "jellylive:liveStageSplit", 66);
    bindHorizontalSplitter(vodStage, rootEl.querySelector("#lf-vod-hsplit"), "jellylive:vodStageSplit", 66);

    rootEl.querySelector("#lf-vod-more").addEventListener("click", () => void loadVodItems(false));
      function toggleFullscreen(video) {
    const box = video.closest(".lf-player-box") || video.parentElement;
    if (box && box.classList.contains("lf-fake-fullscreen")) {
      box.classList.remove("lf-fake-fullscreen");
      return;
    }
    if (document.fullscreenElement) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen || document.msExitFullscreen;
      if (exit) {
        const p = exit.call(document);
        if (p && p.catch) p.catch(() => {});
      }
      return;
    }
    const tryEl = (el) => {
      const req = el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen || el.msRequestFullscreen;
      if (!req) return Promise.reject(new Error("no fullscreen"));
      try {
        const r = req.call(el);
        return r && r.catch ? r.catch(() => Promise.reject(new Error("rejected"))) : Promise.resolve();
      } catch (e) {
        return Promise.reject(e);
      }
    };
    const attempt = (box ? tryEl(box) : Promise.reject(new Error("no box")))
      .catch(() => tryEl(video))
      .catch(() => {
        if (video.webkitEnterFullscreen) {
          try { video.webkitEnterFullscreen(); return; } catch (e) {}
        }
        if (box) box.classList.add("lf-fake-fullscreen");
      });
    void attempt;
  }

  rootEl.querySelector("#lf-vod-btn-stop").addEventListener("click", () => {
      void stopVodStream().then(() => {
        setVodStatus("Playback stopped. Pick a movie or series to watch.");
      });
    });
  rootEl.querySelector("#lf-vod-btn-fs").addEventListener("click", () => {
      const video = rootEl.querySelector("#lf-vod-video");
      if (!video) return;
          toggleFullscreen(video);
    });
    rootEl.querySelector("#lf-btn-stop").addEventListener("click", () => {
      void stopActiveStream().then(() => {
        setStatus("Playback stopped. Pick a channel from the list to watch live.");
      });
    });
    rootEl.querySelector("#lf-btn-prev").addEventListener("click", () => zap(-1));
    rootEl.querySelector("#lf-btn-next").addEventListener("click", () => zap(1));
    rootEl.querySelector("#lf-btn-fs").addEventListener("click", () => {
      const video = rootEl.querySelector("#lf-video");
      if (!video) return;
          toggleFullscreen(video);
    });
    rootEl.querySelector("#lf-btn-home").addEventListener("click", () => {
      void stopActiveStream();
      void stopVodStream();
      window.location.hash = "#/home";
    });
    rootEl.querySelector("#lf-btn-classic").addEventListener("click", () => {
      state.classicOverride = true;
      void stopActiveStream();
      void stopVodStream();
      syncVisibility();
    });

    window.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      const fake = document.querySelector(".lf-fake-fullscreen");
      if (fake) {
        fake.classList.remove("lf-fake-fullscreen");
        return;
      }
    }
      if (!rootEl || rootEl.hidden) return;
      if (ev.key === "Escape" && detailsModalEl && !detailsModalEl.hidden) {
        closeDetailsModal();
        return;
      }
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea") return;
      if (ev.key === "/") {
        ev.preventDefault();
        rootEl.querySelector("#lf-search")?.focus();
      } else if (state.activeTab === TAB_LIVE && ev.key === "ArrowUp") {
        ev.preventDefault();
        zap(-1);
      } else if (state.activeTab === TAB_LIVE && ev.key === "ArrowDown") {
        ev.preventDefault();
        zap(1);
      } else if (state.activeTab === TAB_LIVE && ev.key.toLowerCase() === "f") {
        rootEl.querySelector("#lf-btn-fs")?.click();
      }
    });

    window.addEventListener("beforeunload", () => {
      void stopActiveStream();
      void stopVodStream();
    });
  }

  function setGlobalLoading(show, text) {
    const el = rootEl?.querySelector("#lf-global-loader");
    if (!el) return;
    if (text) {
      const label = el.querySelector("#lf-loader-text");
      if (label) label.textContent = text;
    }
    el.hidden = !show;
  }

  async function loadData() {
    if (state.loading) return;
    const api = getApi();
    const userId = api?.getCurrentUserId?.();
    if (!api || !userId) return;

    state.loading = true;
    if (!state.bootstrapped) {
      setGlobalLoading(true, "Loading Live TV channels & categories…");
    }
    try {
      const [boot, chData] = await Promise.all([
        apiJson("JellyLive/bootstrap").catch(() => null),
        apiJson(
          `LiveTv/Channels?UserId=${encodeURIComponent(userId)}&AddCurrentProgram=true&EnableImages=true&EnableUserData=true&Fields=ChannelInfo,Tags&SortBy=SortName`
        ),
      ]);

      if (boot) {
        state.enabled = boot.enabled !== false;
        state.replaceDefault = boot.replaceDefaultLiveTvView !== false;
        state.defaultTab = boot.defaultTab || TAB_LIVE;
        state.showVodTab = boot.showVodTab !== false;
        const nextVodMode = boot.vodLibraryMode || "iptv_only";
        const nextCustomVod = boot.customVodLibraries || "";
        if (nextVodMode !== state.vodLibraryMode || nextCustomVod !== state.customVodLibraries) {
          state.vodLibraryMode = nextVodMode;
          state.customVodLibraries = nextCustomVod;
          state.vodLibraries = [];
          state.vodLibraryId = null;
        }
        state.showEpgTab = boot.showEpgTab !== false;
        state.hasFallbackEpg = !!boot.hasFallbackEpg;
        state.categories = Array.isArray(boot.categories) ? boot.categories : [];
        state.byNumber = boot.byNumber || {};
        state.byName = {};
        for (const [k, v] of Object.entries(boot.byName || {})) {
          state.byName[normalizeName(k)] = v;
        }
        const vodTabBtn = rootEl?.querySelector('.lf-tab[data-tab="vod"]');
        const epgTabBtn = rootEl?.querySelector('.lf-tab[data-tab="epg"]');
        if (vodTabBtn) vodTabBtn.hidden = !state.showVodTab;
        if (epgTabBtn) epgTabBtn.hidden = !state.showEpgTab;
        if (!state.enabled) {
          document.documentElement.classList.remove("jellylive-active");
          if (rootEl) rootEl.hidden = true;
          if (reopenPill) reopenPill.hidden = true;
          return;
        }
        if (!state.replaceDefault && !state.classicOverride) {
          document.documentElement.classList.remove("jellylive-active");
          if (rootEl) rootEl.hidden = true;
          if (reopenPill) reopenPill.hidden = false;
        } else if (!state.classicOverride) {
          document.documentElement.classList.add("jellylive-active");
          syncThemeFromJellyfin();
          if (rootEl) rootEl.hidden = false;
          if (reopenPill) reopenPill.hidden = true;
        }
        if (state.defaultTab === TAB_VOD && state.showVodTab) switchTab(TAB_VOD);
        else if (state.defaultTab === TAB_EPG && state.showEpgTab) switchTab(TAB_EPG);
      }

      const items = Array.isArray(chData?.Items) ? chData.Items : [];
      state.channels = items.map((ch) => ({
        ...ch,
        __category: resolveCategory(ch),
      }));
      state.bootstrapped = true;

      renderCategories();
      renderChannels();
      updateTopResultCount();
      if (!state.selectedChannelId) renderNowBar(null);
    } finally {
      state.loading = false;
      setGlobalLoading(false);
    }
  }

  function syncVisibility() {
    buildUi();
    const onLiveTv = isLiveTvRoute();
    const api = getApi();
    const signedIn = !!api?.getCurrentUserId?.();
    const justEntered = onLiveTv && !state.wasOnLiveTv;
    state.wasOnLiveTv = onLiveTv;

    const visKey = `${onLiveTv}|${signedIn}|${state.enabled}|${state.replaceDefault}|${state.classicOverride}`;
    if (!justEntered && state.bootstrapped && visKey === state.lastVisKey) {
      return;
    }
    state.lastVisKey = visKey;

    if (!onLiveTv || !signedIn) {
      document.documentElement.classList.remove("jellylive-active");
      if (!rootEl.hidden) {
        void stopActiveStream();
        void stopVodStream();
        closeDetailsModal();
        rootEl.hidden = true;
      }
      reopenPill.hidden = true;
      return;
    }

    if (justEntered || !state.bootstrapped) {
      void loadData();
    }

    if (!state.enabled) {
      document.documentElement.classList.remove("jellylive-active");
      if (!rootEl.hidden) {
        void stopActiveStream();
        void stopVodStream();
        closeDetailsModal();
        rootEl.hidden = true;
      }
      reopenPill.hidden = true;
      return;
    }

    if (state.replaceDefault && !state.classicOverride) {
      document.documentElement.classList.add("jellylive-active");
      syncThemeFromJellyfin();
      rootEl.hidden = false;
      reopenPill.hidden = true;
    } else {
      document.documentElement.classList.remove("jellylive-active");
      rootEl.hidden = true;
      reopenPill.hidden = false;
    }
  }

  window.addEventListener("hashchange", syncVisibility);
  window.addEventListener("popstate", syncVisibility);
  window.setInterval(syncVisibility, 1000);
  syncVisibility();
})();
