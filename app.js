// ===== ENT OT Register — App logic =====
// No changes needed in this file. Settings live in config.js.
'use strict';
(() => {
  const C = window.CONFIG || {};
  const SCOPE = 'https://www.googleapis.com/auth/drive openid email profile';
  const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive';
  const DRIVE = 'https://www.googleapis.com/drive/v3';
  const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
  const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
  const DB_NAME = 'ENT OT Database';
  const HEAD = ['id', 'mr', 'name', 'guardian', 'operation', 'date', 'time', 'surgeon', 'assistant',
    'anaesthetist', 'discharge', 'folderId', 'media', 'createdBy', 'createdAt', 'updatedAt'];
  const LAST = 'P';            // column letter of the last field
  const MEDIA_COL = 'M';       // column letter of "media"
  const FIELDS = ['mr', 'name', 'guardian', 'operation', 'date', 'time', 'surgeon', 'assistant', 'anaesthetist', 'discharge'];
  const LS = { auth: 'entot.auth', db: 'entot.db', rows: 'entot.rows' };
  const OPS = ['FESS (Functional Endoscopic Sinus Surgery)', 'Septoplasty', 'Septorhinoplasty', 'Turbinate reduction / SMR',
    'Nasal polypectomy', 'Endoscopic DCR', 'Tonsillectomy', 'Adenoidectomy', 'Adenotonsillectomy',
    'Myringotomy + Grommet insertion', 'Myringoplasty', 'Tympanoplasty', 'Cortical mastoidectomy',
    'Modified radical mastoidectomy', 'Stapedotomy', 'Direct laryngoscopy + Biopsy', 'Microlaryngeal surgery (MLS)',
    'Rigid oesophagoscopy', 'Rigid bronchoscopy', 'Foreign body removal', 'Tracheostomy', 'Thyroidectomy',
    'Parotidectomy', 'Submandibular gland excision', 'Neck node excision biopsy', 'Incision & drainage'];

  // ---------- small helpers ----------
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or blocked */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };
  const pad = (n) => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const nowTime = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const fmtDate = (s, long) => {
    if (!s) return '';
    const d = new Date(s + 'T00:00:00');
    if (isNaN(d)) return s;
    return d.toLocaleDateString('en-GB', long ? { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric' });
  };
  const fmtTime = (t) => {
    if (!t) return '';
    const [h, m] = t.split(':').map(Number);
    if (isNaN(h)) return t;
    return `${((h + 11) % 12) + 1}:${pad(m || 0)} ${h < 12 ? 'AM' : 'PM'}`;
  };
  const fmtSize = (b) => { b = Number(b) || 0; return b >= 1073741824 ? (b / 1073741824).toFixed(2) + ' GB' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; };
  const fmtDur = (ms) => { const s = Math.round((Number(ms) || 0) / 1000); return s ? `${Math.floor(s / 60)}:${pad(s % 60)}` : ''; };
  const kindOf = (f) => (f.mimeType || '').startsWith('video/') ? 'video' : (f.mimeType || '').startsWith('image/') ? 'image' : 'other';
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const safeName = (s) => String(s || '').replace(/[\\/:*?"<>|]+/g, ' ').trim();
  const folderName = (c) => [c.date, c.mr ? 'MR ' + c.mr : '', c.name, c.operation].map(safeName).filter(Boolean).join(' - ');
  let toastTimer;
  const toast = (t) => { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2800); };

  // ---------- state ----------
  let auth = store.get(LS.auth);            // { token, exp, email, name }
  let dbId = null, sheetGid = null, canEdit = false;
  let rows = store.get(LS.rows) || [];
  const filesCache = {};
  let current = null, tab = 'all', editingId = null;
  let viewerList = [], viewerIdx = 0;
  let tokenClient = null, pendingAuth = null, installPrompt = null;

  const config_ok = () => C.CLIENT_ID && !/PASTE/i.test(C.CLIENT_ID) && C.ROOT_FOLDER_ID && !/PASTE/i.test(C.ROOT_FOLDER_ID);
  const tokenValid = () => !!(auth && auth.token && auth.exp > Date.now());

  function showScreen(id) { for (const s of ['signin', 'home', 'case']) $('#' + s).hidden = s !== id; window.scrollTo(0, 0); }

  // ---------- Google sign-in ----------
  function waitForGis() {
    return new Promise((resolve, reject) => {
      let n = 0;
      const t = setInterval(() => {
        if (window.google && google.accounts && google.accounts.oauth2) { clearInterval(t); resolve(); }
        else if (++n > 150) { clearInterval(t); reject(new Error('Google sign-in could not load. Check your internet connection and reload.')); }
      }, 100);
    });
  }

  async function initAuth() {
    await waitForGis();
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: C.CLIENT_ID,
      scope: SCOPE,
      callback: (r) => {
        const p = pendingAuth; pendingAuth = null;
        if (!p) return;
        if (r.error) p.reject(new Error(r.error_description || r.error)); else p.resolve(r);
      },
      error_callback: (e) => {
        const p = pendingAuth; pendingAuth = null;
        if (p) p.reject(new Error(e && e.type === 'popup_closed' ? 'The sign-in window was closed.' : 'Sign-in failed. Please try again.'));
      }
    });
  }

  // Must be called directly from a button tap (browsers block pop-ups otherwise)
  function requestToken() {
    return new Promise((resolve, reject) => {
      if (!tokenClient) { reject(new Error('Sign-in is still loading. Try again in a second.')); return; }
      pendingAuth = { resolve, reject };
      const opts = { prompt: '' };
      if (auth && auth.email) opts.login_hint = auth.email;
      tokenClient.requestAccessToken(opts);
    }).then(async (r) => {
      if (!google.accounts.oauth2.hasGrantedAllScopes(r, DRIVE_SCOPE)) {
        throw new Error('Please allow access to Google Drive (tick the box on the Google screen) and try again.');
      }
      auth = Object.assign({}, auth, { token: r.access_token, exp: Date.now() + (Number(r.expires_in || 3600) - 60) * 1000 });
      const u = await api('https://www.googleapis.com/oauth2/v3/userinfo');
      auth.email = u.email; auth.name = u.name || u.email;
      store.set(LS.auth, auth);
      $('#reconnect').hidden = true;
      return auth;
    });
  }

  function needAuthError() {
    const e = new Error('Your session has expired. Tap "Reconnect" at the top.');
    e.needAuth = true;
    $('#reconnect').hidden = false;
    return e;
  }

  async function api(url, opts = {}) {
    if (!tokenValid()) throw needAuthError();
    const res = await fetch(url, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + auth.token }, opts.headers || {}) }));
    if (res.status === 401) { auth.exp = 0; store.set(LS.auth, auth); throw needAuthError(); }
    if (!res.ok) {
      let m = '';
      try { m = (await res.json()).error.message; } catch (e) { /* not json */ }
      const err = new Error(m || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    if (res.status === 204) return null;
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
  const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json; charset=UTF-8' }, body: JSON.stringify(body) });

  // ---------- Drive + Sheet database ----------
  async function checkRootAccess() {
    try {
      const f = await api(`${DRIVE}/files/${encodeURIComponent(C.ROOT_FOLDER_ID)}?fields=id,name,capabilities(canAddChildren)&supportsAllDrives=true`);
      canEdit = !!(f.capabilities && f.capabilities.canAddChildren);
    } catch (e) {
      if (e.status === 404 || e.status === 403) {
        throw new Error(`This account (${auth.email}) does not have access to the ENT OT Register folder. Ask the owner to share the folder with this email.`);
      }
      throw e;
    }
  }

  async function findDatabase() {
    const cached = store.get(LS.db);
    if (cached && cached.id && cached.root === C.ROOT_FOLDER_ID) { dbId = cached.id; sheetGid = cached.gid; return; }
    const q = `'${C.ROOT_FOLDER_ID}' in parents and name='${DB_NAME}' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`;
    const r = await api(`${DRIVE}/files?q=${encodeURIComponent(q)}&fields=files(id)&supportsAllDrives=true&includeItemsFromAllDrives=true`);
    if (r.files && r.files.length) {
      dbId = r.files[0].id;
    } else {
      if (!canEdit) throw new Error('The database has not been created yet. The owner needs to open the app once first.');
      const f = await api(`${DRIVE}/files?fields=id&supportsAllDrives=true`, json('POST', { name: DB_NAME, mimeType: 'application/vnd.google-apps.spreadsheet', parents: [C.ROOT_FOLDER_ID] }));
      dbId = f.id;
      await api(`${SHEETS}/${dbId}/values/A1:${LAST}1?valueInputOption=RAW`, json('PUT', { values: [HEAD] }));
    }
    const s = await api(`${SHEETS}/${dbId}?fields=sheets.properties(sheetId,index)`);
    sheetGid = s.sheets[0].properties.sheetId;
    store.set(LS.db, { id: dbId, gid: sheetGid, root: C.ROOT_FOLDER_ID });
  }

  async function loadRows() {
    const r = await api(`${SHEETS}/${dbId}/values/A2:${LAST}?majorDimension=ROWS`);
    rows = (r.values || []).map((v) => {
      const o = {};
      HEAD.forEach((k, i) => { o[k] = v[i] == null ? '' : String(v[i]); });
      return o;
    }).filter((o) => o.id);
    store.set(LS.rows, rows);
  }

  async function rowNumberOf(id) {
    const r = await api(`${SHEETS}/${dbId}/values/A:A`);
    const idx = (r.values || []).findIndex((v) => v[0] === id);
    if (idx < 1) throw new Error('This case was not found in the database. Tap Refresh.');
    return idx + 1;
  }

  async function syncAll() {
    $('#status').textContent = rows.length ? 'Updating…' : 'Loading cases…';
    try {
      await checkRootAccess();
      try {
        await findDatabase();
        await loadRows();
      } catch (e) {
        if (e.status === 404 && store.get(LS.db)) { store.del(LS.db); await findDatabase(); await loadRows(); } else throw e;
      }
      $('#status').textContent = '';
    } catch (e) {
      $('#status').textContent = e.needAuth ? '' : e.message;
      $('#status').className = 'msg error';
      return false;
    }
    $('#status').className = 'msg';
    renderHome();
    if (current) { const c = rows.find((r) => r.id === current.id); if (c) { current = c; renderCase(); } }
    return true;
  }

  // ---------- home screen ----------
  function filteredRows() {
    const q = $('#q').value.trim().toLowerCase();
    const op = $('#fOp').value, m = $('#fMonth').value;
    return rows
      .filter((r) => (!op || r.operation === op) && (!m || r.date.startsWith(m)) &&
        (!q || [r.mr, r.name, r.guardian, r.operation, r.surgeon, r.assistant, r.anaesthetist].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.time || '').localeCompare(a.time || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  function renderHome() {
    $('#who').textContent = auth && auth.email ? `${C.DEPARTMENT || ''} · ${canEdit ? 'Editor' : 'View only'}` : '';
    $('#btnMenu').textContent = auth && auth.name ? auth.name.trim()[0].toUpperCase() : '?';
    $('#fab').hidden = !canEdit;
    $('#stTotal').textContent = rows.length;
    $('#stMonth').textContent = rows.filter((r) => r.date.startsWith(today().slice(0, 7))).length;
    $('#stMedia').textContent = rows.reduce((n, r) => n + (Number(r.media) || 0), 0);

    const used = [...new Set(rows.map((r) => r.operation).filter(Boolean))].sort();
    const sel = $('#fOp'), keep = sel.value;
    sel.innerHTML = '<option value="">All operations</option>' + used.map((o) => `<option${o === keep ? ' selected' : ''}>${esc(o)}</option>`).join('');
    $('#dlOps').innerHTML = [...new Set([...OPS, ...used])].map((o) => `<option value="${esc(o)}">`).join('');
    const staff = [...new Set(rows.flatMap((r) => [r.surgeon, r.assistant, r.anaesthetist]).filter(Boolean))].sort();
    $('#dlStaff').innerHTML = staff.map((o) => `<option value="${esc(o)}">`).join('');

    const list = filteredRows();
    $('#count').textContent = rows.length ? `${list.length} of ${rows.length} cases` : '';
    if (!list.length) {
      $('#list').innerHTML = `<p class="empty">${rows.length ? 'No cases match your search.' : (canEdit ? 'No cases yet. Tap "+ New case" to add the first one.' : 'No cases yet.')}</p>`;
      return;
    }
    let html = '', last = null;
    for (const r of list) {
      if (r.date !== last) { last = r.date; html += `<h3 class="day">${esc(fmtDate(r.date, true) || 'No date')}</h3>`; }
      const meta = [r.mr ? 'MR ' + r.mr : '', r.guardian ? 'Father/Husband: ' + r.guardian : ''].filter(Boolean).join(' · ');
      const media = Number(r.media) || 0;
      const up = caseUploadPct(r.id);
      const upPill = up ? `<span class="pill up">${up.paused ? 'Upload paused' : 'Uploading ' + up.pct + '%'}</span>` : '';
      html += `<button class="card" data-open="${esc(r.id)}">
        <div class="card-top"><div><h3>${esc(r.name)}</h3>${meta ? `<p class="meta">${esc(meta)}</p>` : ''}</div><span class="tag">${esc(r.operation)}</span></div>
        <div class="pills">${r.time ? `<span class="pill">${esc(fmtTime(r.time))}</span>` : ''}${r.surgeon ? `<span class="pill">${esc(r.surgeon)}</span>` : ''}<span class="pill${media ? ' media' : ''}">${media} media</span>${upPill}${r.discharge ? `<span class="pill">Discharged ${esc(fmtDate(r.discharge))}</span>` : ''}</div>
      </button>`;
    }
    $('#list').innerHTML = html;
  }

  // ---------- case screen ----------
  function openCase(id, push = true) {
    const c = rows.find((r) => r.id === id);
    if (!c) { goHome(); return; }
    current = c; tab = 'all';
    if (push && location.hash !== '#/case/' + id) location.hash = '#/case/' + id;
    showScreen('case');
    renderCase();
    loadMedia(false);
  }

  function goHome() {
    current = null;
    showScreen('home');
    renderHome();
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  }

  function renderCase() {
    const c = current; if (!c) return;
    $('#cName').textContent = c.name;
    $('#cSub').textContent = [c.mr ? 'MR ' + c.mr : '', c.guardian ? 'Father/Husband: ' + c.guardian : ''].filter(Boolean).join(' · ');
    $('#cActions').hidden = !canEdit;
    $('#uploadBox').hidden = !canEdit;
    const items = [['Operation', c.operation], ['Date', fmtDate(c.date, true)], ['Time', fmtTime(c.time)], ['Surgeon', c.surgeon],
      ['Assistant', c.assistant], ['Anaesthetist', c.anaesthetist], ['Discharge date', fmtDate(c.discharge, true)], ['Added by', c.createdBy]];
    $('#cDetails').innerHTML = items.filter(([, v]) => v).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
    $('#driveApp').href = `https://drive.google.com/drive/folders/${encodeURIComponent(c.folderId)}`;
    drawQueue();
    renderMedia();
  }

  async function loadMedia(force) {
    const c = current; if (!c) return;
    if (filesCache[c.id] && !force) { renderMedia(); return; }
    $('#mStatus').textContent = 'Loading media…';
    try {
      const q = `'${c.folderId}' in parents and trashed=false`;
      const r = await api(`${DRIVE}/files?q=${encodeURIComponent(q)}&orderBy=createdTime&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name,mimeType,size,thumbnailLink,createdTime,videoMediaMetadata(durationMillis))`);
      filesCache[c.id] = r.files || [];
      $('#mStatus').textContent = '';
      if (canEdit && String(filesCache[c.id].length) !== String(c.media || '0')) updateMediaCount(c, filesCache[c.id].length);
    } catch (e) {
      $('#mStatus').textContent = e.needAuth ? '' : 'Could not load media: ' + e.message;
    }
    if (current && current.id === c.id) renderMedia();
  }

  async function updateMediaCount(c, n) {
    try {
      const rn = await rowNumberOf(c.id);
      await api(`${SHEETS}/${dbId}/values/${MEDIA_COL}${rn}?valueInputOption=RAW`, json('PUT', { values: [[String(n)]] }));
      c.media = String(n);
      store.set(LS.rows, rows);
    } catch (e) { /* not critical */ }
  }

  function renderMedia() {
    const c = current; if (!c) return;
    const all = filesCache[c.id] || [];
    const vids = all.filter((f) => kindOf(f) === 'video'), imgs = all.filter((f) => kindOf(f) === 'image');
    $('#tabs').innerHTML = [['all', 'All', all.length], ['video', 'Videos', vids.length], ['image', 'Photos', imgs.length]]
      .map(([k, l, n]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${l} (${n})</button>`).join('');
    viewerList = tab === 'all' ? all : tab === 'video' ? vids : imgs;
    if (!filesCache[c.id]) { $('#grid').innerHTML = ''; return; }
    if (!viewerList.length) { $('#grid').innerHTML = `<p class="empty" style="grid-column:1/-1">No ${tab === 'video' ? 'videos' : tab === 'image' ? 'photos' : 'media'} in this case yet.</p>`; return; }
    $('#grid').innerHTML = viewerList.map((f, i) => {
      const k = kindOf(f);
      const thumb = f.thumbnailLink ? `<img src="${esc(f.thumbnailLink)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '';
      const badge = k === 'video' ? `<span class="badge">▶ ${esc(fmtDur(f.videoMediaMetadata && f.videoMediaMetadata.durationMillis) || 'Video')}</span>` : '';
      return `<button class="tile" data-view="${i}"><span class="ph">${k === 'video' ? 'Video' : k === 'image' ? 'Photo' : 'File'}</span>${thumb}${badge}<span class="cap">${esc(f.name)}</span></button>`;
    }).join('');
    // hide broken thumbnails, keep the placeholder underneath
    $('#grid').querySelectorAll('img').forEach((img) => { img.onerror = () => img.remove(); });
  }

  // ---------- uploads: any size, resumable, continue after network loss ----------
  // Each file is sent to Google Drive in 16 MB pieces. If the internet drops, the screen turns off
  // or the app is closed, the upload stops at the last finished piece and continues from there.
  const CHUNK = 16 * 1024 * 1024;   // must be a multiple of 256 KB
  const PARALLEL = 2;               // files uploading at the same time
  const LS_UP = 'entot.uploads';
  let uploads = (store.get(LS_UP) || []).map((u) => Object.assign(u, {
    file: null, active: false,
    state: u.state === 'done' ? 'done' : 'paused',
    label: u.state === 'done' ? u.label : 'Paused — tap Continue'
  })).filter((u) => u.state !== 'done');
  let wakeLock = null, retryTimer = 0;
  const uploading = () => uploads.some((u) => u.active);

  function saveUploads() {
    store.set(LS_UP, uploads.filter((u) => u.state !== 'done').map((u) => ({
      key: u.key, caseId: u.caseId, folderId: u.folderId, name: u.name, size: u.size, type: u.type,
      lastModified: u.lastModified, sessionUrl: u.sessionUrl || '', offset: u.offset || 0, state: u.state, label: u.label
    })));
  }

  function caseUploadPct(caseId) {
    const list = uploads.filter((u) => u.caseId === caseId && u.state !== 'done');
    if (!list.length) return null;
    const total = list.reduce((n, u) => n + u.size, 0), sent = list.reduce((n, u) => n + (u.sent || u.offset || 0), 0);
    return { pct: total ? Math.floor((sent / total) * 100) : 0, paused: list.every((u) => u.state === 'paused' || u.state === 'error') };
  }

  // Only the uploads of the patient that is open are shown under that patient
  function drawQueue() {
    const box = $('#queue');
    if (!current) { box.innerHTML = ''; return; }
    const list = uploads.filter((u) => u.caseId === current.id);
    box.innerHTML = list.map((u) => {
      const pct = u.size ? Math.floor(((u.sent || u.offset || 0) / u.size) * 100) : 0;
      const cls = u.state === 'done' ? 'ok' : u.state === 'error' ? 'err' : '';
      const btn = u.state === 'paused' && !u.file ? `<button class="btn small ghost" data-resume="${esc(u.key)}">Continue</button>`
        : (u.state === 'error' ? `<button class="btn small ghost" data-retry="${esc(u.key)}">Retry</button>` : '');
      const cancel = u.state !== 'done' ? `<button class="link-btn" data-cancel="${esc(u.key)}">Cancel</button>` : '';
      return `<div class="q"><span class="name">${esc(u.name)} · ${esc(fmtSize(u.size))}</span><span class="st ${cls}">${esc(u.label)}</span>
        ${u.state !== 'done' ? `<span class="bar"><i style="width:${pct}%"></i></span>` : ''}
        ${btn || cancel ? `<span class="q-actions">${btn}${cancel}</span>` : ''}</div>`;
    }).join('');
  }
  let drawPending = false;
  function drawSoon() {           // keep the screen smooth while bytes are flowing
    if (drawPending) return;
    drawPending = true;
    requestAnimationFrame(() => { drawPending = false; drawQueue(); if (!$('#home').hidden) renderHome(); });
  }

  async function keepScreenOn() {
    try { if ('wakeLock' in navigator && !wakeLock && document.visibilityState === 'visible') { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (e) { /* not supported */ }
  }
  function letScreenOff() { try { if (wakeLock) wakeLock.release(); } catch (e) { /* ignore */ } wakeLock = null; }

  async function startSession(u) {
    if (!tokenValid()) throw needAuthError();
    const res = await fetch(`${UPLOAD}?uploadType=resumable&supportsAllDrives=true&fields=id,name,mimeType,size,thumbnailLink,createdTime,videoMediaMetadata(durationMillis)`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + auth.token, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': u.type, 'X-Upload-Content-Length': String(u.size) },
      body: JSON.stringify({ name: u.name, parents: [u.folderId] })
    });
    if (res.status === 401) throw needAuthError();
    if (!res.ok) { const e = new Error(`Could not start upload (${res.status})`); e.fatal = res.status < 500 && res.status !== 429; throw e; }
    const url = res.headers.get('Location');
    if (!url) throw new Error('Upload link missing');
    return url;
  }

  // Sends one piece. Resolves {status, range, body}. status 0 = network problem.
  function putChunk(u, start, end) {
    return new Promise((resolve) => {
      const x = new XMLHttpRequest();
      u.xhr = x;
      x.open('PUT', u.sessionUrl);
      if (tokenValid()) x.setRequestHeader('Authorization', 'Bearer ' + auth.token);
      if (end > start) x.setRequestHeader('Content-Range', `bytes ${start}-${end - 1}/${u.size}`);
      else x.setRequestHeader('Content-Range', `bytes */${u.size}`);
      let last = Date.now();
      const dog = setInterval(() => { if (Date.now() - last > 60000) { x._stalled = true; x.abort(); } }, 10000);   // no progress for 1 min -> retry
      const finish = (v) => { clearInterval(dog); u.xhr = null; resolve(v); };
      x.upload.onprogress = (e) => { last = Date.now(); u.sent = start + e.loaded; u.label = Math.floor((u.sent / u.size) * 100) + '%'; drawSoon(); };
      x.onload = () => finish({ status: x.status, range: x.getResponseHeader('Range'), body: x.responseText });
      x.onerror = x.ontimeout = () => finish({ status: 0 });
      x.onabort = () => finish({ status: x._stalled ? 0 : -1 });
      x.send(end > start ? u.file.slice(start, end) : null);
    });
  }

  // Ask Google how much it already has (used after a break)
  async function syncOffset(u) {
    const r = await putChunk(u, 0, 0);
    if (r.status === 308) { const m = r.range && r.range.match(/bytes=0-(\d+)/); u.offset = m ? Number(m[1]) + 1 : 0; return 'more'; }
    if (r.status === 200 || r.status === 201) { u.offset = u.size; return r.body; }
    if (r.status === 404 || r.status === 410) { u.sessionUrl = ''; u.offset = 0; return 'restart'; }
    if (r.status === 401) throw needAuthError();
    throw Object.assign(new Error('Network problem'), { retry: true });
  }

  async function runUpload(u) {
    u.active = true; u.state = 'uploading'; u.label = 'Starting…'; drawSoon();
    try {
      let done = null;
      if (u.sessionUrl) {
        u.label = 'Resuming…'; drawSoon();
        const s = await syncOffset(u);
        if (s !== 'more' && s !== 'restart') done = s;
        u.sent = u.offset;
      }
      if (!done && !u.sessionUrl) { u.sessionUrl = await startSession(u); u.offset = 0; }
      saveUploads();
      while (!done && u.offset < u.size) {
        const end = Math.min(u.offset + CHUNK, u.size);
        const r = await putChunk(u, u.offset, end);
        if (r.status === -1) return;                                   // cancelled
        if (r.status === 308) {
          const m = r.range && r.range.match(/bytes=0-(\d+)/);
          u.offset = m ? Number(m[1]) + 1 : end;
        } else if (r.status === 200 || r.status === 201) {
          done = r.body; u.offset = u.size;
        } else if (r.status === 404 || r.status === 410) {
          u.sessionUrl = ''; u.offset = 0; u.sessionUrl = await startSession(u);
        } else if (r.status === 401) {
          throw needAuthError();
        } else if (r.status === 0 || r.status === 429 || r.status >= 500) {
          throw Object.assign(new Error('Network problem'), { retry: true });
        } else {
          throw Object.assign(new Error(`Upload failed (${r.status})`), { fatal: true });
        }
        u.sent = u.offset;
        u.label = Math.floor((u.offset / u.size) * 100) + '%';
        u.tries = 0; u.retryAt = 0;
        saveUploads();
        drawSoon();
      }
      // finished
      let f = null; try { f = JSON.parse(done); } catch (e) { /* ignore */ }
      u.state = 'done'; u.label = '✓ Uploaded'; u.file = null; u.active = false;
      saveUploads();
      if (filesCache[u.caseId]) { if (f && f.id) filesCache[u.caseId].push(f); else delete filesCache[u.caseId]; }
      const c = rows.find((r) => r.id === u.caseId);
      if (c && filesCache[u.caseId]) updateMediaCount(c, filesCache[u.caseId].length).then(renderHome);
      if (current && current.id === u.caseId) { renderMedia(); if (!f) loadMedia(true); }
      toast(`Uploaded: ${u.name}`);
    } catch (e) {
      u.active = false;
      if (e.needAuth) { u.state = 'waiting'; u.label = 'Paused — tap Reconnect at the top'; }
      else if (e.fatal) { u.state = 'error'; u.label = e.message; }
      else {
        u.state = 'waiting';
        u.tries = (u.tries || 0) + 1;
        u.label = navigator.onLine === false ? 'Waiting for internet… will continue by itself' : 'Connection weak — retrying…';
        const wait = Math.min(30000, 2000 * 2 ** Math.min(u.tries, 4));
        u.retryAt = Date.now() + wait;
        clearTimeout(retryTimer); retryTimer = setTimeout(pumpUploads, wait + 50);
      }
      saveUploads();
    } finally {
      u.active = false;
      drawSoon();
      pumpUploads();
    }
  }

  function pumpUploads() {
    if (!tokenValid() && uploads.some((u) => u.state === 'waiting' && u.file)) { $('#reconnect').hidden = false; }
    const running = uploads.filter((u) => u.active).length;
    const now = Date.now();
    const ready = uploads.filter((u) => !u.active && u.state === 'waiting' && u.file && (!u.retryAt || u.retryAt <= now) && (tokenValid() || u.sessionUrl));
    for (let i = 0; i < Math.min(PARALLEL - running, ready.length); i++) runUpload(ready[i]);
    if (uploading()) keepScreenOn(); else letScreenOff();
  }

  function addFiles(fileList) {
    if (!current || !canEdit) return;
    const c = current;
    for (const file of fileList) {
      // A paused upload of the same file (same name + size) continues instead of starting again
      const old = uploads.find((u) => u.caseId === c.id && !u.file && u.state !== 'done' && u.name === file.name && u.size === file.size);
      if (old) { old.file = file; old.state = 'waiting'; old.label = 'Waiting…'; continue; }
      uploads.push({ key: newId(), caseId: c.id, folderId: c.folderId, file, name: file.name, size: file.size,
        type: file.type || 'application/octet-stream', lastModified: file.lastModified, sessionUrl: '', offset: 0,
        state: 'waiting', label: 'Waiting…', active: false });
    }
    saveUploads(); drawQueue(); pumpUploads();
  }

  // "Continue" on a paused upload after the app was closed: pick the same file again
  let resumeKey = null;
  function askForSameFile(key) {
    resumeKey = key;
    const u = uploads.find((x) => x.key === key);
    if (u) toast(`Select the same file again: ${u.name}`);
    $('#resumeInput').click();
  }
  function onResumePicked(file) {
    const u = uploads.find((x) => x.key === resumeKey);
    resumeKey = null;
    if (!u || !file) return;
    if (file.name !== u.name || file.size !== u.size) { toast(`That is a different file. Please choose "${u.name}".`); return; }
    u.file = file; u.state = 'waiting'; u.label = 'Waiting…';
    saveUploads(); drawQueue(); pumpUploads();
  }
  function cancelUpload(key) {
    const u = uploads.find((x) => x.key === key);
    if (!u) return;
    if (u.xhr) try { u.xhr.abort(); } catch (e) { /* ignore */ }
    uploads = uploads.filter((x) => x !== u);
    saveUploads(); drawQueue(); pumpUploads(); renderHome();
  }

  const retryNow = () => { clearTimeout(retryTimer); uploads.forEach((u) => { u.tries = 0; u.retryAt = 0; }); pumpUploads(); };
  window.addEventListener('online', retryNow);
  window.addEventListener('offline', () => { uploads.filter((u) => u.active || u.state === 'waiting').forEach((u) => { if (!u.active) u.label = 'Waiting for internet… will continue by itself'; }); drawSoon(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') retryNow(); });

  // ---------- media player (player.js) ----------
  const blobCache = new Map();
  async function downloadBlob(it, onProgress) {
    if (blobCache.has(it.id)) return blobCache.get(it.id);
    if (!tokenValid()) throw needAuthError();
    const res = await fetch(`${DRIVE}/files/${encodeURIComponent(it.id)}?alt=media&supportsAllDrives=true`, { headers: { Authorization: 'Bearer ' + auth.token } });
    if (res.status === 401) throw needAuthError();
    if (!res.ok) throw new Error(`Could not load this file (${res.status})`);
    const total = Number(res.headers.get('Content-Length')) || Number(it.size) || 0;
    let blob;
    if (res.body && total) {
      const reader = res.body.getReader();
      const chunks = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value); got += value.length;
        if (onProgress) onProgress(Math.min(99, Math.round((got / total) * 100)));
      }
      blob = new Blob(chunks, { type: res.headers.get('Content-Type') || '' });
    } else {
      blob = await res.blob();
    }
    const url = URL.createObjectURL(blob);
    blobCache.set(it.id, url);
    if (blobCache.size > 3) {             // keep phone memory low
      const [k, v] = blobCache.entries().next().value;
      URL.revokeObjectURL(v); blobCache.delete(k);
    }
    return url;
  }

  async function deleteFile(c, fileId) {
    await api(`${DRIVE}/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`, json('PATCH', { trashed: true }));
    filesCache[c.id] = (filesCache[c.id] || []).filter((x) => x.id !== fileId);
    if (current && current.id === c.id) renderMedia();
    updateMediaCount(c, filesCache[c.id].length).then(renderHome);
    toast('File deleted');
    return true;
  }

  function openViewer(i) {
    if (!window.Player) { toast('Player is still loading. Try again in a second.'); return; }
    const c = current; if (!c) return;
    window.Player.open({
      items: viewerList.map((f) => ({ id: f.id, name: f.name, kind: kindOf(f), size: f.size, thumb: f.thumbnailLink || '' })),
      index: i,
      canDelete: canEdit,
      // Video streams through sw.js so it starts playing quickly (no full download first)
      streamUrl: (it) => (navigator.serviceWorker && navigator.serviceWorker.controller && tokenValid())
        ? `__media/${encodeURIComponent(it.id)}?t=${encodeURIComponent(auth.token)}` : null,
      imageUrl: (it) => (it.thumb ? it.thumb.replace(/=s\d+(-c)?$/, '=s2000') : null),
      blobUrl: downloadBlob,
      driveUrl: (it) => `https://drive.google.com/file/d/${encodeURIComponent(it.id)}/view`,
      onDelete: (it) => deleteFile(c, it.id)
    });
  }

  // ---------- new / edit form ----------
  function openForm(id) {
    editingId = id || null;
    const c = id ? rows.find((r) => r.id === id) : null;
    $('#formTitle').textContent = c ? 'Edit case' : 'New case';
    const last = [...rows].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))[0] || {};
    for (const k of FIELDS) $('#f_' + k).value = c ? (c[k] || '') : '';
    if (!c) {
      $('#f_date').value = today();
      $('#f_time').value = nowTime();
      $('#f_surgeon').value = last.surgeon || '';
      $('#f_assistant').value = last.assistant || '';
      $('#f_anaesthetist').value = last.anaesthetist || '';
    }
    $('#formErr').textContent = '';
    $('#formOv').hidden = false;
    setTimeout(() => $('#f_mr').focus(), 60);
  }
  function closeForm() { $('#formOv').hidden = true; editingId = null; }

  async function saveForm(e) {
    e.preventDefault();
    const err = (t) => { $('#formErr').textContent = t; };
    const d = {};
    for (const k of FIELDS) d[k] = $('#f_' + k).value.trim();
    const missing = [['mr', 'MR number'], ['name', 'Patient name'], ['operation', 'Operation'], ['date', 'Date']].filter(([k]) => !d[k]).map(([, l]) => l);
    if (missing.length) return err('Please fill: ' + missing.join(', '));
    if (d.discharge && d.discharge < d.date) return err('Discharge date cannot be before the operation date.');
    const btn = $('#btnSave');
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const stamp = new Date().toISOString();
      if (editingId) {
        const old = rows.find((r) => r.id === editingId);
        const n = Object.assign({}, old, d, { updatedAt: stamp });
        const rn = await rowNumberOf(n.id);
        await api(`${SHEETS}/${dbId}/values/A${rn}:${LAST}${rn}?valueInputOption=RAW`, json('PUT', { values: [HEAD.map((k) => n[k] || '')] }));
        if (folderName(old) !== folderName(n)) {
          api(`${DRIVE}/files/${encodeURIComponent(n.folderId)}?supportsAllDrives=true`, json('PATCH', { name: folderName(n) })).catch(() => {});
        }
        rows[rows.indexOf(old)] = n;
        if (current && current.id === n.id) current = n;
      } else {
        const n = Object.assign({ id: newId() }, d, { media: '0', createdBy: auth.email, createdAt: stamp, updatedAt: stamp });
        const folder = await api(`${DRIVE}/files?fields=id&supportsAllDrives=true`, json('POST', { name: folderName(n), mimeType: 'application/vnd.google-apps.folder', parents: [C.ROOT_FOLDER_ID] }));
        n.folderId = folder.id;
        await api(`${SHEETS}/${dbId}/values/A1:${LAST}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, json('POST', { values: [HEAD.map((k) => n[k] || '')] }));
        rows.push(n);
        filesCache[n.id] = [];
        editingId = null;
        store.set(LS.rows, rows);
        closeForm();
        toast('Case saved');
        openCase(n.id);
        return;
      }
      store.set(LS.rows, rows);
      closeForm();
      toast('Changes saved');
      if (current) renderCase(); else renderHome();
    } catch (x) {
      err(x.needAuth ? 'Session expired. Tap "Reconnect" at the top, then Save again.' : 'Could not save: ' + x.message);
    } finally {
      btn.disabled = false; btn.textContent = 'Save';
    }
  }

  // ---------- delete ----------
  function confirmBox(title, text, okLabel) {
    return new Promise((resolve) => {
      $('#confirmTitle').textContent = title;
      $('#confirmText').textContent = text;
      $('#confirmYes').textContent = okLabel || 'Delete';
      $('#confirmOv').hidden = false;
      const done = (v) => { $('#confirmOv').hidden = true; $('#confirmYes').onclick = $('#confirmNo').onclick = null; resolve(v); };
      $('#confirmYes').onclick = () => done(true);
      $('#confirmNo').onclick = () => done(false);
    });
  }

  async function deleteCase() {
    const c = current; if (!c) return;
    const n = (filesCache[c.id] || []).length || Number(c.media) || 0;
    const ok = await confirmBox('Delete this case?', `${c.name} — ${c.operation} (${fmtDate(c.date)}). The record and its ${n} media file(s) will be moved to Google Drive Trash (recoverable for 30 days).`);
    if (!ok) return;
    try {
      await api(`${DRIVE}/files/${encodeURIComponent(c.folderId)}?supportsAllDrives=true`, json('PATCH', { trashed: true })).catch((e) => { if (e.needAuth) throw e; });
      const rn = await rowNumberOf(c.id);
      await api(`${SHEETS}/${dbId}:batchUpdate`, json('POST', { requests: [{ deleteDimension: { range: { sheetId: sheetGid, dimension: 'ROWS', startIndex: rn - 1, endIndex: rn } } }] }));
      rows = rows.filter((r) => r.id !== c.id);
      store.set(LS.rows, rows);
      toast('Case deleted');
      goHome();
    } catch (e) {
      toast(e.needAuth ? 'Session expired — tap Reconnect' : 'Could not delete: ' + e.message);
    }
  }

  // ---------- routing (phone back button) ----------
  function route() {
    const m = location.hash.match(/^#\/case\/([A-Za-z0-9]+)$/);
    $('#formOv').hidden = true; $('#confirmOv').hidden = true; $('#menuOv').hidden = true;
    if (m && rows.some((r) => r.id === m[1])) openCase(m[1], false);
    else if (!$('#home').hidden || !$('#case').hidden) { current = null; showScreen('home'); renderHome(); }
  }

  // ---------- start ----------
  async function startApp() {
    showScreen('home');
    renderHome();
    const ok = await syncAll();
    if (ok) route();
  }

  async function boot() {
    document.querySelectorAll('.app-name').forEach((el) => { el.textContent = C.APP_NAME || 'ENT OT Register'; });
    document.querySelectorAll('.dept-name').forEach((el) => { el.textContent = C.DEPARTMENT || ''; });
    // extra upload controls
    const ri = document.createElement('input');
    ri.type = 'file'; ri.id = 'resumeInput'; ri.hidden = true; ri.accept = 'video/*,image/*';
    ri.addEventListener('change', () => { onResumePicked(ri.files[0]); ri.value = ''; });
    document.body.appendChild(ri);
    const da = document.createElement('p');
    da.className = 'muted small';
    da.innerHTML = 'Very big video, or want it to keep uploading with the app closed? <a id="driveApp" target="_blank" rel="noopener">Upload with the Google Drive app</a> into this case folder.';
    $('#uploadBox').appendChild(da);
    const st = document.createElement('style');
    st.textContent = '.q-actions{grid-column:1/-1;display:flex;gap:8px;justify-content:flex-end;align-items:center}.pill.up{color:#d9483e;border-color:currentColor}#driveApp{color:var(--blue);font-weight:600}';
    document.head.appendChild(st);
    const ps = document.createElement('script');      // load the media player
    ps.src = 'player.js';
    document.head.appendChild(ps);
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      const hadController = !!navigator.serviceWorker.controller;
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {   // new version installed -> reload once
        if (hadController && !reloaded && !uploading()) { reloaded = true; location.reload(); }
      });
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }

    if (!config_ok()) {
      showScreen('signin');
      $('#btnSignIn').disabled = true;
      $('#signinMsg').textContent = 'Setup needed: open config.js and paste your Client ID and Folder ID.';
      $('#signinMsg').className = 'msg error';
      return;
    }
    initAuth().catch((e) => { $('#signinMsg').textContent = e.message; $('#signinMsg').className = 'msg error'; });
    if (tokenValid()) { startApp(); return; }
    showScreen('signin');
    if (auth && auth.email) $('#btnSignIn').textContent = 'Continue as ' + auth.email;
  }

  // ---------- events ----------
  $('#btnSignIn').addEventListener('click', async () => {
    $('#signinMsg').textContent = '';
    $('#btnSignIn').disabled = true;
    try { await requestToken(); await startApp(); }
    catch (e) { $('#signinMsg').textContent = e.message; $('#signinMsg').className = 'msg error'; }
    finally { $('#btnSignIn').disabled = false; }
  });
  $('#btnReconnect').addEventListener('click', async () => {
    try { await requestToken(); toast('Reconnected'); syncAll(); if (current) loadMedia(true); retryNow(); }
    catch (e) { toast(e.message); }
  });

  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-open],[data-tab],[data-view],[data-resume],[data-retry],[data-cancel]');
    if (!t) return;
    if (t.dataset.resume) askForSameFile(t.dataset.resume);
    else if (t.dataset.retry) { const u = uploads.find((x) => x.key === t.dataset.retry); if (u) { if (!u.file) askForSameFile(u.key); else { u.state = 'waiting'; u.tries = 0; u.retryAt = 0; u.label = 'Waiting…'; drawQueue(); pumpUploads(); } } }
    else if (t.dataset.cancel) cancelUpload(t.dataset.cancel);
    else if (t.dataset.open) openCase(t.dataset.open);
    else if (t.dataset.tab) { tab = t.dataset.tab; renderMedia(); }
    else if (t.dataset.view) openViewer(Number(t.dataset.view));
  });
  ['q', 'fOp', 'fMonth'].forEach((id) => $('#' + id).addEventListener('input', renderHome));
  $('#btnRefresh').addEventListener('click', () => syncAll());
  $('#fab').addEventListener('click', () => openForm());
  $('#btnBack').addEventListener('click', () => { if (history.length > 1 && location.hash) history.back(); else goHome(); });
  $('#btnEdit').addEventListener('click', () => openForm(current && current.id));
  $('#btnDelete').addEventListener('click', deleteCase);
  $('#btnReloadMedia').addEventListener('click', () => loadMedia(true));
  $('#btnUpload').addEventListener('click', () => $('#fileInput').click());
  $('#fileInput').addEventListener('change', (e) => { if (e.target.files.length) addFiles(e.target.files); e.target.value = ''; });
  const box = $('#uploadBox');
  box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('drag'); });
  box.addEventListener('dragleave', () => box.classList.remove('drag'));
  box.addEventListener('drop', (e) => { e.preventDefault(); box.classList.remove('drag'); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files); });

  $('#form').addEventListener('submit', saveForm);
  $('#btnCancel').addEventListener('click', closeForm);
  $('#formOv').addEventListener('click', (e) => { if (e.target.id === 'formOv') closeForm(); });

  $('#btnMenu').addEventListener('click', () => {
    $('#menuName').textContent = (auth && auth.name) || '';
    $('#menuEmail').textContent = (auth && auth.email) || '';
    $('#menuRole').textContent = canEdit ? 'Editor — can add, edit and delete' : 'View only';
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.navigator.standalone;
    $('#btnInstall').hidden = !installPrompt;
    $('#iosHint').hidden = !ios;
    $('#menuOv').hidden = false;
  });
  $('#btnCloseMenu').addEventListener('click', () => { $('#menuOv').hidden = true; });
  $('#menuOv').addEventListener('click', (e) => { if (e.target.id === 'menuOv') $('#menuOv').hidden = true; });
  $('#btnOpenDrive').addEventListener('click', () => { window.open(`https://drive.google.com/drive/folders/${encodeURIComponent(C.ROOT_FOLDER_ID)}`, '_blank', 'noopener'); });
  $('#btnInstall').addEventListener('click', async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    try { await installPrompt.userChoice; } catch (e) { /* ignore */ }
    installPrompt = null;
    $('#btnInstall').hidden = true;
  });
  $('#btnSignOut').addEventListener('click', () => {
    try { if (auth && auth.token && window.google) google.accounts.oauth2.revoke(auth.token, () => {}); } catch (e) { /* ignore */ }
    auth = null; rows = [];
    store.del(LS.auth); store.del(LS.rows); store.del(LS.db);
    $('#menuOv').hidden = true;
    $('#btnSignIn').textContent = 'Sign in with Google';
    showScreen('signin');
  });

  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; });
  window.addEventListener('hashchange', route);
  window.addEventListener('beforeunload', (e) => { if (uploading()) { e.preventDefault(); e.returnValue = ''; } });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeForm(); $('#menuOv').hidden = true; }
  });

  boot();
})();
