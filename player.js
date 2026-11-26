// ===== ENT OT Register — Media player (gallery-style) =====
// No changes needed in this file.
// Video: tap = show/hide controls, double-tap left/right = 10 s back/forward,
// pinch or double-tap middle = zoom, drag = move when zoomed, swipe = next/previous,
// swipe down = close. Also: seek bar, frame-by-frame, speed, mute, fullscreen.
'use strict';
(() => {
  const CSS = `
  .pv{position:fixed;inset:0;z-index:60;background:#000;color:#fff;overflow:hidden;user-select:none;-webkit-user-select:none;font:15px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
  .pv[hidden]{display:none!important}
  .pv svg{width:24px;height:24px;display:block}
  .pv-stage{position:absolute;inset:0;touch-action:none;display:flex;align-items:center;justify-content:center;overflow:hidden}
  .pv-zoom{width:100%;height:100%;display:flex;align-items:center;justify-content:center;transform-origin:50% 50%;will-change:transform}
  .pv-zoom.anim{transition:transform .22s ease}
  .pv-zoom video,.pv-zoom img{max-width:100%;max-height:100%;width:auto;height:auto;display:block;pointer-events:none;-webkit-user-drag:none}
  .pv-ui{position:absolute;inset:0;pointer-events:none;transition:opacity .25s}
  .pv.ui-off .pv-ui{opacity:0}
  .pv.ui-off .pv-ui *{pointer-events:none!important}
  .pv.ui-off{cursor:none}
  .pv-top{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;gap:8px;padding:max(10px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) 28px max(10px,env(safe-area-inset-left));background:linear-gradient(#000b,#0000)}
  .pv-title{flex:1;min-width:0}
  .pv-title b{display:block;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .pv-title span{font-size:13px;color:#cfd8df}
  .pv-btn{pointer-events:auto;background:none;border:0;color:#fff;min-width:44px;height:44px;border-radius:12px;display:inline-flex;align-items:center;justify-content:center;font:600 14px/1 system-ui,sans-serif;padding:0 8px;cursor:pointer}
  .pv-btn:hover{background:#ffffff1f}
  .pv-btn:focus-visible,.pv-big:focus-visible,.pv-side:focus-visible{outline:2px solid #fff;outline-offset:2px}
  .pv-menu{position:absolute;right:10px;top:calc(max(10px,env(safe-area-inset-top)) + 48px);background:#1d2a35;border-radius:12px;padding:6px;min-width:220px;pointer-events:auto;box-shadow:0 10px 30px #000a}
  .pv-mi{display:block;width:100%;text-align:left;background:none;border:0;color:#fff;font:inherit;padding:12px 14px;border-radius:8px;text-decoration:none;cursor:pointer}
  .pv-mi:hover{background:#ffffff1a}
  .pv-mi.red{color:#ff8a80}
  .pv-big{pointer-events:auto;position:absolute;left:50%;top:50%;width:76px;height:76px;margin:-38px 0 0 -38px;border-radius:50%;border:0;background:#0009;color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer}
  .pv-big svg{width:40px;height:40px}
  .pv.playing .pv-big,.pv.is-image .pv-big,.pv.loading .pv-big{display:none}
  .pv-side{pointer-events:auto;position:absolute;top:50%;margin-top:-28px;width:48px;height:56px;border:0;border-radius:12px;background:#0007;color:#fff;font-size:30px;cursor:pointer;display:none}
  .pv-prev{left:max(10px,env(safe-area-inset-left))}.pv-next{right:max(10px,env(safe-area-inset-right))}
  @media (hover:hover) and (pointer:fine){.pv.multi .pv-side{display:block}}
  .pv-bottom{position:absolute;left:0;right:0;bottom:0;padding:30px max(10px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));background:linear-gradient(#0000,#000c)}
  .pv-seekrow{display:flex;align-items:center;gap:10px;font-size:13px;font-variant-numeric:tabular-nums}
  .pv-seekrow span{min-width:42px;text-align:center}
  .pv-seek{pointer-events:auto;flex:1;-webkit-appearance:none;appearance:none;height:28px;background:transparent;cursor:pointer;margin:0}
  .pv-seek::-webkit-slider-runnable-track{height:5px;border-radius:3px;background:linear-gradient(to right,#4fb3ff 0,#4fb3ff var(--p,0%),#ffffff80 var(--p,0%),#ffffff80 var(--b,0%),#ffffff33 var(--b,0%))}
  .pv-seek::-moz-range-track{height:5px;border-radius:3px;background:linear-gradient(to right,#4fb3ff 0,#4fb3ff var(--p,0%),#ffffff80 var(--p,0%),#ffffff80 var(--b,0%),#ffffff33 var(--b,0%))}
  .pv-seek::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;border-radius:50%;background:#fff;margin-top:-5.5px;border:0}
  .pv-seek::-moz-range-thumb{width:16px;height:16px;border-radius:50%;background:#fff;border:0}
  .pv-ctrls{display:flex;align-items:center;gap:2px;flex-wrap:wrap}
  .pv-gap{flex:1}
  .pv-zlabel{pointer-events:auto;font-size:13px;min-width:46px;text-align:center;cursor:pointer;font-variant-numeric:tabular-nums}
  .pv.is-image .pv-vonly{display:none!important}
  .pv-flash{position:absolute;top:50%;margin-top:-34px;width:110px;height:68px;border-radius:34px;background:#ffffff2e;display:flex;align-items:center;justify-content:center;font-weight:700;opacity:0;transition:opacity .35s;pointer-events:none}
  .pv-flash-l{left:8%}.pv-flash-r{right:8%}
  .pv-flash.show{opacity:1;transition:none}
  .pv-msg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:#000b;padding:12px 18px;border-radius:12px;font-weight:600;text-align:center;max-width:86vw;pointer-events:none}
  .pv-msg:empty{display:none}
  .pv-confirm{position:absolute;inset:0;background:#000a;display:flex;align-items:center;justify-content:center;padding:20px;z-index:2}
  .pv-confirm[hidden]{display:none}
  .pv-confirm div{background:#1d2a35;border-radius:16px;padding:20px;max-width:380px;width:100%}
  .pv-confirm p{margin:0 0 16px}
  .pv-confirm .row{display:flex;gap:10px}
  .pv-confirm button{flex:1;min-height:46px;border-radius:12px;border:0;font:700 15px system-ui,sans-serif;cursor:pointer}
  .pv-cno{background:#ffffff22;color:#fff}.pv-cyes{background:#d9483e;color:#fff}
  @media (max-width:560px){.pv-btn{min-width:40px;padding:0 6px}.pv-zout,.pv-zlabel,.pv-zin{display:none}}
  @media (prefers-reduced-motion:reduce){.pv-zoom.anim,.pv-ui,.pv-flash{transition:none}}
  `;
  const P = (d, extra) => `<svg viewBox="0 0 24 24" aria-hidden="true" ${extra || 'fill="currentColor"'}>${d}</svg>`;
  const S = 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';
  const I = {
    play: P('<path d="M8 5v14l11-7z"/>'),
    pause: P('<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>'),
    close: P('<path d="M6 6l12 12M18 6L6 18"/>', S),
    more: P('<circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/>'),
    fprev: P('<path d="M5 6h2.5v12H5zM20 6v12l-10-6z"/>'),
    fnext: P('<path d="M16.5 6H19v12h-2.5zM4 6v12l10-6z"/>'),
    vol: P('<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" stroke="none"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/>', S),
    mute: P('<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" stroke="none"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>', S),
    fs: P('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', S),
    fsx: P('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>', S)
  };
  const SPEEDS = [0.25, 0.5, 1, 1.5, 2];
  const pad = (n) => String(n).padStart(2, '0');
  const fmt = (s) => {
    if (!isFinite(s) || s < 0) return '0:00';
    s = Math.floor(s);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return h ? `${h}:${pad(m)}:${pad(x)}` : `${m}:${pad(x)}`;
  };
  const size = (b) => { b = Number(b) || 0; return b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const root = document.createElement('div');
  root.className = 'pv';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Media player');
  root.innerHTML = `
    <div class="pv-stage"><div class="pv-zoom"></div></div>
    <div class="pv-flash pv-flash-l">« 10 s</div>
    <div class="pv-flash pv-flash-r">10 s »</div>
    <div class="pv-msg" role="status"></div>
    <div class="pv-ui">
      <div class="pv-top">
        <button class="pv-btn pv-close" aria-label="Close">${I.close}</button>
        <div class="pv-title"><b></b><span></span></div>
        <button class="pv-btn pv-more" aria-label="More options">${I.more}</button>
        <div class="pv-menu" hidden>
          <a class="pv-mi pv-drive" target="_blank" rel="noopener">Open in Google Drive</a>
          <button class="pv-mi red pv-del">Delete this file</button>
        </div>
      </div>
      <button class="pv-side pv-prev" aria-label="Previous">‹</button>
      <button class="pv-side pv-next" aria-label="Next">›</button>
      <button class="pv-big" aria-label="Play">${I.play}</button>
      <div class="pv-bottom">
        <div class="pv-seekrow pv-vonly"><span class="pv-cur">0:00</span><input class="pv-seek" type="range" min="0" max="1000" step="1" value="0" aria-label="Seek"><span class="pv-dur">0:00</span></div>
        <div class="pv-ctrls">
          <button class="pv-btn pv-vonly pv-play" aria-label="Play or pause">${I.play}</button>
          <button class="pv-btn pv-vonly pv-back" aria-label="Back 10 seconds">−10</button>
          <button class="pv-btn pv-vonly pv-fwd" aria-label="Forward 10 seconds">+10</button>
          <button class="pv-btn pv-vonly pv-fprev" aria-label="Previous frame">${I.fprev}</button>
          <button class="pv-btn pv-vonly pv-fnext" aria-label="Next frame">${I.fnext}</button>
          <button class="pv-btn pv-vonly pv-speed" aria-label="Playback speed">1×</button>
          <span class="pv-gap"></span>
          <button class="pv-btn pv-zout" aria-label="Zoom out">−</button>
          <span class="pv-zlabel" title="Reset zoom">100%</span>
          <button class="pv-btn pv-zin" aria-label="Zoom in">+</button>
          <button class="pv-btn pv-vonly pv-mute" aria-label="Mute">${I.vol}</button>
          <button class="pv-btn pv-fs" aria-label="Fullscreen">${I.fs}</button>
        </div>
      </div>
    </div>
    <div class="pv-confirm" hidden><div><p>Delete this file? It goes to Google Drive Trash (recoverable for 30 days).</p><div class="row"><button class="pv-cno">Cancel</button><button class="pv-cyes">Delete</button></div></div></div>`;
  document.body.appendChild(root);

  const q = (s) => root.querySelector(s);
  const stage = q('.pv-stage'), zoomEl = q('.pv-zoom'), msgEl = q('.pv-msg'), seek = q('.pv-seek'), menu = q('.pv-menu');

  let opts = null, items = [], idx = 0, kind = '', media = null, usingStream = false, loadId = 0;
  let pushed = false, hideTimer = 0, speedIdx = 2, muted = false, overUi = false;
  const z = { s: 1, x: 0, y: 0 };

  const msg = (t) => { msgEl.textContent = t || ''; };
  const isVideo = () => kind === 'video' && media && media.tagName === 'VIDEO';

  // ---------- controls visibility ----------
  // Controls appear on mouse move (laptop) or tap (phone), then hide by themselves after 3 seconds.
  // They stay visible while a video is paused, a menu is open, or the mouse is over the buttons.
  function canAutoHide() {
    if (!menu.hidden || !q('.pv-confirm').hidden || overUi || seek._drag) return false;
    if (isVideo()) return !media.paused;
    return kind === 'image';
  }
  function showUi() {
    root.classList.remove('ui-off');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { if (canAutoHide()) root.classList.add('ui-off'); }, 3000);
  }
  function hideUi() { clearTimeout(hideTimer); root.classList.add('ui-off'); }

  // ---------- zoom ----------
  function applyZoom(anim) {
    zoomEl.classList.toggle('anim', !!anim);
    zoomEl.style.transform = `translate(${z.x}px, ${z.y}px) scale(${z.s})`;
    q('.pv-zlabel').textContent = Math.round(z.s * 100) + '%';
  }
  function clampPan() {
    const r = stage.getBoundingClientRect();
    const mx = (r.width * (z.s - 1)) / 2, my = (r.height * (z.s - 1)) / 2;
    z.x = clamp(z.x, -mx, mx); z.y = clamp(z.y, -my, my);
  }
  function zoomTo(ns, cx, cy, anim) {   // cx, cy = point relative to stage centre
    ns = clamp(ns, 1, 8);
    z.x = cx - (cx - z.x) * (ns / z.s);
    z.y = cy - (cy - z.y) * (ns / z.s);
    z.s = ns;
    if (z.s <= 1.001) { z.s = 1; z.x = 0; z.y = 0; }
    clampPan(); applyZoom(anim);
  }
  function resetZoom(anim) { z.s = 1; z.x = 0; z.y = 0; applyZoom(anim); }
  function rel(x, y) { const r = stage.getBoundingClientRect(); return { x: x - r.left - r.width / 2, y: y - r.top - r.height / 2 }; }

  // ---------- video actions ----------
  function togglePlay() { if (!isVideo()) return; if (media.paused) media.play().catch(() => {}); else media.pause(); }
  function seekBy(sec) {
    if (!isVideo() || !isFinite(media.duration)) return;
    media.currentTime = clamp(media.currentTime + sec, 0, media.duration);
    const f = q(sec < 0 ? '.pv-flash-l' : '.pv-flash-r');
    f.textContent = sec < 0 ? `« ${Math.abs(sec)} s` : `${sec} s »`;
    f.classList.add('show');
    clearTimeout(f._t); f._t = setTimeout(() => f.classList.remove('show'), 450);
  }
  function frame(dir) {
    if (!isVideo()) return;
    media.pause();
    media.currentTime = clamp(media.currentTime + dir / 30, 0, media.duration || 0);
  }
  function setSpeed(i) { speedIdx = i; const r = SPEEDS[i]; if (isVideo()) media.playbackRate = r; q('.pv-speed').textContent = r + '×'; }
  function toggleMute() { muted = !muted; if (isVideo()) media.muted = muted; q('.pv-mute').innerHTML = muted ? I.mute : I.vol; }
  function updateTime() {
    if (!isVideo()) return;
    const d = media.duration, t = media.currentTime;
    q('.pv-cur').textContent = fmt(t);
    q('.pv-dur').textContent = fmt(d);
    if (!seek._drag && isFinite(d) && d > 0) seek.value = Math.round((t / d) * 1000);
    seek.style.setProperty('--p', (isFinite(d) && d ? (t / d) * 100 : 0) + '%');
    let b = 0;
    for (let i = 0; i < media.buffered.length; i++) if (media.buffered.start(i) <= t + 0.5) b = Math.max(b, media.buffered.end(i));
    seek.style.setProperty('--b', (isFinite(d) && d ? (b / d) * 100 : 0) + '%');
  }

  // ---------- fullscreen ----------
  function toggleFs() {
    const doc = document;
    if (doc.fullscreenElement || doc.webkitFullscreenElement) { (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc); return; }
    const req = root.requestFullscreen || root.webkitRequestFullscreen;
    if (req) {
      Promise.resolve(req.call(root)).then(() => {
        if (isVideo() && media.videoWidth > media.videoHeight && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
      }).catch(() => {});
    } else if (isVideo() && media.webkitEnterFullscreen) {
      media.webkitEnterFullscreen();   // iPhone: native full screen player
    }
  }
  const onFsChange = () => {
    const on = !!(document.fullscreenElement || document.webkitFullscreenElement);
    q('.pv-fs').innerHTML = on ? I.fsx : I.fs;
    if (!on && screen.orientation && screen.orientation.unlock) try { screen.orientation.unlock(); } catch (e) { /* ignore */ }
  };
  document.addEventListener('fullscreenchange', onFsChange);
  document.addEventListener('webkitfullscreenchange', onFsChange);

  // ---------- loading an item ----------
  function clearMedia() {
    loadId++;
    if (media) {
      if (media.tagName === 'VIDEO') { try { media.pause(); media.removeAttribute('src'); media.load(); } catch (e) { /* ignore */ } }
      media.remove();
    }
    media = null; usingStream = false;
    root.classList.remove('playing', 'loading');
    msg('');
  }

  async function loadBlob(it) {
    const my = loadId;
    root.classList.add('loading');
    msg('Loading… 0%');
    try {
      const url = await opts.blobUrl(it, (p) => { if (my === loadId) msg(`Loading… ${p}%`); });
      if (my !== loadId || !media) return;
      msg('');
      root.classList.remove('loading');
      media.src = url;
      if (media.tagName === 'VIDEO') media.play().catch(() => {});
    } catch (e) {
      if (my === loadId) { root.classList.remove('loading'); msg(e.message || 'Could not load this file. Use "Open in Google Drive".'); }
    }
  }

  function load() {
    clearMedia();
    resetZoom(false);
    menu.hidden = true;
    const it = items[idx];
    if (!it) { close(); return; }
    kind = it.kind;
    root.classList.toggle('is-video', kind === 'video');
    root.classList.toggle('is-image', kind !== 'video');
    root.classList.toggle('multi', items.length > 1);
    q('.pv-title b').textContent = it.name || '';
    q('.pv-title span').textContent = `${idx + 1} of ${items.length} · ${size(it.size)}`;
    q('.pv-drive').href = opts.driveUrl(it);
    q('.pv-del').hidden = !opts.canDelete;

    if (kind === 'video') {
      const v = document.createElement('video');
      v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
      v.muted = muted; v.playbackRate = SPEEDS[speedIdx];
      if (it.thumb) v.poster = it.thumb.replace(/=s\d+(-c)?$/, '=s1280');
      media = v; zoomEl.appendChild(v);
      v.addEventListener('play', () => { root.classList.add('playing'); q('.pv-play').innerHTML = I.pause; showUi(); });
      v.addEventListener('pause', () => { root.classList.remove('playing'); q('.pv-play').innerHTML = I.play; showUi(); });
      v.addEventListener('ended', () => { root.classList.remove('playing'); q('.pv-play').innerHTML = I.play; showUi(); });
      ['timeupdate', 'durationchange', 'loadedmetadata', 'progress', 'seeked'].forEach((ev) => v.addEventListener(ev, updateTime));
      v.addEventListener('ratechange', () => { v.playbackRate = SPEEDS[speedIdx]; });
      v.addEventListener('waiting', () => { if (!v.paused) msg('Buffering…'); });
      v.addEventListener('playing', () => msg(''));
      v.addEventListener('canplay', () => { if (msgEl.textContent === 'Buffering…') msg(''); });
      v.addEventListener('error', () => {
        if (media !== v || !v.getAttribute('src')) return;
        if (usingStream) { usingStream = false; loadBlob(it); }
        else msg('This video cannot be played here. Use "Open in Google Drive" (⋮ menu).');
      });
      seek.value = 0; updateTime();
      const s = opts.streamUrl(it);
      if (s) { usingStream = true; v.src = s; v.play().catch(() => {}); }
      else loadBlob(it);
    } else if (kind === 'image') {
      const img = document.createElement('img');
      img.alt = it.name || '';
      img.referrerPolicy = 'no-referrer';
      media = img; zoomEl.appendChild(img);
      const src = opts.imageUrl(it);
      let fellBack = false;
      img.onerror = () => { if (!fellBack) { fellBack = true; loadBlob(it); } };
      if (src) img.src = src; else { fellBack = true; loadBlob(it); }
    } else {
      msg('Preview not available. Use "Open in Google Drive" (⋮ menu).');
    }
    showUi();
  }

  function go(d) {
    if (items.length < 2) { resetZoom(true); return; }
    idx = (idx + d + items.length) % items.length;
    load();
  }

  // ---------- open / close ----------
  function open(o) {
    opts = o; items = o.items.slice(); idx = clamp(o.index || 0, 0, items.length - 1);
    root.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    if (!pushed) { history.pushState({ pv: 1 }, ''); pushed = true; }
    load();
    setTimeout(() => q('.pv-close').focus({ preventScroll: true }), 50);
  }
  function close(fromHistory) {
    if (root.hidden) return;
    clearMedia();
    root.hidden = true;
    q('.pv-confirm').hidden = true;
    document.documentElement.style.overflow = '';
    if (document.fullscreenElement || document.webkitFullscreenElement) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { /* ignore */ } }
    if (pushed && !fromHistory) { pushed = false; history.back(); }
    pushed = false;
  }
  window.addEventListener('popstate', () => { if (!root.hidden) { pushed = false; close(true); } });

  // ---------- delete ----------
  q('.pv-del').addEventListener('click', () => { menu.hidden = true; q('.pv-confirm').hidden = false; });
  q('.pv-cno').addEventListener('click', () => { q('.pv-confirm').hidden = true; });
  q('.pv-cyes').addEventListener('click', async () => {
    q('.pv-confirm').hidden = true;
    const it = items[idx];
    msg('Deleting…');
    try {
      await opts.onDelete(it);
      items.splice(idx, 1);
      if (!items.length) { close(); return; }
      idx = Math.min(idx, items.length - 1);
      load();
    } catch (e) { msg(e.message || 'Could not delete'); }
  });

  // ---------- buttons ----------
  q('.pv-close').addEventListener('click', () => close());
  q('.pv-more').addEventListener('click', (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; showUi(); });
  q('.pv-big').addEventListener('click', togglePlay);
  q('.pv-play').addEventListener('click', togglePlay);
  q('.pv-back').addEventListener('click', () => seekBy(-10));
  q('.pv-fwd').addEventListener('click', () => seekBy(10));
  q('.pv-fprev').addEventListener('click', () => frame(-1));
  q('.pv-fnext').addEventListener('click', () => frame(1));
  q('.pv-speed').addEventListener('click', () => setSpeed((speedIdx + 1) % SPEEDS.length));
  q('.pv-mute').addEventListener('click', toggleMute);
  q('.pv-fs').addEventListener('click', toggleFs);
  q('.pv-zin').addEventListener('click', () => zoomTo(z.s * 1.5, 0, 0, true));
  q('.pv-zout').addEventListener('click', () => zoomTo(z.s / 1.5, 0, 0, true));
  q('.pv-zlabel').addEventListener('click', () => resetZoom(true));
  q('.pv-prev').addEventListener('click', () => go(-1));
  q('.pv-next').addEventListener('click', () => go(1));
  root.querySelectorAll('.pv-bottom, .pv-top').forEach((el) => el.addEventListener('pointerdown', () => showUi()));
  // Laptop: any mouse movement brings the controls back (and keeps them while the mouse is on a control bar)
  root.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const top = q('.pv-top').getBoundingClientRect(), bottom = q('.pv-bottom').getBoundingClientRect();
    overUi = e.clientY <= top.bottom || e.clientY >= bottom.top;
    showUi();
  });
  root.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { overUi = false; showUi(); } });
  seek.addEventListener('pointerdown', () => { seek._drag = true; });
  seek.addEventListener('input', () => {
    if (!isVideo() || !isFinite(media.duration)) return;
    media.currentTime = (seek.value / 1000) * media.duration;
    seek.style.setProperty('--p', seek.value / 10 + '%');
    q('.pv-cur').textContent = fmt(media.currentTime);
    showUi();
  });
  const endDrag = () => { seek._drag = false; };
  seek.addEventListener('pointerup', endDrag);
  seek.addEventListener('change', endDrag);

  // ---------- touch / mouse gestures ----------
  const pts = new Map();
  let g = null, lastTap = null, tapTimer = 0;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  stage.addEventListener('pointerdown', (e) => {
    if (!menu.hidden) { menu.hidden = true; return; }
    try { stage.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) {
      g = { type: 'one', sx: e.clientX, sy: e.clientY, t: Date.now(), ox: z.x, oy: z.y, moved: false };
    } else if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const m = rel((a.x + b.x) / 2, (a.y + b.y) / 2);
      g = { type: 'pinch', d: dist(a, b) || 1, s: z.s, mx: m.x, my: m.y, ox: z.x, oy: z.y };
    }
  });

  stage.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !g) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g.type === 'pinch' && pts.size >= 2) {
      const [a, b] = [...pts.values()];
      const ns = clamp(g.s * (dist(a, b) / g.d), 1, 8);
      const m = rel((a.x + b.x) / 2, (a.y + b.y) / 2);
      z.x = m.x - (g.mx - g.ox) * (ns / g.s);
      z.y = m.y - (g.my - g.oy) * (ns / g.s);
      z.s = ns; clampPan(); applyZoom(false);
    } else if (g.type === 'one') {
      const dx = e.clientX - g.sx, dy = e.clientY - g.sy;
      if (Math.abs(dx) + Math.abs(dy) > 10) g.moved = true;
      if (!g.moved) return;
      if (z.s > 1) { z.x = g.ox + dx; z.y = g.oy + dy; clampPan(); applyZoom(false); }
      else if (Math.abs(dx) > Math.abs(dy)) { zoomEl.classList.remove('anim'); zoomEl.style.transform = `translateX(${dx}px)`; }
      else if (dy > 0) { zoomEl.classList.remove('anim'); zoomEl.style.transform = `translateY(${dy}px) scale(${1 - Math.min(dy, 300) / 1500})`; }
    }
  });

  const pointerEnd = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (!g) return;
    if (g.type === 'pinch') {
      if (pts.size === 0) { g = null; if (z.s < 1.05) resetZoom(true); }
      else g = { type: 'done' };
      return;
    }
    if (g.type === 'done') { if (pts.size === 0) g = null; return; }
    const dx = e.clientX - g.sx, dy = e.clientY - g.sy, dt = Date.now() - g.t;
    const wasMoved = g.moved;
    g = null;
    if (!wasMoved && dt < 350 && e.type === 'pointerup') { onTap(e); return; }
    if (z.s > 1) return;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy)) { go(dx < 0 ? 1 : -1); return; }
    if (dy > 120 && dy > Math.abs(dx)) { close(); return; }
    applyZoom(true);
  };
  stage.addEventListener('pointerup', pointerEnd);
  stage.addEventListener('pointercancel', pointerEnd);

  function onTap(e) {
    const r = stage.getBoundingClientRect();
    const fx = (e.clientX - r.left) / r.width;
    const now = Date.now();
    if (lastTap && now - lastTap.t < 300 && Math.abs(e.clientX - lastTap.x) < 70) {
      clearTimeout(tapTimer);
      lastTap = { t: now, x: e.clientX, dbl: true };
      if (kind === 'video' && fx < 0.35 && z.s === 1) seekBy(-10);
      else if (kind === 'video' && fx > 0.65 && z.s === 1) seekBy(10);
      else if (z.s > 1) resetZoom(true);
      else { const p = rel(e.clientX, e.clientY); zoomTo(2.5, p.x, p.y, true); }
      return;
    }
    lastTap = { t: now, x: e.clientX };
    clearTimeout(tapTimer);
    tapTimer = setTimeout(() => { lastTap = null; if (root.classList.contains('ui-off')) showUi(); else hideUi(); }, 300);
  }

  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = rel(e.clientX, e.clientY);
    zoomTo(z.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15), p.x, p.y, false);
  }, { passive: false });
  stage.addEventListener('dblclick', (e) => e.preventDefault());

  // ---------- keyboard (laptop) ----------
  document.addEventListener('keydown', (e) => {
    if (root.hidden) return;
    const k = e.key;
    let used = true;
    if (k === 'Escape') { if (!q('.pv-confirm').hidden) q('.pv-confirm').hidden = true; else if (!menu.hidden) menu.hidden = true; else close(); }
    else if (k === ' ' || k === 'k') togglePlay();
    else if (k === 'ArrowLeft') { if (isVideo()) seekBy(-5); else go(-1); }
    else if (k === 'ArrowRight') { if (isVideo()) seekBy(5); else go(1); }
    else if (k === 'j') seekBy(-10);
    else if (k === 'l') seekBy(10);
    else if (k === ',') frame(-1);
    else if (k === '.') frame(1);
    else if (k === 'PageUp' || k === 'p') go(-1);
    else if (k === 'PageDown' || k === 'n') go(1);
    else if (k === 'f') toggleFs();
    else if (k === 'm') toggleMute();
    else if (k === '+' || k === '=') zoomTo(z.s * 1.5, 0, 0, true);
    else if (k === '-') zoomTo(z.s / 1.5, 0, 0, true);
    else if (k === '0') resetZoom(true);
    else used = false;
    if (used) { e.preventDefault(); e.stopPropagation(); showUi(); }
  }, true);

  window.Player = { open, close: () => close() };
})();