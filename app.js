'use strict';
/* Melodía Vacía — interfaz web (sin claves ni datos incluidos). Sin dependencias: todo el contenido dinámico se inserta con textContent. */

// ---------- Utilidades ----------
const $ = (s, r = document) => r.querySelector(s);

function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid.nodeType ? kid : document.createTextNode(kid));
  return n;
}

const fmt = (s) => {
  s = Math.max(0, Math.floor(Number(s) || 0));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};
const setFill = (input) => {
  const max = Number(input.max) || 100;
  input.style.setProperty('--fill', (Number(input.value) / max * 100) + '%');
};

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3500);
}

// ---------- Backend local (versión Android, sin servidor) ----------
// Favoritos, playlists y claves se guardan solo en este dispositivo (localStorage).
const LS = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('melodia:' + k)); return v == null ? d : v; } catch { return d; } },
  fails: 0, // guardados de datos del usuario que no se pudieron hacer
  // Devuelve true si se guardó. Si no cabe, libera las cachés (se pueden volver a pedir) y reintenta.
  set(k, v) {
    const key = 'melodia:' + k;
    const cache = k.startsWith('sc:') || k === 'lyricsCache';
    const write = () => { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch { return false; } };
    if (write()) return true;
    if (cache) return false; // una caché que no cabe no es un problema para el usuario
    try {
      for (const x of Object.keys(localStorage)) if (x.startsWith('melodia:sc:') || x === 'melodia:lyricsCache') localStorage.removeItem(x);
    } catch { /* ignorar */ }
    if (write()) return true;
    LS.fails++;
    // Con retardo, para que ningún mensaje de «guardado» tape este aviso.
    setTimeout(() => toast(STORAGE_FULL), 0);
    return false;
  },
};
const STORAGE_FULL = 'No se pudo guardar: el almacenamiento está lleno o bloqueado.';
// Para favoritos y playlists: si no se guarda, la acción falla en vez de aparentar que ha ido bien.
const mustSave = (k, v) => { if (!LS.set(k, v)) throw new Error(STORAGE_FULL); };
// Melodía Vacía: NO trae ninguna clave incluida.
// Cada usuario pega sus propias claves gratuitas en ⚙ Ajustes;
// se guardan solo en su dispositivo (localStorage) y nunca salen de ahí.
// Un campo vacío o con formato no válido cuenta como «sin clave».
const DEFAULT_KEYS = { jamendo: '', youtube: '' };
const isJamendoKey = (v) => /^\d{5,12}$/.test(v);
const isYoutubeKey = (v) => /^AIza[0-9A-Za-z_-]{35}$/.test(v);
const getKeys = () => {
  const saved = LS.get('keys', null) || {};
  const jamendo = typeof saved.jamendo === 'string' ? saved.jamendo.trim() : '';
  const youtube = typeof saved.youtube === 'string' ? saved.youtube.trim() : '';
  return {
    jamendo: isJamendoKey(jamendo) ? jamendo : DEFAULT_KEYS.jamendo,
    youtube: isYoutubeKey(youtube) ? youtube : DEFAULT_KEYS.youtube,
  };
};
const localUser = () => ({ id: 1, name: LS.get('profile', 'Mi biblioteca'), email: '' });
const apiCache = new Map();
async function cachedLocal(key, ttl, fn) {
  const hit = apiCache.get(key);
  if (hit && hit.exp > Date.now()) return hit.value;
  const value = await fn();
  if (apiCache.size > 300) apiCache.delete(apiCache.keys().next().value);
  apiCache.set(key, { value, exp: Date.now() + ttl });
  return value;
}
const cleanUrlL = (u, hosts) => {
  if (!u) return null;
  try { const x = new URL(String(u)); return x.protocol === 'https:' && hosts.some((h) => x.hostname === h || x.hostname.endsWith('.' + h)) ? x.href : null; }
  catch { return null; }
};
const decodeEnt = (s) => String(s).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
function mapJamendoL(r) {
  return {
    id: 'jamendo:' + r.id, source: 'jamendo', title: r.name, artist: r.artist_name, album: r.album_name || '',
    image: cleanUrlL(r.image || r.album_image, ['jamendo.com']), duration: Number(r.duration) || 0,
    audioUrl: cleanUrlL(r.audio, ['jamendo.com']),
    downloadAllowed: !!r.audiodownload_allowed,
    downloadUrl: r.audiodownload_allowed ? cleanUrlL(r.audiodownload, ['jamendo.com']) : null,
    license: cleanUrlL(r.license_ccurl, ['creativecommons.org']),
  };
}
async function jamendoTracksL(params) {
  const id = getKeys().jamendo.trim();
  if (!id) throw new Error('Falta tu clave de Jamendo. Añádela en ⚙ Ajustes (es gratuita).');
  const url = new URL('https://api.jamendo.com/v3.0/tracks/');
  const sp = { client_id: id, format: 'json', audioformat: 'mp32', audiodlformat: 'mp32', imagesize: 300, ...params };
  for (const [k, v] of Object.entries(sp)) url.searchParams.set(k, String(v));
  let r;
  try { r = await fetch(url); } catch { throw new Error('No se pudo conectar con Jamendo. Revisa tu conexión.'); }
  if (!r.ok) throw new Error('Jamendo respondió con error ' + r.status + '. Revisa tu clave en Ajustes.');
  const j = await r.json().catch(() => null);
  if (!j || !j.headers || j.headers.status !== 'success') throw new Error('Jamendo: ' + ((j && j.headers && j.headers.error_message) || 'respuesta no válida'));
  return j.results || [];
}
async function youtubeSearchL(query) {
  const key = getKeys().youtube.trim();
  if (!key) throw new Error('Falta tu clave de YouTube. Añádela en ⚙ Ajustes (es gratuita).');
  const url = new URL('https://www.googleapis.com/youtube/v3/search');
  const sp = { part: 'snippet', type: 'video', videoCategoryId: '10', videoEmbeddable: 'true', maxResults: 15, q: query, key };
  for (const [k, v] of Object.entries(sp)) url.searchParams.set(k, String(v));
  let r;
  try { r = await fetch(url); } catch { throw new Error('No se pudo conectar con YouTube. Revisa tu conexión.'); }
  const j = await r.json().catch(() => null);
  if (!r.ok) {
    const reason = j && j.error && j.error.errors && j.error.errors[0] && j.error.errors[0].reason;
    if (reason === 'quotaExceeded') throw new Error('Se agotó la cuota diaria de búsquedas de YouTube.');
    throw new Error('YouTube respondió con error ' + r.status + '. Revisa tu clave en Ajustes.');
  }
  return (j.items || []).filter((it) => it.id && it.id.videoId).map((it) => ({
    id: 'yt:' + it.id.videoId, source: 'youtube', videoId: it.id.videoId,
    title: decodeEnt(it.snippet.title), artist: decodeEnt(it.snippet.channelTitle),
    image: (it.snippet.thumbnails && (it.snippet.thumbnails.medium || it.snippet.thumbnails.default) || {}).url || null,
    duration: 0, downloadAllowed: false,
  }));
}
async function searchLocal(query, source) {
  const text = String(query || '').trim().slice(0, 100);
  if (!text) throw new Error('Escribe algo para buscar.');
  const jamendo = () => cachedLocal('j|' + text.toLowerCase(), 10 * 60e3, async () =>
    (await jamendoTracksL({ search: text, limit: 20, order: 'relevance' })).map(mapJamendoL).filter((t) => t.audioUrl));
  if (source === 'jamendo') return { source: 'jamendo', tracks: await jamendo() };
  // YouTube primero; Jamendo solo de respaldo (o con el botón «Buscar también en Jamendo»).
  let ytNote = null; let tracks = [];
  try { tracks = await cachedLocal('y|' + text.toLowerCase(), 10 * 60e3, () => youtubeSearchL(text)); }
  catch (e) { if (source === 'youtube') throw e; ytNote = e.message; }
  if (tracks.length || source === 'youtube') return { source: 'youtube', tracks, ytNote };
  try { return { source: 'jamendo', tracks: await jamendo(), fallback: true, ytNote }; }
  catch (e) { throw new Error(ytNote || e.message); }
}
const getFavs = () => LS.get('favorites', []);

const getPlaylists = () => LS.get('playlists', []);
const savePlaylists = (p) => mustSave('playlists', p);
const cleanNameL = (n) => { const s = String(n || '').trim().slice(0, 80); if (!s) throw new Error('Escribe un nombre para la playlist.'); return s; };

async function api(path, { method = 'GET', body } = {}) {
  const [pathname, qs] = path.split('?');
  const params = new URLSearchParams(qs || '');
  const seg = pathname.split('/').filter(Boolean).map(decodeURIComponent);
  if (pathname === '/config') { const k = getKeys(); return { jamendo: !!k.jamendo.trim(), youtube: !!k.youtube.trim() }; }
  if (pathname === '/me' || pathname === '/login' || pathname === '/register') return { user: localUser() };
  if (pathname === '/logout') return { ok: true };
  if (pathname === '/search') return searchLocal(params.get('q'), ['auto', 'jamendo', 'youtube'].includes(params.get('source')) ? params.get('source') : 'auto');
  if (pathname === '/featured') {
    if (!getKeys().jamendo.trim()) return { tracks: [], needsSetup: true };
    const tracks = await cachedLocal('featured', 30 * 60e3, async () =>
      (await jamendoTracksL({ limit: 24, order: 'popularity_week' })).map(mapJamendoL).filter((t) => t.audioUrl));
    return { tracks };
  }
  if (pathname === '/lyrics') {
    const m = String(params.get('id') || '').match(/^jamendo:(\d{1,12})$/);
    if (!m) return { lyrics: null };
    const lyrics = await cachedLocal('lyr|' + m[1], 24 * 3600e3, async () => {
      const [t] = await jamendoTracksL({ id: m[1], limit: 1, include: 'lyrics' });
      const text = t && typeof t.lyrics === 'string' ? t.lyrics : '';
      return text.replace(/\r\n?/g, '\n').trim().slice(0, 20000) || null;
    });
    return lyrics ? { lyrics, provider: 'Jamendo' } : { lyrics: null };
  }
  if (seg[0] === 'favorites') {
    if (method === 'GET') return { tracks: getFavs() };
    if (method === 'POST') {
      const favs = getFavs().filter((t) => t.id !== body.track.id);
      favs.unshift(body.track); mustSave('favorites', favs.slice(0, 2000));
      return { ok: true };
    }
    if (method === 'DELETE') { mustSave('favorites', getFavs().filter((t) => t.id !== seg[1])); return { ok: true }; }
  }
  if (seg[0] === 'playlists') {
    const pls = getPlaylists();
    if (seg.length === 1 && method === 'GET') return { playlists: pls.map((p) => ({ id: p.id, name: p.name, count: p.tracks.length })) };
    if (seg.length === 1 && method === 'POST') {
      if (pls.length >= 100) throw new Error('Límite de playlists alcanzado.');
      const p = { id: Date.now(), name: cleanNameL(body.name), tracks: [] };
      pls.unshift(p); savePlaylists(pls);
      return { playlist: { id: p.id, name: p.name, count: 0 } };
    }
    const p = pls.find((x) => String(x.id) === seg[1]);
    if (!p) throw new Error('Playlist no encontrada.');
    if (seg.length === 2 && method === 'GET') return { playlist: { id: p.id, name: p.name, tracks: p.tracks } };
    if (seg.length === 2 && method === 'PATCH') { p.name = cleanNameL(body.name); savePlaylists(pls); return { playlist: { id: p.id, name: p.name } }; }
    if (seg.length === 2 && method === 'DELETE') { savePlaylists(pls.filter((x) => x.id !== p.id)); return { ok: true }; }
    if (seg.length === 3 && seg[2] === 'tracks' && method === 'POST') {
      if (p.tracks.some((t) => t.id === body.track.id)) return { ok: true, added: false };
      if (p.tracks.length >= 500) throw new Error('La playlist está llena (500 pistas).');
      p.tracks.push(body.track); savePlaylists(pls);
      return { ok: true, added: true };
    }
    if (seg.length === 4 && seg[2] === 'tracks' && method === 'DELETE') {
      p.tracks = p.tracks.filter((t) => t.id !== seg[3]); savePlaylists(pls);
      return { ok: true };
    }
  }
  throw new Error('Ruta no disponible en la app.');
}

function modal(title, build) {
  const root = $('#modal-root');
  const prevFocus = document.activeElement;
  const bg = el('div', { class: 'modal-bg' });
  const box = el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, el('h3', {}, title));
  bg.append(box);
  const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); if (prevFocus && prevFocus.focus) prevFocus.focus(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  bg.addEventListener('mousedown', (e) => { if (e.target === bg) close(); });
  document.addEventListener('keydown', onKey);
  build(box, close);
  root.append(bg);
  const first = box.querySelector('input, button');
  if (first) first.focus();
  return close;
}

// ---------- Estado ----------
const state = {
  user: null,
  config: { jamendo: false, youtube: false },
  playlists: [],
  favorites: new Set(),
  search: { q: '', source: 'auto', data: null },
};
let viewToken = 0;

// ---------- Reproductor ----------
const audio = new Audio();
audio.preload = 'none';
const P = { queue: [], i: -1, playing: false, volume: 0.8, yt: null, ytLoading: null, ytTimer: null, seeking: false, errors: 0, ytMini: true,
  repeat: ['all', 'one'].includes(LS.get('repeat', 'off')) ? LS.get('repeat', 'off') : 'off',
  autoplay: LS.get('autoplay', false) === true, autoplayBusy: false, sleep: null };
const current = () => P.queue[P.i] || null;
const isYT = () => current() && current().source === 'youtube';
const currentPos = () => { try { return isYT() ? (P.yt && P.yt.getCurrentTime ? P.yt.getCurrentTime() : 0) : (audio.currentTime || 0); } catch { return 0; } };
function paintRepeat() {
  const b = $('#btn-repeat'); if (!b) return;
  b.textContent = P.repeat === 'one' ? '🔂' : '🔁';
  b.classList.toggle('on', P.repeat !== 'off');
  b.setAttribute('aria-pressed', String(P.repeat !== 'off'));
  b.title = P.repeat === 'one' ? 'Repetir esta canción' : P.repeat === 'all' ? 'Repetir la lista' : 'Repetir: no';
}
function cycleRepeat() {
  P.repeat = P.repeat === 'off' ? 'all' : P.repeat === 'all' ? 'one' : 'off';
  LS.set('repeat', P.repeat); paintRepeat();
  toast(P.repeat === 'one' ? 'Repetir esta canción' : P.repeat === 'all' ? 'Repetir la lista' : 'Repetir desactivado');
}
function restoreSleepVolume() {
  audio.volume = P.volume;
  if (P.yt && P.yt.setVolume) { try { P.yt.setVolume(P.volume * 100); } catch { /* ignorar */ } }
}
function clearSleep(silent = false) {
  if (P.sleep && P.sleep.timer) clearInterval(P.sleep.timer);
  const had = !!P.sleep; P.sleep = null; restoreSleepVolume(); paintSleep();
  if (had && !silent) toast('Temporizador de sueño cancelado');
}
function pauseForSleep() {
  clearSleep(true);
  if (isYT()) { if (P.yt && P.yt.pauseVideo) P.yt.pauseVideo(); }
  else audio.pause();
  setPlaying(false); toast('🌙 Temporizador de sueño: música pausada');
}
function setSleep(minutes) {
  clearSleep(true);
  if (minutes === 'end') { P.sleep = { endOfTrack: true, timer: null }; toast('🌙 Parará al acabar esta canción'); }
  else {
    P.sleep = { until: Date.now() + minutes * 60000, endOfTrack: false, timer: null };
    P.sleep.timer = setInterval(() => {
      if (!P.sleep || !P.sleep.until) return;
      const left = P.sleep.until - Date.now();
      if (left <= 0) { pauseForSleep(); return; }
      if (left < 10000) { // bajada suave en los últimos 10 segundos
        const f = Math.max(0, left / 10000);
        audio.volume = P.volume * f;
        if (P.yt && P.yt.setVolume) { try { P.yt.setVolume(P.volume * f * 100); } catch { /* ignorar */ } }
      }
    }, 500);
    toast(`🌙 Parará en ${minutes} minutos`);
  }
  paintSleep();
}
function sleepLabel() {
  if (!P.sleep) return '';
  if (P.sleep.endOfTrack) return 'al acabar la canción';
  return 'en ' + Math.max(1, Math.ceil((P.sleep.until - Date.now()) / 60000)) + ' min';
}
function paintSleep() {
  const b = $('#btn-sleep'); if (!b) return;
  b.classList.toggle('on', !!P.sleep);
  b.title = P.sleep ? 'Temporizador de sueño: para ' + sleepLabel() : 'Temporizador de sueño';
}
function openSleepModal() {
  modal('🌙 Temporizador de sueño', (box, close) => {
    const list = el('div', { class: 'pick' });
    if (P.sleep) list.append(el('p', { class: 'sub' }, 'Activo: para ' + sleepLabel() + '.'));
    for (const m of [15, 30, 45, 60]) list.append(el('button', { type: 'button', onclick: () => { setSleep(m); close(); } }, el('span', {}, `Parar en ${m} minutos`)));
    list.append(el('button', { type: 'button', onclick: () => { setSleep('end'); close(); } }, el('span', {}, 'Parar al acabar esta canción')));
    if (P.sleep) list.append(el('button', { type: 'button', onclick: () => { clearSleep(); close(); } }, el('span', {}, 'Cancelar temporizador')));
    const auto = el('input', { type: 'checkbox' }); auto.checked = P.autoplay;
    auto.addEventListener('change', () => { P.autoplay = auto.checked; LS.set('autoplay', P.autoplay); toast(P.autoplay ? 'Autoplay activado: al acabar seguirá con música parecida' : 'Autoplay desactivado'); });
    box.append(list,
      el('label', { class: 'check-row' }, auto, el('span', {}, 'Autoplay: al acabar la lista, seguir con radio parecida')),
      el('div', { class: 'modal-actions' }, el('button', { type: 'button', class: 'btn', onclick: close }, 'Cerrar')));
  });
}

try { const v = Number(localStorage.getItem('volume')); if (v >= 0 && v <= 1 && localStorage.getItem('volume') !== null) P.volume = v; } catch { /* sin almacenamiento */ }
audio.volume = P.volume;
$('#volume').value = Math.round(P.volume * 100);
setFill($('#volume'));

function setPlaying(b) {
  P.playing = b;
  $('#btn-play').textContent = b ? '⏸' : '▶';
  if ('mediaSession' in navigator) { try { navigator.mediaSession.playbackState = b ? 'playing' : 'paused'; } catch { /* ignorar */ } }
}

function updateNowPlaying() {
  const t = current();
  $('#np-title').textContent = t ? t.title : 'Nada en reproducción';
  $('#np-artist').textContent = t ? t.artist : '';
  const img = $('#np-cover');
  if (t && t.image) { img.src = t.image; img.hidden = false; } else { img.hidden = true; img.removeAttribute('src'); }
  document.title = t ? `${t.title} · Melodía` : 'Melodía';
  refreshNow();
  if ('mediaSession' in navigator && t) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title, artist: t.artist, album: t.album || '',
        artwork: t.image ? [{ src: t.image }] : [],
      });
    } catch { /* no soportado */ }
  }
}

function markCurrent() {
  const id = current() && current().id;
  document.querySelectorAll('.track').forEach((r) => r.classList.toggle('current', r.dataset.id === id));
}

function updateProgress(cur, dur) {
  if (P.seeking) return;
  const t = current();
  const live = !!(t && t.source === 'radio');
  if (!Number.isFinite(dur)) dur = 0;
  const seek = $('#seek');
  seek.value = dur > 0 ? Math.round(cur / dur * 1000) : 0;
  setFill(seek);
  $('#t-cur').textContent = live ? '' : fmt(cur);
  $('#t-dur').textContent = live ? 'En directo' : (dur > 0 ? fmt(dur) : '0:00');
  if (t && !live) {
    trackListening(t, cur);
    if (t.source === 'podcast') maybeSaveResume(t, cur, dur);
  }
}

function loadYT() {
  if (P.ytLoading) return P.ytLoading;
  P.ytLoading = new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => {
      P.yt = new YT.Player('yt-player', {
        width: 200, height: 200,
        playerVars: { playsinline: 1, rel: 0, origin: location.origin },
        events: {
          onReady: () => resolve(P.yt),
          onStateChange: (e) => {
            if (!isYT()) return;
            if (e.data === 1) { setPlaying(true); P.errors = 0; }
            else if (e.data === 2) setPlaying(false);
            else if (e.data === 0) next(false, true);
          },
          onError: () => {
            toast('Este vídeo no permite reproducirse fuera de YouTube. Paso al siguiente.');
            next(true);
          },
        },
      });
    };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { P.ytLoading = null; reject(new Error('YouTube no disponible')); };
    document.head.append(s);
  });
  return P.ytLoading;
}

function startPoll() {
  clearInterval(P.ytTimer);
  P.ytTimer = setInterval(() => {
    if (!isYT() || !P.yt || !P.yt.getCurrentTime) return;
    const vd = P.yt.getVideoData && P.yt.getVideoData();
    if (vd && vd.video_id && current() && vd.video_id !== current().videoId) return;
    updateProgress(P.yt.getCurrentTime(), P.yt.getDuration());
  }, 500);
}
function stopYT() {
  clearInterval(P.ytTimer);
  if (P.yt && P.yt.stopVideo) { try { P.yt.stopVideo(); } catch { /* ignorar */ } }
  $('#yt-panel').hidden = true;
}

async function playAt(i) {
  if (i < 0 || i >= P.queue.length) return;
  P.i = i;
  const t = current();
  P.countedId = null;
  updateNowPlaying(); markCurrent(); updateProgress(0, 0); refreshSpeedBtn();
  if (t.lazy) {
    try { await resolveLazy(t); }
    catch (e) { if (current() === t) { toast(e.message); if (e.skip) next(true); } return; }
    if (current() !== t) return;
    updateNowPlaying(); markCurrent();
  }
  const nx = P.queue[i + 1];
  if (nx && nx.lazy) setTimeout(() => resolveLazy(nx).catch(() => {}), 3000);
  if (t.source === 'youtube') {
    audio.pause(); audio.removeAttribute('src'); audio.load();
    $('#yt-panel').hidden = false;
    try {
      const yt = await loadYT();
      if (current() !== t) return;
      yt.loadVideoById(t.videoId);
      yt.setVolume(P.volume * 100);
      startPoll();
    } catch { toast('No se pudo cargar el reproductor de YouTube.'); }
  } else {
    stopYT();
    audio.src = t.audioUrl;
    audio.volume = P.volume;
    applySpeed(t); resumeIfNeeded(t);
    try { await audio.play(); } catch (e) { if (e.name !== 'AbortError' && e.name !== 'NotAllowedError') toast('No se pudo reproducir esta pista.'); }
  }
}

function playList(tracks, index = 0) {
  P.queue = tracks.slice(); P.errors = 0;
  playAt(index);
}

function restartCurrent() {
  P.countedId = null; seekTo(0); updateProgress(0, seekDur());
  if (isYT()) { if (P.yt && P.yt.playVideo) P.yt.playVideo(); }
  else audio.play().catch(() => {});
}
async function autoplayMore() {
  const t = current();
  if (!t || P.autoplayBusy || (t.source !== 'youtube' && t.source !== 'jamendo')) return false;
  P.autoplayBusy = true;
  try {
    const tracks = await fetchRadioTracks(t);
    const have = new Set(P.queue.map((x) => x.id));
    const fresh = tracks.filter((x) => !have.has(x.id)).slice(0, 20);
    if (!fresh.length) return false;
    const start = P.queue.length;
    P.queue.push(...fresh);
    toast('Autoplay: sigue con música parecida');
    playAt(start);
    return true;
  } catch { return false; }
  finally { P.autoplayBusy = false; }
}
function next(afterError = false, natural = false) {
  if (afterError && ++P.errors >= Math.min(P.queue.length, 5)) { toast('No se pudo reproducir ninguna de las siguientes pistas.'); setPlaying(false); return; }
  if (natural && P.sleep && P.sleep.endOfTrack) { clearSleep(true); setPlaying(false); stopYT(); toast('🌙 Temporizador de sueño: música pausada'); return; }
  if (natural && P.repeat === 'one' && current()) { restartCurrent(); return; }
  if (P.i + 1 < P.queue.length) { playAt(P.i + 1); return; }
  if (P.repeat === 'all' && P.queue.length) { playAt(0); return; }
  if (natural && P.autoplay && !afterError) {
    autoplayMore().then((ok) => { if (!ok) { setPlaying(false); stopYT(); } });
    return;
  }
  setPlaying(false); stopYT();
}
function prev() {
  const pos = currentPos();
  if (pos > 3) { seekTo(0); return; }
  if (P.i > 0) { playAt(P.i - 1); return; }
  if (P.repeat === 'all' && P.queue.length > 1) { playAt(P.queue.length - 1); return; }
  seekTo(0);
}
function seekTo(sec) {
  if (isYT()) { if (P.yt && P.yt.seekTo) P.yt.seekTo(sec, true); } else audio.currentTime = sec;
}
function togglePlay() {
  if (!current()) return;
  if (isYT()) {
    if (!P.yt || !P.yt.getPlayerState) return;
    if (P.yt.getPlayerState() === 1) P.yt.pauseVideo(); else P.yt.playVideo();
  } else if (audio.paused) audio.play().catch(() => {}); else audio.pause();
}

audio.addEventListener('play', () => { if (!isYT()) setPlaying(true); });
audio.addEventListener('playing', () => { P.errors = 0; });
audio.addEventListener('pause', () => { if (!isYT()) setPlaying(false); });
audio.addEventListener('ended', () => { if (!isYT()) next(false, true); });
audio.addEventListener('timeupdate', () => { if (!isYT()) updateProgress(audio.currentTime, audio.duration); });
audio.addEventListener('error', () => {
  if (isYT() || !audio.getAttribute('src')) return;
  toast('Esta pista no se puede reproducir. Paso a la siguiente.');
  next(true);
});

$('#btn-play').addEventListener('click', togglePlay);
$('#btn-next').addEventListener('click', () => next());
$('#btn-prev').addEventListener('click', prev);
$('#btn-repeat').addEventListener('click', cycleRepeat);
$('#btn-queue').addEventListener('click', () => { if (current()) toggleNow('queue'); else toast('Reproduce una canción primero.'); });
$('#btn-sleep').addEventListener('click', openSleepModal);
paintRepeat(); paintSleep();
const seekEl = $('#seek');
const seekDur = () => {
  const d = isYT() ? (P.yt && P.yt.getDuration ? P.yt.getDuration() : 0) : audio.duration;
  return Number.isFinite(d) && d > 0 ? d : 0;
};
const endSeek = () => { P.seeking = false; seekEl.classList.remove('dragging'); };
seekEl.addEventListener('pointerdown', () => { P.seeking = true; seekEl.classList.add('dragging'); });
seekEl.addEventListener('input', () => {
  setFill(seekEl);
  const dur = seekDur();
  if (dur > 0) $('#t-cur').textContent = fmt(Number(seekEl.value) / 1000 * dur); // el tiempo sigue al dedo
});
seekEl.addEventListener('change', () => {
  const dur = seekDur();
  if (dur > 0) seekTo(Number(seekEl.value) / 1000 * dur);
  endSeek();
});
// Si Android cancela el gesto o se suelta sin cambiar el valor, la barra vuelve a avanzar sola
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) seekEl.addEventListener(ev, () => setTimeout(endSeek, 60));
const volEl = $('#volume');
volEl.addEventListener('input', () => {
  P.volume = Number(volEl.value) / 100;
  audio.volume = P.volume;
  if (P.yt && P.yt.setVolume) P.yt.setVolume(P.volume * 100);
  setFill(volEl);
  try { localStorage.setItem('volume', String(P.volume)); } catch { /* ignorar */ }
});
document.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || e.target.closest('input, textarea, select, button, a')) return;
  e.preventDefault(); togglePlay();
});
if ('mediaSession' in navigator) {
  const h = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch { /* ignorar */ } };
  h('play', () => { if (!P.playing) togglePlay(); });
  h('pause', () => { if (P.playing) togglePlay(); });
  h('previoustrack', prev);
  h('nexttrack', () => next());
  h('stop', () => { if (P.playing) togglePlay(); });
  h('seekbackward', (d) => seekTo(Math.max(0, (isYT() ? (P.yt && P.yt.getCurrentTime ? P.yt.getCurrentTime() : 0) : audio.currentTime) - ((d && d.seekOffset) || 10))));
  h('seekforward', (d) => seekTo((isYT() ? (P.yt && P.yt.getCurrentTime ? P.yt.getCurrentTime() : 0) : audio.currentTime) + ((d && d.seekOffset) || 10)));
}
// Teclas multimedia (mando del volante / manos libres Bluetooth) cuando el sistema las entrega como teclas.
document.addEventListener('keydown', (e) => {
  const k = e.key;
  if (k === 'MediaTrackNext') { e.preventDefault(); next(); }
  else if (k === 'MediaTrackPrevious') { e.preventDefault(); prev(); }
  else if (k === 'MediaPlayPause') { e.preventDefault(); togglePlay(); }
  else if (k === 'MediaPlay') { e.preventDefault(); if (!P.playing) togglePlay(); }
  else if (k === 'MediaPause') { e.preventDefault(); if (P.playing) togglePlay(); }
});

// ---------- Letras ----------
// Solo hay letras de las pistas de Jamendo (las publica el propio artista). Sin letra sincronizada.
let lyricsToken = 0;
async function loadLyrics() {
  const t = current();
  const token = ++lyricsToken;
  const body = $('#lyrics-body');
  $('#lyrics-title').textContent = t ? t.title : '';
  $('#lyrics-artist').textContent = t ? t.artist : '';
  $('#lyrics-foot').textContent = '';
  body.classList.add('dim');
  if (!t) { body.textContent = 'Reproduce una canción para ver su letra.'; return; }
  if (t.source !== 'jamendo') { body.textContent = 'Las letras solo están disponibles para las canciones de Jamendo. Las de YouTube no incluyen letra en esta app.'; return; }
  body.textContent = 'Buscando la letra…';
  try {
    const r = await api('/lyrics?id=' + encodeURIComponent(t.id));
    if (token !== lyricsToken) return;
    if (r.lyrics) {
      body.classList.remove('dim');
      body.textContent = r.lyrics;
      body.scrollTop = 0;
      $('#lyrics-foot').textContent = 'Letra publicada por el artista en Jamendo.';
    } else body.textContent = 'El artista no ha publicado la letra de esta canción.';
  } catch (e) { if (token === lyricsToken) body.textContent = e.message; }
}
function toggleLyrics(force) {
  const panel = $('#lyrics');
  const show = force === undefined ? panel.hidden : force;
  panel.hidden = !show;
  $('#btn-lyrics').setAttribute('aria-pressed', String(show));
  if (show) { loadLyrics(); $('#lyrics-close').focus(); }
}
$('#btn-lyrics').addEventListener('click', () => toggleNow('lyrics'));
$('#lyrics-close').addEventListener('click', () => toggleLyrics(false));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#lyrics').hidden && !$('#modal-root').children.length) toggleLyrics(false);
});

// ---------- Cuentas ----------
function openAuth() { location.hash = '#/settings'; }
async function logout() { location.hash = '#/settings'; }

async function loadUserData() {
  const [pl, fav] = await Promise.all([api('/playlists'), api('/favorites')]);
  state.playlists = pl.playlists;
  state.favorites = new Set(fav.tracks.map((t) => t.id));
}

const requireLogin = () => true; // Sin cuentas: todo se guarda en el dispositivo.

// ---------- Acciones sobre pistas ----------
async function toggleFav(t, btn) {
  if (!requireLogin()) return;
  const on = state.favorites.has(t.id);
  try {
    if (on) await api('/favorites/' + encodeURIComponent(t.id), { method: 'DELETE' });
    else await api('/favorites', { method: 'POST', body: { track: t } });
    if (on) state.favorites.delete(t.id); else state.favorites.add(t.id);
    btn.textContent = on ? '♡' : '♥';
    btn.classList.toggle('on', !on);
    if (routeName() === 'library') renderRoute();
  } catch (e) { toast(e.message); }
}

function queueAdd(t, playNext) {
  if (!P.queue.length || P.i < 0) { playList([t], 0); toast('Reproduciendo «' + t.title + '»'); return; }
  if (playNext) P.queue.splice(P.i + 1, 0, t); else P.queue.push(t);
  toast(playNext ? 'Sonará a continuación' : 'Añadida a la cola');
  if (nowOpen() && N.tab === 'queue') renderTab();
}
function openTrackMenu(t) {
  modal(t.title, (box, close) => {
    const list = el('div', { class: 'pick' });
    const item = (label, fn) => list.append(el('button', { type: 'button', onclick: async () => { close(); if (await ensureResolved(t)) fn(); } }, el('span', {}, label)));
    item('⏭ Reproducir a continuación', () => queueAdd(t, true));
    item('☰ Añadir a la cola', () => queueAdd(t, false));
    item('＋ Añadir a una playlist', () => openPicker(t));
    box.append(el('p', { class: 'sub' }, t.artist), list,
      el('div', { class: 'modal-actions' }, el('button', { type: 'button', class: 'btn', onclick: close }, 'Cancelar')));
  });
}
function openPicker(t) {
  if (!requireLogin()) return;
  modal('Añadir a una playlist', (box, close) => {
    const list = el('div', { class: 'pick' });
    const add = async (id) => {
      try {
        const r = await api(`/playlists/${id}/tracks`, { method: 'POST', body: { track: t } });
        toast(r.added ? 'Añadida a la playlist' : 'Ya estaba en esa playlist');
        close(); await refreshPlaylists();
        if (routeName() === 'playlist') renderRoute();
      } catch (e) { toast(e.message); }
    };
    if (!state.playlists.length) list.append(el('div', { class: 'empty' }, 'Todavía no tienes playlists. Crea la primera:'));
    for (const p of state.playlists) list.append(el('button', { type: 'button', onclick: () => add(p.id) }, el('span', {}, p.name), el('span', { class: 'sub' }, String(p.count))));
    const nameIn = el('input', { type: 'text', maxlength: 80, placeholder: 'Nueva playlist', 'aria-label': 'Nombre de la nueva playlist' });
    const form = el('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        if (!nameIn.value.trim()) return;
        try { const { playlist } = await api('/playlists', { method: 'POST', body: { name: nameIn.value } }); await add(playlist.id); }
        catch (ex) { toast(ex.message); }
      },
    }, el('div', { class: 'field' }, nameIn), el('div', { class: 'modal-actions' },
      el('button', { type: 'button', class: 'btn', onclick: close }, 'Cancelar'),
      el('button', { type: 'submit', class: 'btn primary' }, 'Crear y añadir')));
    box.append(list, form);
  });
}

async function download(t, btn) {
  btn.disabled = true; toast('Preparando la descarga…');
  try {
    let url = t.downloadUrl || null;
    if (!url) {
      const m = String(t.id).match(/^jamendo:(\d{1,12})$/);
      if (!m) throw new Error('Solo se pueden descargar pistas de Jamendo.');
      const [r] = await jamendoTracksL({ id: m[1], limit: 1 });
      if (!r || !r.audiodownload_allowed || !r.audiodownload) throw new Error('El artista no permite descargar esta pista.');
      url = cleanUrlL(r.audiodownload, ['jamendo.com']);
      if (!url) throw new Error('URL de descarga no válida.');
    }
    const filename = `${t.artist} - ${t.title}.mp3`.replace(/[\\/:*?"<>|]/g, '');
    if (window.MelodiaAndroid && MelodiaAndroid.download) {
      MelodiaAndroid.download(url, filename);
      toast('Descargando… mira la barra de notificaciones.');
    } else {
      const a = el('a', { href: url, download: filename, target: '_blank', rel: 'noopener' });
      document.body.append(a); a.click(); a.remove();
      toast('Descarga iniciada');
    }
  } catch (e) { toast(e.message); } finally { btn.disabled = false; }
}

function trackRow(t, i, all, onRemove) {
  const favOn = state.favorites.has(t.id);
  const fav = el('button', { class: 'icon-btn' + (favOn ? ' on' : ''), title: 'Favorito', 'aria-label': 'Favorito' }, favOn ? '♥' : '♡');
  fav.addEventListener('click', async (e) => { e.stopPropagation(); if (await ensureResolved(t)) toggleFav(t, fav); });
  const add = el('button', { class: 'icon-btn', title: 'Añadir a playlist', 'aria-label': 'Añadir a playlist' }, '＋');
  add.addEventListener('click', async (e) => { e.stopPropagation(); if (await ensureResolved(t)) openPicker(t); });
  const menu = el('button', { class: 'icon-btn', title: 'Más opciones: cola y playlists', 'aria-label': 'Más opciones' }, '⋯');
  menu.addEventListener('click', (e) => { e.stopPropagation(); openTrackMenu(t); });
  const actions = el('div', { class: 't-actions' });
  if (t.license && t.license.startsWith('https://')) {
    actions.append(el('a', { class: 'icon-btn', href: t.license, target: '_blank', rel: 'noopener noreferrer', title: 'Licencia Creative Commons', onclick: (e) => e.stopPropagation() }, 'CC'));
  }
  if (t.downloadAllowed) {
    const dl = el('button', { class: 'icon-btn', title: 'Descargar (permitido por el artista)', 'aria-label': 'Descargar' }, '⭳');
    dl.addEventListener('click', (e) => { e.stopPropagation(); download(t, dl); });
    actions.append(dl);
  }
  actions.append(fav, add, menu);
  if (onRemove) {
    const rm = el('button', { class: 'icon-btn', title: 'Quitar de la playlist', 'aria-label': 'Quitar de la playlist' }, '✕');
    rm.addEventListener('click', (e) => { e.stopPropagation(); onRemove(t); });
    actions.append(rm);
  }
  const cover = t.image ? el('img', { class: 't-cover', src: t.image, alt: '', loading: 'lazy' }) : el('div', { class: 't-cover' });
  const row = el('div', { class: 'track' + (current() && current().id === t.id ? ' current' : ''), 'data-id': t.id, tabindex: '0', role: 'button', 'aria-label': `Reproducir ${t.title} de ${t.artist}` },
    el('div', { class: 't-num' }, String(i + 1)),
    cover,
    el('div', { class: 't-info' }, el('div', { class: 't-title' }, t.title), el('div', { class: 't-artist' }, t.artist + (t.note ? ' · ' + t.note : ''))),
    el('span', { class: 'badge ' + srcClass(t.source) }, srcLabel(t.source)),
    actions);
  if (t.duration) actions.prepend(el('span', { class: 't-dur' }, fmt(t.duration)));
  row.addEventListener('click', () => playList(all, i));
  row.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === row) playList(all, i); });
  return row;
}

function trackList(tracks, onRemove) {
  const box = el('div', { class: 'tracks' });
  tracks.forEach((t, i) => box.append(trackRow(t, i, tracks, onRemove)));
  return box;
}

// ---------- Vistas ----------
function setupNotice() {
  const missing = [];
  if (!state.config.jamendo) missing.push('Jamendo');
  if (!state.config.youtube) missing.push('YouTube');
  if (!missing.length) return null;
  return el('div', { class: 'notice warn' },
    'Para buscar música faltan tus claves gratuitas de ' + missing.join(' y ') + '. ',
    el('a', { href: '#/settings' }, 'Añádelas en ⚙ Ajustes'), ' (se guardan solo en tu móvil).');
}

function loginPrompt(what) {
  return el('div', {},
    el('h1', {}, what), el('p', { class: 'sub' }, 'Necesitas una cuenta para usar esta sección.'),
    el('button', { class: 'btn primary', onclick: () => openAuth('login') }, 'Iniciar sesión'), ' ',
    el('button', { class: 'btn', onclick: () => openAuth('register') }, 'Crear cuenta'));
}

function renderHistory() {
  ++viewToken;
  const main = $('#main');
  const hist = LS.get('history', []).filter((h) => h && h.track);
  const topTracks = Object.values(LS.get('trackPlays', {})).filter((e) => e && e.track)
    .sort((a, b) => b.n - a.n || b.t - a.t).slice(0, 20);
  const topArtists = Object.values(LS.get('plays', {})).filter((e) => e && e.name)
    .sort((a, b) => b.n - a.n).slice(0, 10);
  const clear = el('button', { class: 'btn danger', onclick: () => {
    LS.set('history', []); LS.set('trackPlays', {}); LS.set('plays', {}); renderHistory(); toast('Historial borrado');
  } }, 'Borrar historial');
  const parts = [el('h1', {}, 'Historial'),
    el('p', { class: 'sub' }, 'Lo que has escuchado en este móvil. Se guarda solo aquí.')];
  if (!hist.length && !topTracks.length) {
    parts.push(el('div', { class: 'empty' }, 'Todavía no hay escuchas. Reproduce una canción y aparecerá aquí.'));
  } else {
    if (topTracks.length) {
      const tracks = topTracks.map((e) => e.track);
      parts.push(el('h2', {}, 'Lo más escuchado'),
        el('div', { class: 'pl-actions' }, el('button', { class: 'btn primary', onclick: () => playList(tracks, 0) }, '▶ Reproducir todo')),
        trackList(tracks));
      const counts = el('p', { class: 'sub' }, topTracks.slice(0, 5).map((e) => `${e.track.title}: ${e.n} ${e.n === 1 ? 'vez' : 'veces'}`).join(' · '));
      parts.push(counts);
    }
    if (topArtists.length) parts.push(el('h2', {}, 'Artistas más escuchados'),
      el('p', { class: 'sub' }, topArtists.map((e) => `${e.name} (${e.n})`).join(' · ')));
    if (hist.length) {
      const tracks = hist.map((h) => h.track);
      parts.push(el('h2', {}, 'Últimas escuchadas'), trackList(tracks));
    }
    parts.push(el('div', { class: 'modal-actions settings-actions' }, clear));
  }
  main.replaceChildren(...parts);
}
async function renderLibrary() {
  const token = ++viewToken;
  const main = $('#main');
  main.replaceChildren(el('h1', {}, 'Tus favoritos'), el('div', { class: 'empty' }, 'Cargando…'));
  try {
    const { tracks } = await api('/favorites');
    if (token !== viewToken) return;
    state.favorites = new Set(tracks.map((t) => t.id));
    main.replaceChildren(
      el('div', { class: 'pl-head' }, el('div', {}, el('h1', {}, 'Tus favoritos'), el('p', { class: 'sub' }, `${tracks.length} canciones`)),
        tracks.length ? el('div', { class: 'pl-actions' }, el('button', { class: 'btn primary', onclick: () => playList(tracks, 0) }, '▶ Reproducir todo'), el('button', { class: 'btn', onclick: () => playShuffled(tracks) }, '🔀 Aleatorio')) : null),
      tracks.length ? trackList(tracks) : el('div', { class: 'empty' }, 'Aún no tienes favoritos. Pulsa ♡ en cualquier canción.'));
  } catch (e) { if (token === viewToken) main.replaceChildren(el('div', { class: 'notice warn' }, e.message)); }
}

async function renderPlaylist() {
  const token = ++viewToken;
  const main = $('#main');
  const id = Number(location.hash.split('/')[2]);
  main.replaceChildren(el('div', { class: 'empty' }, 'Cargando…'));
  try {
    const { playlist } = await api('/playlists/' + id);
    if (token !== viewToken) return;
    const tracks = playlist.tracks;
    const onRemove = async (t) => {
      try { await api(`/playlists/${id}/tracks/${encodeURIComponent(t.id)}`, { method: 'DELETE' }); await refreshPlaylists(); renderRoute(); }
      catch (e) { toast(e.message); }
    };
    main.replaceChildren(
      el('div', { class: 'pl-head' },
        el('div', {}, el('h1', {}, playlist.name), el('p', { class: 'sub' }, `${tracks.length} canciones`)),
        el('div', { class: 'pl-actions' },
          tracks.length ? el('button', { class: 'btn primary', onclick: () => playList(tracks, 0) }, '▶ Reproducir') : null,
          tracks.length ? el('button', { class: 'btn', onclick: () => playShuffled(tracks) }, '🔀 Aleatorio') : null,
          tracks.length ? el('button', { class: 'btn', onclick: () => sharePlaylist(playlist) }, 'Compartir') : null,
          el('button', { class: 'btn', onclick: () => renamePlaylist(playlist) }, 'Renombrar'),
          el('button', { class: 'btn danger', onclick: () => deletePlaylist(playlist) }, 'Eliminar'))),
      tracks.length ? trackList(tracks, onRemove) : el('div', { class: 'empty' }, 'Esta playlist está vacía. Usa ＋ en cualquier canción para añadirla.'));
  } catch (e) { if (token === viewToken) main.replaceChildren(el('div', { class: 'notice warn' }, e.message)); }
}

function renamePlaylist(p) {
  modal('Renombrar playlist', (box, close) => {
    const input = el('input', { type: 'text', maxlength: 80, value: p.name, 'aria-label': 'Nombre' });
    box.append(el('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        try { await api('/playlists/' + p.id, { method: 'PATCH', body: { name: input.value } }); close(); await refreshPlaylists(); renderRoute(); }
        catch (ex) { toast(ex.message); }
      },
    }, el('div', { class: 'field' }, input), el('div', { class: 'modal-actions' },
      el('button', { type: 'button', class: 'btn', onclick: close }, 'Cancelar'),
      el('button', { type: 'submit', class: 'btn primary' }, 'Guardar'))));
  });
}

function deletePlaylist(p) {
  modal('¿Eliminar playlist?', (box, close) => {
    box.append(el('p', { class: 'sub' }, `Se eliminará «${p.name}». Las canciones no se borran de ningún otro sitio.`),
      el('div', { class: 'modal-actions' },
        el('button', { class: 'btn', onclick: close }, 'Cancelar'),
        el('button', { class: 'btn danger', onclick: async () => {
          try { await api('/playlists/' + p.id, { method: 'DELETE' }); close(); await refreshPlaylists(); location.hash = '#/'; }
          catch (e) { toast(e.message); }
        } }, 'Eliminar')));
  });
}

function newPlaylist() {
  if (!requireLogin()) return;
  modal('Nueva playlist', (box, close) => {
    const input = el('input', { type: 'text', maxlength: 80, placeholder: 'Nombre', 'aria-label': 'Nombre de la playlist' });
    box.append(el('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        try {
          const { playlist } = await api('/playlists', { method: 'POST', body: { name: input.value } });
          close(); await refreshPlaylists(); location.hash = '#/playlist/' + playlist.id;
        } catch (ex) { toast(ex.message); }
      },
    }, el('div', { class: 'field' }, input), el('div', { class: 'modal-actions' },
      el('button', { type: 'button', class: 'btn', onclick: close }, 'Cancelar'),
      el('button', { type: 'submit', class: 'btn primary' }, 'Crear'))));
  });
}

async function refreshPlaylists() {
  try { state.playlists = (await api('/playlists')).playlists; } catch { /* ignorar */ }
  renderSidebar();
}

function renderSidebar() {
  const active = routeName();
  const act = active === 'podcast' ? 'podcasts' : active;
  const mine = ['library', 'history', 'playlist'].includes(act);
  document.body.dataset.route = mine ? 'mine' : act;
  document.querySelectorAll('.nav a, .subnav a').forEach((a) => a.classList.toggle('active', a.dataset.route === act));
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.route === (mine ? 'library' : act)));
  const box = $('#side-playlists');
  box.replaceChildren();
  if (!state.playlists.length) box.append(el('div', { class: 'side-empty' }, 'Aún no tienes playlists.'));
  const currentId = active === 'playlist' ? Number(location.hash.split('/')[2]) : null;
  for (const p of state.playlists) {
    box.append(el('a', { href: '#/playlist/' + p.id, class: p.id === currentId ? 'active' : '' }, el('span', {}, p.name), el('span', {}, String(p.count))));
  }
  const u = $('#side-user');
  u.replaceChildren(
    el('div', { class: 'who' }, state.user ? state.user.name : 'Mi biblioteca'),
    el('button', { class: 'btn small rec-btn', onclick: () => { location.hash = '#/reconocer'; } }, RECO[appLang()].btn),
    el('button', { class: 'btn small', title: T().settings, 'aria-label': T().settings, onclick: () => { location.hash = '#/settings'; } }, '⚙'));
}

// ====================================================================
// Melodía 1.6 — funciones de la 1.2 sobre la base de la 1.5:
// búsqueda en YouTube primero con autocompletar y recientes, «Para ti»,
// Radio, Podcasts, playlists (aleatorio, compartir, importar) y copia de seguridad.
// ====================================================================

// ---------- Fuentes y utilidades ----------
const SRC = { youtube: ['YouTube', 'yt'], jamendo: ['Jamendo', 'jm'], radio: ['Radio', 'rd'], podcast: ['Podcast', 'pc'] };
const srcLabel = (s) => (SRC[s] || SRC.jamendo)[0];
const srcClass = (s) => (SRC[s] || SRC.jamendo)[1];
const cleanUrlAny = (u) => { try { const x = new URL(String(u)); return x.protocol === 'https:' ? x.href : null; } catch { return null; } };
const strOf = (x, n) => (typeof x === 'string' ? x.slice(0, n) : '');
const fmtDate = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }); };

let jsonpN = 0;
// JSONP: para servicios sin CORS (autocompletar de Google, respaldo de iTunes).
function jsonp(url, param = 'callback', timeout = 6000) {
  return new Promise((resolve, reject) => {
    const cb = '__mel_jsonp_' + (++jsonpN);
    const s = document.createElement('script');
    let timer;
    const done = (fn, v) => { clearTimeout(timer); delete window[cb]; s.remove(); fn(v); };
    window[cb] = (d) => done(resolve, d);
    s.onerror = () => done(reject, new Error('sin conexión'));
    timer = setTimeout(() => done(reject, new Error('tiempo agotado')), timeout);
    s.src = url + (url.includes('?') ? '&' : '?') + param + '=' + cb;
    document.head.append(s);
  });
}

function toB64(str) {
  const bytes = new TextEncoder().encode(str);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64(b) {
  b = b.replace(/-/g, '+').replace(/_/g, '/');
  while (b.length % 4) b += '=';
  const s = atob(b);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function shuffled(arr, rnd = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function seededRandom(seed) {
  let s = 0;
  for (const c of String(seed)) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function playShuffled(tracks) { if (tracks.length) playList(shuffled(tracks), 0); }

async function copyText(text) {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch { /* probar el método antiguo */ }
  const ta = el('textarea', { readonly: '', style: 'position:fixed;left:-9999px;top:0' });
  ta.value = text; document.body.append(ta); ta.select(); ta.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}

// ---------- Búsqueda: autocompletar y recientes ----------
async function suggestQueries(q) {
  try {
    const d = await jsonp('https://suggestqueries.google.com/complete/search?client=youtube&ds=yt&hl=es&q=' + encodeURIComponent(q), 'jsonp', 4000);
    const list = Array.isArray(d) && Array.isArray(d[1]) ? d[1] : [];
    return list.map((x) => (Array.isArray(x) ? x[0] : x)).filter((x) => typeof x === 'string' && x.trim()).slice(0, 8);
  } catch { return []; }
}
const getRecent = () => LS.get('recent', []).filter((s) => typeof s === 'string');
function pushRecent(q) { LS.set('recent', [q, ...getRecent().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 12)); }

// ---------- Escucha, gustos y reanudar ----------
const cleanArtist = (a) => String(a || '').replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').split(',')[0].trim();

// Cuenta un artista como «escuchado» a partir de 20 s de reproducción.
function trackListening(t, cur) {
  if (cur < 20 || P.countedId === t.id) return;
  if (t.source !== 'youtube' && t.source !== 'jamendo') return;
  const name = cleanArtist(t.artist);
  const k = name.toLowerCase();
  if (!k) return;
  P.countedId = t.id;
  recordHistory(t);
  const plays = LS.get('plays', {});
  const e = plays[k] || { name, n: 0 };
  e.n += 1; e.t = Date.now(); plays[k] = e;
  const keys = Object.keys(plays);
  if (keys.length > 300) keys.sort((a, b) => plays[a].t - plays[b].t).slice(0, keys.length - 300).forEach((x) => delete plays[x]);
  LS.set('plays', plays);
}

const slimTrack = (t) => ({ id: t.id, source: t.source, videoId: t.videoId || null, title: t.title, artist: t.artist,
  album: t.album || '', image: t.image || null, duration: t.duration || 0, audioUrl: t.audioUrl || null,
  downloadAllowed: !!t.downloadAllowed, downloadUrl: t.downloadUrl || null, license: t.license || null });
function recordHistory(t) {
  const slim = slimTrack(t); const now = Date.now();
  const hist = LS.get('history', []).filter((h) => h && h.track && h.track.id !== t.id);
  hist.unshift({ track: slim, ts: now });
  LS.set('history', hist.slice(0, 100));
  const tp = LS.get('trackPlays', {});
  const e = tp[t.id] || { track: slim, n: 0 };
  e.track = slim; e.n += 1; e.t = now; tp[t.id] = e;
  const ids = Object.keys(tp);
  if (ids.length > 300) ids.sort((a, b) => tp[a].t - tp[b].t).slice(0, ids.length - 300).forEach((x) => delete tp[x]);
  LS.set('trackPlays', tp);
}
function tasteArtists() {
  const score = new Map();
  const add = (name, w) => {
    const clean = cleanArtist(name); const k = clean.toLowerCase();
    if (!k) return;
    const e = score.get(k) || { name: clean, w: 0 };
    e.w += w; score.set(k, e);
  };
  for (const v of Object.values(LS.get('plays', {}))) if (v && v.name) add(v.name, (Number(v.n) || 0) * 3);
  for (const t of getFavs()) if (t.source === 'youtube' || t.source === 'jamendo') add(t.artist, 1);
  for (const p of getPlaylists()) for (const t of p.tracks) if (t.source === 'youtube' || t.source === 'jamendo') add(t.artist, 1);
  return [...score.values()].sort((a, b) => b.w - a.w);
}
function knownTracks() {
  const seen = new Set(); const out = [];
  const add = (t) => { if (t && !seen.has(t.id) && (t.source === 'youtube' || t.source === 'jamendo')) { seen.add(t.id); out.push(t); } };
  getFavs().forEach(add);
  for (const p of getPlaylists()) p.tracks.forEach(add);
  return out;
}

const SPEEDS = [1, 1.25, 1.5, 1.75, 2, 0.75];
const getSpeed = () => { const v = Number(LS.get('speed', 1)); return SPEEDS.includes(v) ? v : 1; };
function applySpeed(t) {
  const s = t && t.source === 'podcast' ? getSpeed() : 1;
  audio.defaultPlaybackRate = s; audio.playbackRate = s;
}
function refreshSpeedBtn() {
  const t = current(); const b = $('#btn-speed');
  b.hidden = !(t && t.source === 'podcast');
  b.textContent = getSpeed() + '×';
}
$('#btn-speed').addEventListener('click', () => {
  LS.set('speed', SPEEDS[(SPEEDS.indexOf(getSpeed()) + 1) % SPEEDS.length]);
  applySpeed(current()); refreshSpeedBtn();
});

const getResume = () => LS.get('resume', {});
const audioIsFor = (t) => audio.getAttribute('src') === t.audioUrl && audio.readyState > 0;
function saveResume(t, cur, dur) {
  if (t.source !== 'podcast' || !(dur > 0) || !audioIsFor(t)) return;
  const all = getResume();
  if (cur >= dur - 20) { if (all[t.id]) { delete all[t.id]; LS.set('resume', all); } return; }
  if (cur < 10) return;
  all[t.id] = { pos: Math.floor(cur), dur: Math.floor(dur), ts: Date.now(), track: t };
  const ids = Object.keys(all);
  if (ids.length > 30) ids.sort((a, b) => all[a].ts - all[b].ts).slice(0, ids.length - 30).forEach((k) => delete all[k]);
  LS.set('resume', all);
}
function maybeSaveResume(t, cur, dur) {
  if (Date.now() - (P.resumeSavedAt || 0) < 5000) return;
  P.resumeSavedAt = Date.now();
  saveResume(t, cur, dur);
}
audio.addEventListener('pause', () => { const t = current(); if (t && t.source === 'podcast') saveResume(t, audio.currentTime, audio.duration); });
function resumeIfNeeded(t) {
  if (P.resumeHandler) { audio.removeEventListener('loadedmetadata', P.resumeHandler); P.resumeHandler = null; }
  if (t.source !== 'podcast') return;
  const r = getResume()[t.id];
  if (!r || r.pos < 10) return;
  P.resumeHandler = () => {
    P.resumeHandler = null;
    if (current() !== t) return;
    try { audio.currentTime = r.pos; toast('Reanudando desde ' + fmt(r.pos)); } catch { /* ignorar */ }
  };
  audio.addEventListener('loadedmetadata', P.resumeHandler, { once: true });
}

// ---------- Estilos musicales ----------
const STYLES = [
  ['pop', 'Pop', 'mejores canciones pop'], ['rock', 'Rock', 'mejores canciones de rock'], ['indie', 'Indie', 'indie rock pop canciones'],
  ['hiphop', 'Hip hop', 'hip hop rap canciones'], ['electronic', 'Electrónica', 'música electrónica'], ['jazz', 'Jazz', 'jazz clásicos'],
  ['classical', 'Clásica', 'música clásica'], ['latin', 'Latino', 'música latina éxitos'], ['reggae', 'Reggae', 'reggae'],
  ['folk', 'Folk', 'folk acústico'], ['metal', 'Metal', 'heavy metal'], ['soul', 'Soul y R&B', 'soul y r&b clásicos'],
];
const getStyles = () => LS.get('styles', []).filter((k) => STYLES.some((s) => s[0] === k));
function styleChips(onChange) {
  const box = el('div', { class: 'chips' });
  const paint = () => {
    box.replaceChildren();
    const on = new Set(getStyles());
    for (const [k, label] of STYLES) {
      box.append(el('button', {
        type: 'button', class: 'chip' + (on.has(k) ? ' on' : ''), 'aria-pressed': String(on.has(k)),
        onclick: () => { on.has(k) ? on.delete(k) : on.add(k); LS.set('styles', [...on]); paint(); if (onChange) onChange(); },
      }, label));
    }
  };
  paint();
  return box;
}

// ---------- Caché persistente de estanterías ----------
async function cachedLS(key, ttl, fn) {
  const hit = LS.get('sc:' + key, null);
  if (hit && hit.exp > Date.now()) return hit.value;
  const value = await fn();
  LS.set('sc:' + key, { exp: Date.now() + ttl, value });
  return value;
}
function clearShelfCache() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith('melodia:sc:')) localStorage.removeItem(k);
  } catch { /* ignorar */ }
  apiCache.clear();
}

// ---------- «Para ti» ----------
const parseIsoDur = (s) => { const m = String(s || '').match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };

async function trendingTracks() {
  return cachedLS('trending', 3 * 3600e3, async () => {
    const key = getKeys().youtube.trim();
    if (!key) throw new Error('Falta la clave de YouTube.');
    const url = new URL('https://www.googleapis.com/youtube/v3/videos');
    const sp = { part: 'snippet,contentDetails', chart: 'mostPopular', videoCategoryId: '10', regionCode: 'ES', maxResults: 25, key };
    for (const [k, v] of Object.entries(sp)) url.searchParams.set(k, String(v));
    let r;
    try { r = await fetch(url); } catch { throw new Error('No se pudo conectar con YouTube.'); }
    if (!r.ok) throw new Error('YouTube respondió con error ' + r.status + '.');
    const j = await r.json().catch(() => null);
    return ((j && j.items) || []).filter((it) => /^[\w-]{11}$/.test(it.id || '')).map((it) => ({
      id: 'yt:' + it.id, source: 'youtube', videoId: it.id,
      title: decodeEnt(it.snippet.title), artist: decodeEnt(it.snippet.channelTitle),
      image: (it.snippet.thumbnails && (it.snippet.thumbnails.medium || it.snippet.thumbnails.default) || {}).url || null,
      duration: parseIsoDur(it.contentDetails && it.contentDetails.duration), downloadAllowed: false,
    }));
  });
}

function makeShelf(title, sub) {
  const actions = el('div', { class: 'shelf-actions' });
  const list = el('div');
  const root = el('section', { class: 'shelf' },
    el('div', { class: 'shelf-head' }, el('div', {}, el('h2', {}, title), sub ? el('p', { class: 'sub' }, sub) : null), actions), list);
  return {
    root,
    loading() { actions.replaceChildren(); list.replaceChildren(el('div', { class: 'empty' }, 'Cargando…')); },
    error(msg) { actions.replaceChildren(); list.replaceChildren(el('div', { class: 'notice warn' }, msg)); },
    hide() { root.hidden = true; },
    set(tracks, limit = 6) {
      root.hidden = false; actions.replaceChildren();
      if (!tracks.length) { list.replaceChildren(el('div', { class: 'empty' }, 'Sin canciones por ahora.')); return; }
      actions.append(
        el('button', { class: 'btn small primary', onclick: () => playList(tracks, 0) }, '▶ Reproducir'),
        el('button', { class: 'btn small', title: 'Aleatorio', 'aria-label': 'Reproducir en aleatorio', onclick: () => playShuffled(tracks) }, '🔀'));
      const render = (all) => {
        const box = el('div', { class: 'tracks' });
        (all ? tracks : tracks.slice(0, limit)).forEach((t, i) => box.append(trackRow(t, i, tracks)));
        list.replaceChildren(box);
        if (!all && tracks.length > limit) list.append(el('button', { class: 'btn small more', onclick: () => render(true) }, `Ver las ${tracks.length}`));
      };
      render(false);
    },
  };
}

// Mezcla: canciones conocidas (favoritos y playlists) alternadas con descubrimientos, máx. 2 por artista.
function buildMix(known, discover, rnd) {
  const pick = (arr, n) => {
    const per = new Map(); const out = [];
    for (const t of shuffled(arr, rnd)) {
      const k = cleanArtist(t.artist).toLowerCase();
      if ((per.get(k) || 0) >= 2) continue;
      per.set(k, (per.get(k) || 0) + 1); out.push(t);
      if (out.length >= n) break;
    }
    return out;
  };
  const a = pick(known, 18); const b = pick(discover, 12);
  const mix = []; const seen = new Set();
  for (let i = 0; i < Math.max(a.length, b.length); i++) for (const t of [a[i], b[i]]) if (t && !seen.has(t.id)) { seen.add(t.id); mix.push(t); }
  return mix;
}

function forYouView(alive) {
  const root = el('div', { class: 'foryou' });
  const body = el('div');
  let gen = 0;
  const head = el('div', { class: 'pl-head' },
    el('div', {}, el('h2', {}, 'Para ti'), el('p', { class: 'sub' }, 'Según lo que escuchas (más de 20 s), tus favoritos, tus playlists y tus estilos.')),
    el('div', { class: 'pl-actions' }, el('button', { class: 'btn small', onclick: () => { clearShelfCache(); LS.set('mixseed', (Number(LS.get('mixseed', 0)) || 0) + 1); rebuild(); } }, '↻ Actualizar')));
  root.append(head, el('div', { class: 'chips-label' }, 'Tus estilos'), styleChips(() => rebuild()), body);
  rebuild();
  return root;

  async function rebuild() {
    const my = ++gen;
    const ok = () => my === gen && alive();
    body.replaceChildren();
    const day = new Date().toISOString().slice(0, 10);
    const mkRnd = (tag) => seededRandom(day + '|' + LS.get('mixseed', 0) + '|' + tag);
    const rnd = mkRnd('shelves');
    const known = knownTracks();
    const artists = tasteArtists();
    const knownIds = new Set(known.map((t) => t.id));

    const mixShelf = makeShelf('Tu mix', known.length ? 'Tus canciones mezcladas con descubrimientos.' : 'Añade favoritos o escucha música y aquí aparecerá tu mix.');
    const hits = makeShelf('Éxitos del momento', 'Lo más escuchado ahora en España.');
    const shelves = [mixShelf];
    const artistShelves = shuffled(artists.slice(0, 8), rnd).slice(0, 3).map((a) => ({ a, shelf: makeShelf('Porque escuchas a ' + a.name) }));
    const styleShelves = shuffled(getStyles(), rnd).slice(0, 3).map((k) => { const s = STYLES.find((x) => x[0] === k); return { s, shelf: makeShelf(s[1]) }; });
    shelves.push(...artistShelves.map((x) => x.shelf), ...styleShelves.map((x) => x.shelf), hits);
    for (const s of shelves) body.append(s.root);

    if (known.length) mixShelf.set(buildMix(known, [], mkRnd('mix')), 8); else mixShelf.hide();
    hits.loading();
    artistShelves.forEach((x) => x.shelf.loading());
    styleShelves.forEach((x) => x.shelf.loading());

    const discover = [];
    const search = (q) => cachedLS('s|' + q.toLowerCase(), 12 * 3600e3, () => youtubeSearchL(q));
    const jobs = [];
    for (const { a, shelf } of artistShelves) {
      jobs.push(search(a.name).then((tracks) => {
        if (!ok()) return;
        const fresh = tracks.filter((t) => !knownIds.has(t.id));
        const show = fresh.length >= 4 ? fresh : tracks;
        discover.push(...fresh);
        shelf.set(show, 5);
      }).catch((e) => { if (ok()) shelf.error(e.message); }));
    }
    for (const { s, shelf } of styleShelves) {
      jobs.push(search(s[2]).then((tracks) => {
        if (!ok()) return;
        discover.push(...tracks.filter((t) => !knownIds.has(t.id)));
        shelf.set(tracks, 5);
      }).catch((e) => { if (ok()) shelf.error(e.message); }));
    }
    jobs.push((async () => {
      try { const t = await trendingTracks(); if (ok()) hits.set(t, 6); }
      catch (e) {
        try {
          const f = await api('/featured');
          if (ok()) { if (f.tracks.length) { hits.set(f.tracks, 6); } else hits.error(e.message); }
        } catch { if (ok()) hits.error(e.message); }
      }
    })());
    await Promise.allSettled(jobs);
    if (ok() && discover.length) mixShelf.set(buildMix(known, discover, mkRnd('mix')), 8);
  }
}

// ---------- Home (búsqueda en YouTube primero) ----------
async function renderHome() {
  const token = ++viewToken;
  const main = $('#main');
  const input = el('input', { type: 'search', placeholder: '¿Qué quieres escuchar?', 'aria-label': 'Buscar canciones o artistas', maxlength: 100, value: state.search.q, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
  const drop = el('div', { class: 'suggest', role: 'listbox', hidden: true });
  const results = el('div');
  const form = el('form', { class: 'searchbar', role: 'search', onsubmit: (e) => { e.preventDefault(); run(); } },
    el('div', { class: 'sbox' }, input, drop), el('button', { class: 'btn primary', type: 'submit' }, 'Buscar'));

  main.replaceChildren(...[el('h1', {}, 'Inicio'), el('p', { class: 'sub' }, 'Busca canciones o artistas y empieza a escuchar.'), form, setupNotice(), results].filter((n) => n != null));

  // Autocompletar (Google/YouTube) y búsquedas recientes
  let sugToken = 0; let sugTimer;
  const hideDrop = () => { drop.hidden = true; drop.replaceChildren(); };
  const pick = (text) => { input.value = text; run(); };
  const showItems = (items, recent) => {
    drop.replaceChildren();
    if (!items.length) { drop.hidden = true; return; }
    if (recent) drop.append(el('div', { class: 'suggest-head' }, el('span', {}, 'Búsquedas recientes'),
      el('button', { type: 'button', class: 'linklike', onclick: () => { LS.set('recent', []); hideDrop(); } }, 'Borrar')));
    for (const s of items) {
      const row = el('div', { class: 'suggest-row', role: 'option' },
        el('button', { type: 'button', class: 'suggest-pick', onclick: () => pick(s) }, (recent ? '🕘 ' : '🔍 ') + s));
      if (recent) row.append(el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Quitar de recientes', onclick: (e) => { e.stopPropagation(); LS.set('recent', getRecent().filter((x) => x !== s)); showItems(getRecent().slice(0, 8), true); } }, '✕'));
      drop.append(row);
    }
    drop.hidden = false;
  };
  const refreshSuggest = () => {
    clearTimeout(sugTimer);
    const q = input.value.trim();
    if (!q) { sugToken++; showItems(getRecent().slice(0, 8), true); return; }
    const my = ++sugToken;
    sugTimer = setTimeout(async () => {
      const list = await suggestQueries(q);
      if (my !== sugToken || document.activeElement !== input) return;
      showItems(list, false);
    }, 200);
  };
  input.addEventListener('input', refreshSuggest);
  input.addEventListener('focus', refreshSuggest);
  input.addEventListener('blur', () => setTimeout(hideDrop, 300));
  for (const ev of ['mousedown', 'pointerdown']) drop.addEventListener(ev, (e) => e.preventDefault());

  function showSearch(data) {
    results.replaceChildren();
    if (data.fallback) results.append(el('div', { class: 'notice' }, 'YouTube no dio resultados' + (data.ytNote ? ' (' + data.ytNote + ')' : '') + ', así que te muestro Jamendo.'));
    if (!data.tracks.length) results.append(el('div', { class: 'empty' }, 'Sin resultados. Prueba con otras palabras.'));
    else results.append(el('h2', {}, `Resultados de «${state.search.q}»`), trackList(data.tracks));
    if (data.source === 'youtube') {
      const more = el('div', { class: 'more-jamendo' });
      const btn = el('button', { class: 'btn small', type: 'button' }, 'Buscar también en Jamendo');
      btn.addEventListener('click', async () => {
        btn.disabled = true; btn.textContent = 'Buscando en Jamendo…';
        try {
          const d = await api(`/search?q=${encodeURIComponent(state.search.q)}&source=jamendo`);
          more.replaceChildren(d.tracks.length
            ? el('div', {}, el('h2', {}, 'En Jamendo'), trackList(d.tracks))
            : el('div', { class: 'empty' }, 'Jamendo no tiene resultados para esta búsqueda.'));
        } catch (e) { btn.disabled = false; btn.textContent = 'Buscar también en Jamendo'; toast(e.message); }
      });
      more.append(btn);
      results.append(more);
    }
  }

  async function run() {
    const text = input.value.trim();
    clearTimeout(sugTimer); sugToken++; hideDrop(); input.blur();
    if (!text) { state.search = { q: '', source: 'auto', data: null }; return renderHome(); }
    pushRecent(text);
    state.search = { q: text, source: 'auto', data: null };
    results.replaceChildren(el('div', { class: 'empty' }, 'Buscando…'));
    try {
      const data = await api(`/search?q=${encodeURIComponent(text)}&source=auto`);
      if (token !== viewToken) return;
      state.search.data = data; showSearch(data);
    } catch (e) {
      if (token !== viewToken) return;
      results.replaceChildren(el('div', { class: 'notice warn' }, e.message));
    }
  }

  if (state.search.data) { showSearch(state.search.data); return; }
  if (state.search.q) { run(); return; }
  results.append(forYouView(() => token === viewToken));
}

// ---------- Radio (radio-browser.info, solo https) ----------
const RB_HOSTS = ['de1', 'de2', 'nl1', 'fi1', 'at1'].map((h) => `https://${h}.api.radio-browser.info`);
let rbHost = 0;
async function rbGet(path) {
  for (let n = 0; n < RB_HOSTS.length; n++) {
    const idx = (rbHost + n) % RB_HOSTS.length;
    try {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 7000);
      const r = await fetch(RB_HOSTS[idx] + path, { signal: ctl.signal });
      clearTimeout(tm);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      rbHost = idx;
      return j;
    } catch { /* probar el siguiente servidor */ }
  }
  throw new Error('No se pudo conectar con el directorio de radios. Revisa tu conexión.');
}
function mapStation(s) {
  if (!s || !/^[0-9a-f-]{36}$/i.test(String(s.stationuuid || '')) || Number(s.hls) === 1) return null;
  const url = cleanUrlAny(s.url_resolved || s.url);
  if (!url) return null;
  const tags = String(s.tags || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 2).join(', ');
  return {
    id: 'radio:' + s.stationuuid, source: 'radio', title: strOf(String(s.name || '').trim(), 80) || 'Radio',
    artist: strOf([s.country, tags].filter(Boolean).join(' · '), 80), image: cleanUrlAny(s.favicon),
    audioUrl: url, duration: 0, downloadAllowed: false,
  };
}
async function searchStations({ name, country, tag }) {
  const p = new URLSearchParams({ limit: '80', hidebroken: 'true', order: 'clickcount', reverse: 'true', is_https: 'true' });
  if (name) p.set('name', name);
  if (country) p.set('countrycode', country);
  if (tag) p.set('tag', tag);
  const list = await rbGet('/json/stations/search?' + p);
  return (Array.isArray(list) ? list : []).map(mapStation).filter(Boolean).slice(0, 40);
}

const RADIO_COUNTRIES = [['ES', 'España'], ['', 'Todo el mundo'], ['MX', 'México'], ['AR', 'Argentina'], ['CO', 'Colombia'], ['CL', 'Chile'], ['US', 'EE. UU.'], ['GB', 'Reino Unido'], ['FR', 'Francia'], ['DE', 'Alemania'], ['IT', 'Italia'], ['PT', 'Portugal']];
const RADIO_TAGS = [['', 'Todas'], ['pop', 'Pop'], ['rock', 'Rock'], ['news', 'Noticias'], ['jazz', 'Jazz'], ['classical', 'Clásica'], ['electronic', 'Electrónica'], ['latin', 'Latina'], ['dance', 'Dance'], ['oldies', 'Clásicos']];

function renderRadio() {
  const token = ++viewToken;
  const main = $('#main');
  const saved = LS.get('radio', { country: 'ES', tag: '' });
  const q = { name: '', country: typeof saved.country === 'string' ? saved.country : 'ES', tag: typeof saved.tag === 'string' ? saved.tag : '' };
  const input = el('input', { type: 'search', placeholder: 'Nombre de la emisora', 'aria-label': 'Buscar emisoras', maxlength: 60 });
  const country = el('select', { 'aria-label': 'País' }, ...RADIO_COUNTRIES.map(([c, n]) => el('option', { value: c }, n)));
  country.value = q.country;
  const results = el('div');
  const chips = el('div', { class: 'chips' });
  const paintChips = () => {
    chips.replaceChildren(...RADIO_TAGS.map(([k, label]) => el('button', { type: 'button', class: 'chip' + (q.tag === k ? ' on' : ''), 'aria-pressed': String(q.tag === k), onclick: () => { q.tag = k; paintChips(); run(); } }, label)));
  };
  paintChips();
  const form = el('form', { class: 'searchbar', role: 'search', onsubmit: (e) => { e.preventDefault(); run(); } },
    el('div', { class: 'sbox' }, input), country, el('button', { class: 'btn primary', type: 'submit' }, 'Buscar'));
  main.replaceChildren(el('h1', {}, 'Radio'), el('p', { class: 'sub' }, 'Emisoras de todo el mundo en directo. Solo se muestran las que emiten por https.'), form, chips, results);

  async function run() {
    q.name = input.value.trim(); q.country = country.value;
    LS.set('radio', { country: q.country, tag: q.tag });
    results.replaceChildren(el('div', { class: 'empty' }, 'Buscando emisoras…'));
    try {
      const tracks = await searchStations(q);
      if (token !== viewToken) return;
      results.replaceChildren(tracks.length
        ? el('div', {}, el('h2', {}, q.name ? `Emisoras para «${q.name}»` : 'Emisoras más escuchadas'), trackList(tracks))
        : el('div', { class: 'empty' }, 'No hay emisoras con esos filtros. Prueba con otro país o género.'));
    } catch (e) { if (token === viewToken) results.replaceChildren(el('div', { class: 'notice warn' }, e.message)); }
  }
  run();
}

// ---------- Podcasts (iTunes Search API) ----------
async function itunes(path) {
  const url = 'https://itunes.apple.com' + path;
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } catch {
    try { return await jsonp(url, 'callback', 8000); }
    catch { throw new Error('No se pudo conectar con el directorio de podcasts. Revisa tu conexión.'); }
  }
}
const getFollowed = () => LS.get('podcasts', []).filter((p) => p && /^\d{1,12}$/.test(String(p.id)));
function isFollowed(id) { return getFollowed().some((p) => String(p.id) === String(id)); }
function toggleFollow(p) {
  let list = getFollowed();
  if (list.some((x) => String(x.id) === String(p.id))) list = list.filter((x) => String(x.id) !== String(p.id));
  else list.unshift({ id: String(p.id), name: p.name, author: p.author, image: p.image });
  LS.set('podcasts', list.slice(0, 100));
  return list.some((x) => String(x.id) === String(p.id));
}
function mapPodcast(r) {
  if (!r || !/^\d{1,12}$/.test(String(r.collectionId || ''))) return null;
  return { id: String(r.collectionId), name: strOf(r.collectionName, 120), author: strOf(r.artistName, 100), image: cleanUrlAny(r.artworkUrl600 || r.artworkUrl160 || r.artworkUrl100) };
}
function podcastCard(p) {
  return el('a', { class: 'pcard', href: '#/podcast/' + p.id, title: p.name },
    p.image ? el('img', { src: p.image, alt: '', loading: 'lazy' }) : el('div', { class: 'pcover' }),
    el('div', { class: 'pname' }, p.name), el('div', { class: 'pauthor' }, p.author));
}

function renderPodcasts() {
  const token = ++viewToken;
  const main = $('#main');
  const input = el('input', { type: 'search', placeholder: 'Busca un podcast', 'aria-label': 'Buscar podcasts', maxlength: 80 });
  const results = el('div');
  const form = el('form', { class: 'searchbar', role: 'search', onsubmit: (e) => { e.preventDefault(); run(); } },
    el('div', { class: 'sbox' }, input), el('button', { class: 'btn primary', type: 'submit' }, 'Buscar'));
  const blocks = [el('h1', {}, 'Podcasts'), el('p', { class: 'sub' }, 'Busca, sigue tus podcasts y reanuda donde lo dejaste.'), form];

  const resume = Object.values(getResume()).filter((r) => r && r.track && r.track.audioUrl).sort((a, b) => b.ts - a.ts).slice(0, 5);
  if (resume.length) {
    const tracks = resume.map((r) => ({ ...r.track, note: 'Reanudar desde ' + fmt(r.pos) + ' de ' + fmt(r.dur) }));
    blocks.push(el('h2', {}, 'Seguir escuchando'), (() => { const box = el('div', { class: 'tracks' }); tracks.forEach((t, i) => box.append(trackRow(t, i, tracks))); return box; })());
  }
  const followed = getFollowed();
  if (followed.length) blocks.push(el('h2', {}, 'Siguiendo'), el('div', { class: 'pgrid' }, ...followed.map(podcastCard)));
  blocks.push(results);
  main.replaceChildren(...blocks);
  if (!followed.length && !resume.length) results.append(el('div', { class: 'empty' }, 'Todavía no sigues ningún podcast. Busca uno arriba.'));

  async function run() {
    const term = input.value.trim();
    if (!term) return;
    results.replaceChildren(el('div', { class: 'empty' }, 'Buscando podcasts…'));
    try {
      const d = await itunes('/search?media=podcast&entity=podcast&limit=24&country=ES&term=' + encodeURIComponent(term));
      if (token !== viewToken) return;
      const list = ((d && d.results) || []).map(mapPodcast).filter(Boolean);
      results.replaceChildren(list.length ? el('div', {}, el('h2', {}, `Resultados de «${term}»`), el('div', { class: 'pgrid' }, ...list.map(podcastCard))) : el('div', { class: 'empty' }, 'Sin resultados. Prueba con otras palabras.'));
    } catch (e) { if (token === viewToken) results.replaceChildren(el('div', { class: 'notice warn' }, e.message)); }
  }
}

async function renderPodcast() {
  const token = ++viewToken;
  const main = $('#main');
  const id = location.hash.split('/')[2] || '';
  if (!/^\d{1,12}$/.test(id)) { location.hash = '#/podcasts'; return; }
  main.replaceChildren(el('div', { class: 'empty' }, 'Cargando episodios…'));
  try {
    const d = await itunes(`/lookup?id=${id}&entity=podcastEpisode&limit=60&country=ES`);
    if (token !== viewToken) return;
    const rows = (d && d.results) || [];
    const info = mapPodcast(rows.find((r) => r.wrapperType === 'track' || r.kind === 'podcast')) || { id, name: 'Podcast', author: '', image: null };
    const resume = getResume();
    const eps = rows.filter((r) => r.wrapperType === 'podcastEpisode' && r.episodeUrl && r.trackId).map((r) => {
      const audioUrl = cleanUrlAny(String(r.episodeUrl).replace(/^http:/i, 'https:'));
      if (!audioUrl) return null;
      const t = {
        id: 'pod:' + r.trackId, source: 'podcast', title: strOf(r.trackName, 200) || 'Episodio', artist: info.name,
        image: cleanUrlAny(r.artworkUrl600 || r.artworkUrl160) || info.image, audioUrl,
        duration: Math.round((Number(r.trackTimeMillis) || 0) / 1000), downloadAllowed: false,
      };
      const note = [fmtDate(r.releaseDate), resume[t.id] ? '▶ ' + fmt(resume[t.id].pos) : ''].filter(Boolean).join(' · ');
      if (note) t.note = note;
      return t;
    }).filter(Boolean);
    const followBtn = el('button', { class: 'btn' }, isFollowed(id) ? 'Siguiendo ✓' : 'Seguir');
    followBtn.addEventListener('click', () => { const on = toggleFollow(info); followBtn.textContent = on ? 'Siguiendo ✓' : 'Seguir'; toast(on ? 'Ahora sigues este podcast' : 'Dejaste de seguirlo'); });
    main.replaceChildren(
      el('div', { class: 'pl-head' },
        info.image ? el('img', { class: 'pl-cover', src: info.image, alt: '' }) : null,
        el('div', {}, el('h1', {}, info.name), el('p', { class: 'sub' }, `${info.author}${info.author ? ' · ' : ''}${eps.length} episodios recientes`)),
        el('div', { class: 'pl-actions' }, eps.length ? el('button', { class: 'btn primary', onclick: () => playList(eps, 0) }, '▶ Último episodio') : null, followBtn)),
      eps.length ? trackList(eps) : el('div', { class: 'empty' }, 'No se encontraron episodios reproducibles.'));
  } catch (e) { if (token === viewToken) main.replaceChildren(el('div', { class: 'notice warn' }, e.message)); }
}

// ---------- Compartir e importar playlists (código MELODIA1:) ----------
function packTrack(t) {
  if (!t) return null;
  if (t.source === 'youtube' && /^[\w-]{11}$/.test(t.videoId || '')) return ['y', t.videoId, t.title, t.artist, t.duration || 0];
  if (t.source === 'jamendo' && /^jamendo:\d{1,12}$/.test(t.id)) return ['j', t.id.slice(8), t.title, t.artist, t.duration || 0];
  if (t.source === 'radio' && t.audioUrl) return ['r', t.id.slice(6), t.title, t.artist, t.audioUrl, t.image || ''];
  if (t.source === 'podcast' && t.audioUrl) return ['p', t.id.slice(4), t.title, t.artist, t.audioUrl, t.image || '', t.duration || 0];
  return null;
}
function unpackTrack(a) {
  if (!Array.isArray(a)) return null;
  const kind = a[0];
  if (kind === 'y' && /^[\w-]{11}$/.test(String(a[1]))) {
    return { id: 'yt:' + a[1], source: 'youtube', videoId: a[1], title: strOf(a[2], 200), artist: strOf(a[3], 100), image: `https://i.ytimg.com/vi/${a[1]}/mqdefault.jpg`, duration: Number(a[4]) || 0, downloadAllowed: false };
  }
  if (kind === 'j' && /^\d{1,12}$/.test(String(a[1]))) {
    return { id: 'jamendo:' + a[1], source: 'jamendo', title: strOf(a[2], 200), artist: strOf(a[3], 100), duration: Number(a[4]) || 0, stub: true };
  }
  if (kind === 'r' && /^[0-9a-f-]{36}$/i.test(String(a[1])) && cleanUrlAny(a[4])) {
    return { id: 'radio:' + a[1], source: 'radio', title: strOf(a[2], 80), artist: strOf(a[3], 80), audioUrl: cleanUrlAny(a[4]), image: cleanUrlAny(a[5]), duration: 0, downloadAllowed: false };
  }
  if (kind === 'p' && /^\d{1,14}$/.test(String(a[1])) && cleanUrlAny(a[4])) {
    return { id: 'pod:' + a[1], source: 'podcast', title: strOf(a[2], 200), artist: strOf(a[3], 100), audioUrl: cleanUrlAny(a[4]), image: cleanUrlAny(a[5]), duration: Number(a[6]) || 0, downloadAllowed: false };
  }
  return null;
}
// Las pistas de Jamendo se vuelven a pedir a Jamendo (sus enlaces de audio dependen de la clave).
async function unpackAll(packed) {
  const tracks = (Array.isArray(packed) ? packed : []).slice(0, 500).map(unpackTrack).filter(Boolean);
  const ids = tracks.filter((t) => t.stub).map((t) => t.id.slice(8));
  const full = new Map();
  for (let i = 0; i < ids.length; i += 40) {
    try {
      const part = ids.slice(i, i + 40);
      for (const r of await jamendoTracksL({ id: part.join('+'), limit: part.length })) { const t = mapJamendoL(r); if (t.audioUrl) full.set(t.id, t); }
    } catch { /* se reintentan de una en una */ }
  }
  // Si el lote falló o devolvió de menos, se piden de una en una (máx. 30).
  for (const id of ids.filter((x) => !full.has('jamendo:' + x)).slice(0, 30)) {
    try { for (const r of await jamendoTracksL({ id, limit: 1 })) { const t = mapJamendoL(r); if (t.audioUrl) full.set(t.id, t); } } catch { /* omitida */ }
  }
  const out = []; let skipped = 0;
  for (const t of tracks) {
    if (!t.stub) out.push(t);
    else if (full.has(t.id)) out.push(full.get(t.id));
    else skipped++;
  }
  return { tracks: out, skipped };
}

function buildShareCode(p) {
  const packed = p.tracks.slice(0, 300).map(packTrack).filter(Boolean);
  return 'MELODIA1:' + toB64(JSON.stringify({ n: p.name, t: packed }));
}
function parseShareCode(text) {
  const m = String(text || '').match(/MELODIA1:([A-Za-z0-9_-]+)/);
  if (!m) throw new Error('No encuentro un código MELODIA1: en el texto pegado.');
  let obj;
  try { obj = JSON.parse(fromB64(m[1])); } catch { throw new Error('El código está incompleto o dañado. Cópialo entero e inténtalo otra vez.'); }
  if (!obj || !Array.isArray(obj.t)) throw new Error('El código no contiene una playlist válida.');
  return { name: strOf(obj.n, 80).trim() || 'Playlist importada', packed: obj.t };
}

function sharePlaylist(p) {
  if (!p.tracks.length) { toast('La playlist está vacía.'); return; }
  const code = buildShareCode(p);
  const msg = `Playlist «${p.name}» (${Math.min(p.tracks.length, 300)} canciones) para Melodía. Para importarla: ＋ Importar y pega este código.\n${code}`;
  modal('Compartir playlist', (box, close) => {
    const area = el('textarea', { class: 'code', readonly: '', rows: 4, 'aria-label': 'Código de la playlist' });
    area.value = code;
    area.addEventListener('focus', () => area.select());
    const link = (href, label) => el('a', { class: 'btn', href, target: '_blank', rel: 'noopener noreferrer' }, label);
    const buttons = el('div', { class: 'modal-actions share-actions' },
      link('https://wa.me/?text=' + encodeURIComponent(msg), 'WhatsApp'),
      link('https://t.me/share/url?url=' + encodeURIComponent(`Playlist «${p.name}» en Melodía`) + '&text=' + encodeURIComponent(code), 'Telegram'),
      el('button', { type: 'button', class: 'btn primary', onclick: async () => toast((await copyText(msg)) ? 'Código copiado' : 'No pude copiar: selecciona el código y cópialo a mano') }, 'Copiar'));
    if (navigator.share) buttons.prepend(el('button', { type: 'button', class: 'btn', onclick: () => navigator.share({ title: p.name, text: msg }).catch(() => {}) }, 'Compartir…'));
    box.append(...[el('p', { class: 'sub' }, `«${p.name}» se comparte como un código de texto. Quien lo reciba lo pega en Melodía con ＋ Importar.`), area, buttons,
      code.length > 6000 ? el('p', { class: 'sub' }, 'La playlist es larga: si WhatsApp o Telegram la cortan, usa «Copiar» y pégala tú.') : null,
      el('div', { class: 'modal-actions' }, el('button', { type: 'button', class: 'btn', onclick: close }, 'Cerrar'))].filter(Boolean));
  });
}

async function createPlaylistFrom(name, tracks) {
  const pls = getPlaylists();
  if (pls.length >= 100) throw new Error('Límite de playlists alcanzado.');
  const p = { id: Date.now(), name: cleanNameL(name), tracks: tracks.slice(0, 500) };
  pls.unshift(p); savePlaylists(pls);
  return p;
}

function importPlaylistModal() {
  modal('Importar playlist', (box, close) => {
    const area = el('textarea', { class: 'code', rows: 5, placeholder: 'Pega aquí el código MELODIA1:…', 'aria-label': 'Código de la playlist' });
    const status = el('div', { class: 'sub' });
    const go = el('button', { type: 'submit', class: 'btn primary' }, 'Importar');
    const paste = el('button', { type: 'button', class: 'btn', onclick: async () => { try { area.value = await navigator.clipboard.readText(); } catch { toast('No puedo leer el portapapeles: pega el código a mano.'); } } }, 'Pegar');
    box.append(el('form', {
      onsubmit: async (e) => {
        e.preventDefault(); go.disabled = true; status.textContent = 'Importando…';
        try {
          const { name, packed } = parseShareCode(area.value);
          const { tracks, skipped } = await unpackAll(packed);
          if (!tracks.length) throw new Error('No se pudo importar ninguna canción de ese código.');
          const p = await createPlaylistFrom(name, tracks);
          close(); await refreshPlaylists();
          toast(skipped ? `Playlist importada (${skipped} canciones de Jamendo omitidas)` : 'Playlist importada');
          location.hash = '#/playlist/' + p.id;
        } catch (ex) { status.textContent = ex.message; go.disabled = false; }
      },
    }, el('p', { class: 'sub' }, 'Pega el código que te hayan compartido (también vale el mensaje entero).'), area, status,
    el('div', { class: 'modal-actions' }, paste, el('button', { type: 'button', class: 'btn', onclick: close }, 'Cancelar'), go)));
  });
}

// ---------- Copia de seguridad ----------
function buildBackup() {
  return 'MELODIABK1:' + toB64(JSON.stringify({
    v: 1, fav: getFavs().map(packTrack).filter(Boolean),
    pl: getPlaylists().map((p) => ({ n: p.name, t: p.tracks.map(packTrack).filter(Boolean) })),
    pod: getFollowed(), res: getResume(), rec: getRecent(), sty: getStyles(), plays: LS.get('plays', {}), spd: getSpeed(),
    hist: LS.get('history', []), tp: LS.get('trackPlays', {}), rep: P.repeat, auto: P.autoplay,
  }));
}
async function restoreBackup(text) {
  const m = String(text || '').match(/MELODIABK1:([A-Za-z0-9_-]+)/);
  if (!m) throw new Error('No encuentro un código MELODIABK1: en el texto pegado.');
  let o;
  try { o = JSON.parse(fromB64(m[1])); } catch { throw new Error('La copia está incompleta o dañada. Cópiala entera e inténtalo otra vez.'); }
  if (!o || o.v !== 1) throw new Error('Esta copia no es compatible con esta versión.');
  let skipped = 0;
  const failsBefore = LS.fails;
  // Favoritos: se añaden los que falten
  const fav = await unpackAll(o.fav); skipped += fav.skipped;
  const favs = getFavs(); const have = new Set(favs.map((t) => t.id));
  for (const t of fav.tracks) if (!have.has(t.id)) { favs.push(t); have.add(t.id); }
  mustSave('favorites', favs.slice(0, 2000));
  // Playlists: si ya hay una con ese nombre se completa; si no, se crea
  const pls = getPlaylists();
  let n = 0;
  for (const src of (Array.isArray(o.pl) ? o.pl : []).slice(0, 100)) {
    const name = strOf(src && src.n, 80).trim(); if (!name) continue;
    const r = await unpackAll(src.t); skipped += r.skipped;
    let p = pls.find((x) => x.name === name);
    if (!p) { if (pls.length >= 100) continue; p = { id: Date.now() + (n++), name, tracks: [] }; pls.push(p); }
    const ids = new Set(p.tracks.map((t) => t.id));
    for (const t of r.tracks) if (!ids.has(t.id) && p.tracks.length < 500) { p.tracks.push(t); ids.add(t.id); }
  }
  savePlaylists(pls);
  // Podcasts seguidos, reanudar, recientes, estilos, escuchas, velocidad
  const pod = getFollowed(); const pids = new Set(pod.map((p) => String(p.id)));
  for (const p of Array.isArray(o.pod) ? o.pod : []) if (p && /^\d{1,12}$/.test(String(p.id)) && !pids.has(String(p.id))) { pod.push({ id: String(p.id), name: strOf(p.name, 120), author: strOf(p.author, 100), image: cleanUrlAny(p.image) }); pids.add(String(p.id)); }
  LS.set('podcasts', pod.slice(0, 100));
  const res = getResume();
  for (const [k, v] of Object.entries(o.res && typeof o.res === 'object' ? o.res : {})) {
    const tr = v && v.track && unpackTrack(packTrack(v.track));
    if (tr && tr.source === 'podcast' && Number(v.pos) > 0 && (!res[k] || res[k].ts < v.ts)) res[k] = { pos: Number(v.pos), dur: Number(v.dur) || 0, ts: Number(v.ts) || Date.now(), track: tr };
  }
  LS.set('resume', res);
  LS.set('recent', [...new Set([...getRecent(), ...(Array.isArray(o.rec) ? o.rec.filter((s) => typeof s === 'string').map((s) => s.slice(0, 100)) : [])])].slice(0, 12));
  LS.set('styles', [...new Set([...getStyles(), ...(Array.isArray(o.sty) ? o.sty : [])])].filter((k) => STYLES.some((s) => s[0] === k)));
  const plays = LS.get('plays', {});
  for (const [k, v] of Object.entries(o.plays && typeof o.plays === 'object' ? o.plays : {})) if (v && typeof v.name === 'string') plays[k] = { name: v.name.slice(0, 100), n: Math.max((plays[k] && plays[k].n) || 0, Number(v.n) || 0), t: Number(v.t) || Date.now() };
  LS.set('plays', plays);
  if (SPEEDS.includes(Number(o.spd))) LS.set('speed', Number(o.spd));
  if (Array.isArray(o.hist)) {
    const have = new Set(LS.get('history', []).map((h) => h && h.track && h.track.id));
    const merged = [...LS.get('history', []), ...o.hist.filter((h) => h && h.track && h.track.id && !have.has(h.track.id))]
      .sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 100);
    LS.set('history', merged);
  }
  if (o.tp && typeof o.tp === 'object') {
    const tp = LS.get('trackPlays', {});
    for (const [k, v] of Object.entries(o.tp)) if (v && v.track) tp[k] = { track: v.track, n: Math.max((tp[k] && tp[k].n) || 0, Number(v.n) || 0), t: Number(v.t) || Date.now() };
    LS.set('trackPlays', tp);
  }
  if (['off', 'all', 'one'].includes(o.rep)) { P.repeat = o.rep; LS.set('repeat', P.repeat); paintRepeat(); }
  if (typeof o.auto === 'boolean') { P.autoplay = o.auto; LS.set('autoplay', P.autoplay); }
  if (LS.fails > failsBefore) throw new Error('La copia no se restauró entera. ' + STORAGE_FULL);
  return { skipped };
}


// ---------- Idioma de la app y de letras/subtítulos ----------
// Guardado solo en este dispositivo. La interfaz se traduce en lo principal
// (menú, reproductor y Ajustes); las letras vienen de la fuente (LRCLIB,
// Jamendo, lyrics.ovh) en su idioma original: la preferencia se guarda y se
// usa para pedir primero una versión en ese idioma cuando exista.
const APP_LANGS = { es: 'Español', en: 'English', ru: 'Русский' };
const LYRICS_LANGS = { original: 'Original', es: 'Español', en: 'English', ru: 'Русский', ko: '한국어' };
const I18N = {
  es: { home:'Inicio y búsqueda', radio:'Radio', podcasts:'Podcasts', tv:'TV', series:'Series coreanas', library:'Tus favoritos', history:'Historial', settings:'⚙ Ajustes', playlists:'Tus playlists', nothing:'Nada en reproducción', lyrics:'Letra', langTitle:'Idioma', appLang:'Idioma de la app', lyricsLang:'Idioma de letras y subtítulos', langNote:'Se guarda en este dispositivo. Las letras y subtítulos se muestran en el idioma que ofrezca la fuente; si hay versión en tu idioma preferido, se pide esa primero.', saved:'Idioma guardado' },
  en: { home:'Home & search', radio:'Radio', podcasts:'Podcasts', tv:'TV', series:'Korean series', library:'Your favourites', history:'History', settings:'⚙ Settings', playlists:'Your playlists', nothing:'Nothing playing', lyrics:'Lyrics', langTitle:'Language', appLang:'App language', lyricsLang:'Lyrics & subtitles language', langNote:'Saved on this device. Lyrics and subtitles are shown in the language the source offers; if a version exists in your preferred language, that one is requested first.', saved:'Language saved' },
  ru: { home:'Главная и поиск', radio:'Радио', podcasts:'Подкасты', tv:'ТВ', series:'Корейские сериалы', library:'Избранное', history:'История', settings:'⚙ Настройки', playlists:'Ваши плейлисты', nothing:'Ничего не играет', lyrics:'Текст', langTitle:'Язык', appLang:'Язык приложения', lyricsLang:'Язык текстов и субтитров', langNote:'Сохраняется на этом устройстве. Тексты и субтитры показываются на языке источника; если есть версия на выбранном языке, запрашивается она.', saved:'Язык сохранён' },
};
const appLang = () => APP_LANGS[LS.get('lang', 'es')] ? LS.get('lang', 'es') : 'es';
const lyricsLang = () => LYRICS_LANGS[LS.get('lyricsLang', 'original')] ? LS.get('lyricsLang', 'original') : 'original';
const T = () => I18N[appLang()];
function applyLang() {
  const t = T();
  document.documentElement.lang = appLang();
  const r = RECO[appLang()];
  document.querySelectorAll('.nav a[data-route], .subnav a[data-route]').forEach((a) => {
    const label = a.dataset.route === 'reconocer' ? r.btn : t[a.dataset.route];
    if (label) a.textContent = label;
  });
  document.querySelectorAll('.tabbar a').forEach((a) => { a.querySelector('b').textContent = r.tabs[a.dataset.route]; });
  const rb = document.querySelector('.rec-btn'); if (rb) rb.textContent = r.btn;
  const sh = document.querySelector('.side-head span'); if (sh) sh.textContent = t.playlists;
  const np = $('#np-title'); if (np && !current()) np.textContent = t.nothing;
  const bl = $('#btn-lyrics'); if (bl) bl.textContent = t.lyrics;
}

// ---------- Ajustes ----------
function renderSettings() {
  ++viewToken;
  const main = $('#main');
  const keys = getKeys();
  const jam = el('input', { type: 'text', id: 'k-jamendo', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'Tu client_id de Jamendo', value: keys.jamendo || '' });
  const yt = el('input', { type: 'text', id: 'k-youtube', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'Tu clave de API de YouTube', value: keys.youtube || '' });
  const prof = el('input', { type: 'text', id: 'k-profile', maxlength: 60, value: LS.get('profile', 'Mi biblioteca') });
  const ext = (href, text) => el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
  const save = () => {
    // Un campo vacío o con formato no válido se guarda vacío (sin clave).
    jam.value = isJamendoKey(jam.value.trim()) ? jam.value.trim() : DEFAULT_KEYS.jamendo;
    yt.value = isYoutubeKey(yt.value.trim()) ? yt.value.trim() : DEFAULT_KEYS.youtube;
    LS.set('keys', { jamendo: jam.value, youtube: yt.value });
    LS.set('profile', prof.value.trim() || 'Mi biblioteca');
    state.user = localUser();
    state.config = { jamendo: !!jam.value, youtube: !!yt.value };
    state.search.data = null;
    renderSidebar();
    toast('Ajustes guardados en tu móvil');
  };

  const bkArea = el('textarea', { class: 'code', rows: 4, placeholder: 'Pega aquí una copia MELODIABK1:… para restaurarla', 'aria-label': 'Copia de seguridad' });
  const bkStatus = el('div', { class: 'sub' });
  const bkCopy = el('button', { class: 'btn', type: 'button', onclick: async () => {
    const code = buildBackup();
    bkArea.value = code;
    bkStatus.textContent = (await copyText(code)) ? 'Copia hecha y copiada al portapapeles. Pégala en una nota o en un mensaje a ti mismo para guardarla.' : 'No pude copiarla sola: selecciona el texto de arriba y cópialo a mano.';
  } }, 'Hacer copia de seguridad');
  const bkRestore = el('button', { class: 'btn primary', type: 'button', onclick: async () => {
    bkRestore.disabled = true; bkStatus.textContent = 'Restaurando…';
    try {
      const { skipped } = await restoreBackup(bkArea.value);
      await loadUserData(); renderSidebar();
      bkStatus.textContent = skipped ? `Copia restaurada. ${skipped} canciones de Jamendo no se pudieron recuperar.` : 'Copia restaurada.';
    } catch (e) { bkStatus.textContent = e.message; } finally { bkRestore.disabled = false; }
  } }, 'Restaurar');

  main.replaceChildren(
    el('h1', {}, '⚙ Ajustes'),
    el('p', { class: 'sub' }, 'Melodía Vacía funciona sin servidor y sin cuentas: tus favoritos y playlists se guardan en este dispositivo. No trae ninguna clave incluida: pega aquí tus propias claves gratuitas de YouTube y Jamendo (pasos en la guía de inicio). Se guardan solo en tu dispositivo, no se comparten con nadie y no debes pasarlas a otra persona.'),
    el('h2', {}, '1. Clave de YouTube (búsqueda y reproducción)'),
    el('p', { class: 'sub' }, 'Entra en ', ext('https://console.cloud.google.com', 'console.cloud.google.com'), ', activa «YouTube Data API v3» y crea una clave de API. La cuota gratuita da para unas 100 búsquedas al día; «Para ti» guarda sus resultados 12 horas para gastar poca.'),
    el('div', { class: 'field' }, el('label', { for: 'k-youtube' }, 'YouTube API key'), yt),
    el('h2', {}, '2. Clave de Jamendo (respaldo, letras y descargas)'),
    el('p', { class: 'sub' }, 'Entra en ', ext('https://devportal.jamendo.com', 'devportal.jamendo.com'), ', crea una aplicación gratuita y copia su «client_id».'),
    el('div', { class: 'field' }, el('label', { for: 'k-jamendo' }, 'Jamendo client_id'), jam),
    el('h2', {}, 'Tu nombre en la app'),
    el('div', { class: 'field' }, el('label', { for: 'k-profile' }, 'Nombre'), prof),
    el('div', { class: 'modal-actions settings-actions' },
      el('button', { class: 'btn', onclick: () => { jam.value = ''; yt.value = ''; save(); } }, 'Borrar mis claves'),
      el('button', { class: 'btn primary', onclick: save }, 'Guardar ajustes')),
    el('h2', {}, T().langTitle),
    (() => {
      const mk = (label, opts, val, key) => {
        const sel = el('select', { 'aria-label': label });
        for (const [v, name] of Object.entries(opts)) sel.append(el('option', { value: v }, name));
        sel.value = val;
        sel.addEventListener('change', () => { LS.set(key, sel.value); applyLang(); toast(T().saved); renderSettings(); });
        return el('div', { class: 'field' }, el('label', {}, label), sel);
      };
      return el('div', {},
        mk(T().appLang, APP_LANGS, appLang(), 'lang'),
        mk(T().lyricsLang, LYRICS_LANGS, lyricsLang(), 'lyricsLang'),
        el('p', { class: 'sub' }, T().langNote));
    })(),
    el('h2', {}, 'Reproducción'),
    (() => {
      const auto = el('input', { type: 'checkbox' }); auto.checked = P.autoplay;
      auto.addEventListener('change', () => { P.autoplay = auto.checked; LS.set('autoplay', P.autoplay); toast(P.autoplay ? 'Autoplay activado' : 'Autoplay desactivado'); });
      return el('label', { class: 'check-row' }, auto, el('span', {}, 'Autoplay: al acabar la lista, seguir con radio parecida'));
    })(),
    el('p', { class: 'sub' }, 'Repetir y el temporizador de sueño están en los botones 🔁 y 🌙 del reproductor. La cola se ve con el botón ☰.'),
    el('h2', {}, 'Estilos para «Para ti»'),
    el('p', { class: 'sub' }, 'Elige los que te gusten y aparecerán estanterías de cada estilo en el inicio.'),
    styleChips(),
    el('h2', {}, 'Copia de seguridad'),
    el('p', { class: 'sub' }, 'Guarda tus favoritos, playlists, podcasts seguidos y gustos en un código de texto, y restáuralo en otro móvil o tras reinstalar. No incluye tus claves.'),
    bkArea, bkStatus,
    el('div', { class: 'modal-actions settings-actions' }, bkCopy, bkRestore),
    el('div', { class: 'notice' }, 'Consejo: YouTube es la fuente principal y su vídeo nunca se muestra, solo suena. Jamendo es el respaldo y la única fuente con letras y descargas permitidas por el artista.'));
}

// ---------- Rutas ----------
const routeName = () => {
  const h = location.hash || '#/';
  if (h.startsWith('#/reconocer')) return 'reconocer';
  if (h.startsWith('#/tv')) return 'tv';
  if (h.startsWith('#/series')) return 'series';
  if (h.startsWith('#/library')) return 'library';
  if (h.startsWith('#/history')) return 'history';
  if (h.startsWith('#/playlist/')) return 'playlist';
  if (h.startsWith('#/settings')) return 'settings';
  if (h.startsWith('#/radio')) return 'radio';
  if (h.startsWith('#/podcast/')) return 'podcast';
  if (h.startsWith('#/podcasts')) return 'podcasts';
  return 'home';
};
// Reconocer canción: la escucha la hace el sistema o Shazam; aquí se busca el resultado.
const RECO = {
  es: { btn: '🎤 Reconocer', title: '🎤 Reconocer canción', h1: '1. Que la escuche tu móvil',
    ios: 'En el iPhone: abre el Centro de control, pulsa +, «Añadir un control» y elige «Reconocer música». Después solo tienes que tocar ese botón. También puedes preguntar a Siri qué canción suena.',
    android: 'Abre Shazam y deja que escuche. También puedes usar «Buscar una canción» en la app de Google.', open: 'Abrir Shazam', h2: '2. Escúchala aquí', hint: 'Escribe o pega el título que te haya salido.', ph: 'Título y artista', go: 'Escuchar',
    tabs: { home: 'Inicio', radio: 'Radio', tv: 'TV', series: 'Series', podcasts: 'Podcasts', library: 'Mi música' } },
  en: { btn: '🎤 Identify', title: '🎤 Identify a song', h1: '1. Let your phone listen',
    ios: 'On iPhone: open Control Center, tap +, “Add a Control” and choose “Recognize Music”. Then just tap that button. You can also ask Siri what song is playing.',
    android: 'Open Shazam and let it listen. You can also use “Search a song” in the Google app.', open: 'Open Shazam', h2: '2. Play it here', hint: 'Type or paste the title you got.', ph: 'Title and artist', go: 'Play',
    tabs: { home: 'Home', radio: 'Radio', tv: 'TV', series: 'Series', podcasts: 'Podcasts', library: 'My music' } },
  ru: { btn: '🎤 Узнать', title: '🎤 Распознать песню', h1: '1. Пусть телефон послушает',
    ios: 'На iPhone: откройте Пункт управления, нажмите +, «Добавить элемент управления» и выберите «Распознавание музыки». Затем просто нажимайте эту кнопку. Можно также спросить Siri, какая песня играет.',
    android: 'Откройте Shazam и дайте ему послушать. Можно также использовать поиск песни в приложении Google.', open: 'Открыть Shazam', h2: '2. Слушайте здесь', hint: 'Введите или вставьте название.', ph: 'Название и исполнитель', go: 'Слушать',
    tabs: { home: 'Главная', radio: 'Радио', tv: 'ТВ', series: 'Сериалы', podcasts: 'Подкасты', library: 'Музыка' } },
};
function renderRecognize() {
  ++viewToken;
  const r = RECO[appLang()];
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const href = ios ? 'https://apps.apple.com/app/id284993459' : 'https://play.google.com/store/apps/details?id=com.shazam.android';
  const input = el('input', { type: 'search', placeholder: r.ph, 'aria-label': r.ph, maxlength: 100 });
  const form = el('form', { class: 'searchbar', role: 'search', onsubmit: (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) { input.focus(); return; }
    pushRecent(q);
    state.search = { q, source: 'auto', data: null };
    location.hash = '#/';
  } }, el('div', { class: 'sbox' }, input), el('button', { class: 'btn primary', type: 'submit' }, r.go));
  $('#main').replaceChildren(el('h1', {}, r.title),
    el('section', { class: 'rec-step' }, el('h2', {}, r.h1), el('p', {}, ios ? r.ios : r.android), extLink(href, r.open, 'btn primary')),
    el('section', { class: 'rec-step' }, el('h2', {}, r.h2), el('p', {}, r.hint), form));
}

function renderRoute() {
  renderSidebar();
  const r = routeName();
  if (r === 'library') renderLibrary();
  else if (r === 'history') renderHistory();
  else if (r === 'tv') renderTV();
  else if (r === 'reconocer') renderRecognize();
  else if (r === 'series') renderSeries();
  else if (r === 'playlist') renderPlaylist();
  else if (r === 'settings') renderSettings();
  else if (r === 'radio') renderRadio();
  else if (r === 'podcasts') renderPodcasts();
  else if (r === 'podcast') renderPodcast();
  else renderHome();
  markCurrent();
}

$('#import-playlist').addEventListener('click', importPlaylistModal);

// ====================================================================
// Melodía 1.7 — al pulsar la pista que suena: letra (con traducción al español),
// álbum de la canción, artista con todos sus álbumes y radio del artista.
// Metadatos: Deezer (sin clave, por JSONP). Letras: LRCLIB y lyrics.ovh.
// Traducción: Google Translate (gtx) y MyMemory como respaldo.
// Las canciones de álbum/radio se buscan en YouTube justo al reproducirlas.
// ====================================================================

const normT = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

// ---------- Deezer ----------
const dzMem = new Map();
async function dz(path, params = {}) {
  const key = path + '|' + JSON.stringify(params);
  if (dzMem.has(key)) return dzMem.get(key);
  const u = 'https://api.deezer.com' + path + '?' + new URLSearchParams({ ...params, output: 'jsonp' });
  let d;
  try { d = await jsonp(u, 'callback', 9000); } catch { throw new Error('No pude conectar con Deezer para los datos del artista. Revisa tu conexión.'); }
  if (d && d.error) throw new Error('Deezer: ' + (d.error.message || 'error'));
  dzMem.set(key, d);
  if (dzMem.size > 200) dzMem.delete(dzMem.keys().next().value);
  return d;
}
const lazyFrom = (d, extra = {}) => ({
  id: 'dz:' + d.id, source: 'youtube', lazy: true, downloadAllowed: false,
  title: strOf(d.title_short || d.title, 150),
  artist: strOf((d.artist && d.artist.name) || extra.artist || '', 100),
  image: cleanUrlAny((d.album && (d.album.cover_medium || d.album.cover)) || extra.image),
  duration: Number(d.duration) || 0,
  albumId: (d.album && d.album.id) || extra.albumId || null,
});

// Una pista «perezosa» (de Deezer) se busca en YouTube solo al reproducirla.
async function resolveLazy(t) {
  if (!t.lazy) return t;
  if (t._p) return t._p;
  t._p = (async () => {
    const q = `${t.artist} ${t.title}`.trim();
    const res = await cachedLS('r|' + q.toLowerCase(), 30 * 24 * 3600e3, async () => {
      const list = await youtubeSearchL(q);
      if (!list.length) { const e = new Error(`No encontré «${t.title}» en YouTube.`); e.skip = true; throw e; }
      const nt = normT(t.title);
      const best = list.find((x) => normT(x.title).includes(nt)) || list[0];
      return { videoId: best.videoId, image: best.image };
    });
    const old = t.id;
    Object.assign(t, { id: 'yt:' + res.videoId, videoId: res.videoId, image: t.image || res.image });
    delete t.lazy; delete t._p;
    document.querySelectorAll('.track').forEach((r) => { if (r.dataset.id === old) r.dataset.id = t.id; });
    return t;
  })();
  try { return await t._p; } catch (e) { delete t._p; throw e; }
}
async function ensureResolved(t) {
  if (!t.lazy) return true;
  try { await resolveLazy(t); return true; } catch (e) { toast(e.message); return false; }
}
// Quita cachés caducadas para no llenar el almacenamiento.
(function pruneCache() {
  try {
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith('melodia:sc:')) continue;
      let v = null; try { v = JSON.parse(localStorage.getItem(k)); } catch { /* corrupta */ }
      if (!v || !(v.exp > Date.now())) localStorage.removeItem(k);
    }
  } catch { /* ignorar */ }
})();

// ---------- Artista, álbum y radio ----------
const artistGuess = new Map();
async function findArtist(t) {
  const k = t.id + '|' + t.artist;
  if (artistGuess.has(k)) return artistGuess.get(k);
  const names = [cleanArtist(t.artist)];
  const m = String(t.title).match(/^(.{2,60}?)\s[-–]\s/);
  if (m) names.push(m[1].trim());
  let found = null;
  for (const name of names.filter(Boolean)) {
    const r = await dz('/search/artist', { q: name, limit: 5 });
    const list = r.data || [];
    found = list.find((a) => normT(a.name) === normT(name));
    if (found) break;
  }
  if (!found && names[0]) found = ((await dz('/search/artist', { q: names[0], limit: 1 })).data || [])[0] || null;
  artistGuess.set(k, found);
  return found;
}
async function artistAlbums(id) {
  const all = [];
  for (let index = 0; index < 300; index += 100) {
    const r = await dz(`/artist/${id}/albums`, { limit: 100, index });
    all.push(...(r.data || []));
    if (!r.next) break;
  }
  const seen = new Set();
  return all.filter((a) => { const k = normT(a.title) + '|' + (a.record_type || ''); if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => String(b.release_date).localeCompare(String(a.release_date)));
}
function cleanSongTitle(title, artist) {
  let s = String(title).replace(/\s*[(\[][^)\]]*[)\]]/g, '').replace(/\s*\b(official|oficial|lyrics?|letra|videoclip|video clip)\b.*$/i, '').trim();
  const p = s.split(/\s[-–]\s/);
  if (p.length >= 2) {
    if (normT(p[0]) === normT(artist)) s = p.slice(1).join(' - ');
    else if (/remaster|live|version|mono|stereo|edit|mix|radio|\d{4}/i.test(p.slice(1).join(' '))) s = p[0];
  }
  return s.trim();
}
async function findAlbumOf(t) {
  if (t.albumId) return { id: t.albumId };
  const artist = cleanArtist(t.artist); const title = cleanSongTitle(t.title, artist);
  let r = await dz('/search/track', { q: `artist:"${artist}" track:"${title}"`, limit: 5 });
  let hit = (r.data || [])[0];
  if (!hit) { r = await dz('/search/track', { q: `${artist} ${title}`, limit: 5 }); hit = (r.data || [])[0]; }
  return hit && hit.album ? { id: hit.album.id } : null;
}

async function fetchArtistRadioTracks(a) {
  let tracks = [];
  try { tracks = ((await dz(`/artist/${a.id}/radio`)).data || []).map((d) => lazyFrom(d)); } catch { /* respaldo abajo */ }
  if (tracks.length < 10) {
    try {
      const rel = ((await dz(`/artist/${a.id}/related`, { limit: 8 })).data || []).slice(0, 6);
      const tops = await Promise.all([a, ...rel].map((x) => dz(`/artist/${x.id}/top`, { limit: 4 }).then((r) => (r.data || []).map((d) => lazyFrom(d))).catch(() => [])));
      tracks = tracks.concat(shuffled(tops.flat()));
    } catch { /* ignorar */ }
  }
  const seen = new Set();
  return tracks.filter((t) => { const k = normT(t.title) + normT(t.artist); if (seen.has(k)) return false; seen.add(k); return true; });
}
async function fetchRadioTracks(t) {
  const a = await findArtist(t);
  if (!a) return [];
  const tracks = await fetchArtistRadioTracks(a);
  const cur = normT(t.title) + normT(cleanArtist(t.artist));
  return tracks.filter((x) => normT(x.title) + normT(x.artist) !== cur);
}
async function startArtistRadio(a) {
  toast('Creando la radio de ' + a.name + '…');
  const tracks = await fetchArtistRadioTracks(a);
  if (!tracks.length) { toast('No pude crear la radio de ese artista.'); return; }
  playList(tracks, 0);
  toast('Radio de ' + a.name + ': música parecida');
}

// ---------- Letras y traducción ----------
const lyricsMem = new Map();
const stripLrc = (s) => String(s || '').replace(/^\s*(\[\d+:\d+(?:\.\d+)?\]\s*)+/gm, '');
function parseLrc(s) {
  const out = []; let offset = 0;
  for (const raw of String(s || '').split(/\r?\n/)) {
    const off = raw.match(/^\s*\[offset:\s*([+-]?\d+)\]/i);
    if (off) { offset = Number(off[1]) / 1000; continue; }
    const times = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    if (!times.length) continue;
    const text = raw.replace(/\[\d+:\d+(?:\.\d+)?\]/g, '').trim();
    for (const m of times) out.push({ time: Math.max(0, Number(m[1]) * 60 + Number(m[2]) + offset), text });
  }
  return out.sort((a, b) => a.time - b.time);
}
async function fetchLyrics(t) {
  if (lyricsMem.has(t.id)) return lyricsMem.get(t.id);
  const cached = LS.get('lyricsCache', {});
  if (cached[t.id] && cached[t.id].text) { lyricsMem.set(t.id, cached[t.id]); return cached[t.id]; }
  const artist = cleanArtist(t.artist); const title = cleanSongTitle(t.title, artist);
  const lrc = async (params) => {
    try {
      const r = await fetch('https://lrclib.net/api/search?' + new URLSearchParams(params));
      if (!r.ok) return null;
      const hits = (await r.json()) || [];
      const hit = hits.find((x) => x.syncedLyrics) || hits.find((x) => x.plainLyrics);
      if (!hit) return null;
      const synced = hit.syncedLyrics ? parseLrc(hit.syncedLyrics) : null;
      const text = (hit.plainLyrics || stripLrc(hit.syncedLyrics)).trim();
      return text ? { text, synced: synced && synced.length ? synced : null, from: 'LRCLIB' } : null;
    } catch { return null; }
  };
  let res = null;
  const pref = lyricsLang();
  if (pref !== 'original') res = await lrc({ q: `${artist} ${title} ${LYRICS_LANGS[pref]}` });
  if (!res) res = await lrc({ track_name: title, artist_name: artist });
  if (!res || !res.synced) {
    const alt = await lrc({ q: `${artist} ${title}` });
    if (alt && (alt.synced || !res)) res = alt;
  }
  if ((!res || !res.synced) && t.source === 'jamendo') {
    try {
      const r = await api('/lyrics?id=' + encodeURIComponent(t.id));
      if (r.lyrics && !res) res = { text: r.lyrics, synced: null, from: 'Jamendo (publicada por el artista)' };
    } catch { /* seguir */ }
  }
  if (!res) {
    try {
      const r = await fetch(`https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`);
      if (r.ok) { const j = await r.json(); if (j && j.lyrics) res = { text: String(j.lyrics).replace(/\r/g, '').trim(), synced: null, from: 'lyrics.ovh' }; }
    } catch { /* sin letra */ }
  }
  if (res) {
    lyricsMem.set(t.id, res);
    try {
      const all = LS.get('lyricsCache', {});
      all[t.id] = { text: res.text.slice(0, 20000), synced: res.synced, from: res.from, ts: Date.now() };
      const ids = Object.keys(all);
      if (ids.length > 50) ids.sort((a, b) => (all[a].ts || 0) - (all[b].ts || 0)).slice(0, ids.length - 50).forEach((x) => delete all[x]);
      LS.set('lyricsCache', all);
    } catch { /* sin espacio */ }
  }
  return res;
}
async function gtx(text) {
  const r = await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=es&dt=t&q=' + encodeURIComponent(text));
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  return { text: (j[0] || []).map((s) => s[0] || '').join(''), lang: j[2] };
}
async function myMemory(text) {
  const r = await fetch('https://api.mymemory.translated.net/get?langpair=' + encodeURIComponent('Autodetect|es') + '&q=' + encodeURIComponent(text.slice(0, 450)));
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  return String((j.responseData && j.responseData.translatedText) || '');
}
async function translateLines(lines) {
  const out = new Array(lines.length).fill('');
  const idx = lines.map((l, i) => (l.trim() ? i : -1)).filter((i) => i >= 0);
  const chunks = []; let chunk = []; let len = 0;
  for (const i of idx) {
    if (len + lines[i].length > 1200 && chunk.length) { chunks.push(chunk); chunk = []; len = 0; }
    chunk.push(i); len += lines[i].length + 1;
  }
  if (chunk.length) chunks.push(chunk);
  let lang = null; let failed = 0;
  for (const ch of chunks) {
    const src = ch.map((i) => lines[i].trim());
    let res = null;
    try { const g = await gtx(src.join('\n')); lang = lang || g.lang; const parts = g.text.replace(/\n+$/, '').split('\n').map((x) => x.trim()); if (parts.length === src.length) res = parts; } catch { /* línea a línea */ }
    if (lang === 'es') return { out, lang };
    if (!res) {
      res = [];
      for (const s of src) {
        try { res.push((await gtx(s)).text.trim()); }
        catch { try { res.push(await myMemory(s)); } catch { res.push(''); failed++; } }
      }
    }
    ch.forEach((i, k) => { out[i] = res[k] || ''; });
  }
  return { out, lang, failed };
}

// ---------- Panel «Ahora suena» ----------
const N = { el: null, tab: LS.get('nowtab', 'lyrics'), tok: 0, key: null, sub: null, override: null };
const nowKey = (t) => normT(t.title) + '|' + normT(t.artist);
const nowOpen = () => !!(N.el && !N.el.hidden);

function nowEnsure() {
  if (N.el) return;
  N.head = el('div', { class: 'sheet-bar' });
  N.tabs = el('div', { class: 'tabs', role: 'tablist' }, ...[['lyrics', 'Letra'], ['queue', 'Cola'], ['album', 'Álbum'], ['artist', 'Artista']].map(([k, label]) =>
    el('button', { type: 'button', class: 'tab', role: 'tab', 'data-tab': k, onclick: () => { N.sub = null; setTab(k); } }, label)));
  N.body = el('div', { class: 'sheet-body', tabindex: '0' });
  N.el = el('section', { class: 'sheet', id: 'sheet', role: 'dialog', 'aria-label': 'Ahora suena', hidden: true }, N.head, N.tabs, N.body);
  document.body.append(N.el);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nowOpen() && !$('#modal-root').children.length) closeNow(); });
}
function paintHead() {
  const t = current(); if (!t) return;
  N.head.replaceChildren(
    t.image ? el('img', { src: t.image, alt: '' }) : el('div', { class: 'sheet-ph' }),
    el('div', { class: 'who' }, el('div', { class: 'sheet-title' }, t.title), el('div', { class: 'sheet-artist' }, t.artist)),
    el('button', { type: 'button', class: 'btn small primary', title: 'Radio con música parecida', onclick: radioFromCurrent }, '📻 Radio'),
    el('button', { type: 'button', class: 'btn small', onclick: closeNow }, 'Cerrar'));
}
function openNow(tab) {
  if (!current()) { toast('Reproduce una canción primero.'); return; }
  nowEnsure();
  N.el.hidden = false; $('#btn-lyrics').setAttribute('aria-pressed', 'true');
  paintHead(); N.sub = null; setTab(tab || N.tab);
}
function closeNow() { if (N.el) N.el.hidden = true; $('#btn-lyrics').setAttribute('aria-pressed', 'false'); }
function toggleNow(tab) { if (nowOpen() && N.tab === tab) closeNow(); else openNow(tab); }
function setTab(tab) {
  N.tab = tab; LS.set('nowtab', tab); N.key = current() ? nowKey(current()) : null;
  N.tabs.querySelectorAll('.tab').forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
  renderTab();
}
function refreshNow() {
  if (!nowOpen()) return;
  const t = current();
  if (!t) { closeNow(); return; }
  paintHead();
  const key = nowKey(t);
  if (key === N.key) return;
  N.key = key;
  // Si estás viendo un álbum y la pista nueva es de ese mismo álbum, no se recarga la vista.
  if (N.sub && t.albumId && String(t.albumId) === String(N.sub.albumId)) return;
  N.sub = null; N.override = null; renderTab();
}
async function radioFromCurrent() {
  const t = current(); if (!t) return;
  try {
    const a = N.override || await findArtist(t);
    if (!a) { toast('No encontré a este artista para crear la radio.'); return; }
    startArtistRadio(a);
  } catch (e) { toast(e.message); }
}
function renderTab() {
  const t = current(); if (!t) return;
  const tok = ++N.tok; const body = N.body;
  body.scrollTop = 0;
  body.replaceChildren(el('div', { class: 'empty' }, 'Cargando…'));
  const guard = (fn) => fn().catch((e) => { if (tok === N.tok) body.replaceChildren(el('div', { class: 'notice warn' }, e.message)); });
  if (N.tab === 'lyrics') guard(() => lyricsTab(body, tok, t));
  else if (N.tab === 'queue') queueTab(body);
  else if (N.tab === 'album') guard(() => albumTab(body, tok, t));
  else guard(() => artistTab(body, tok, t));
}

function queueTab(body) {
  const parts = [el('div', { class: 'ly-bar' },
    el('span', { class: 'sub' }, `${P.queue.length} en la cola · Repetir: ${P.repeat === 'one' ? 'esta canción' : P.repeat === 'all' ? 'la lista' : 'no'} · Autoplay: ${P.autoplay ? 'sí' : 'no'}${P.sleep ? ' · 🌙 para ' + sleepLabel() : ''}`))];
  const list = el('div', { class: 'tracks' });
  P.queue.forEach((t, idx) => {
    const isCur = idx === P.i;
    const actions = el('div', { class: 't-actions' });
    if (!isCur) {
      const up = el('button', { class: 'icon-btn', title: 'Subir en la cola', 'aria-label': 'Subir en la cola' }, '↑');
      up.disabled = idx <= P.i + 1;
      up.addEventListener('click', (e) => { e.stopPropagation(); [P.queue[idx - 1], P.queue[idx]] = [P.queue[idx], P.queue[idx - 1]]; queueTab(body); });
      const down = el('button', { class: 'icon-btn', title: 'Bajar en la cola', 'aria-label': 'Bajar en la cola' }, '↓');
      down.disabled = idx >= P.queue.length - 1;
      down.addEventListener('click', (e) => { e.stopPropagation(); [P.queue[idx + 1], P.queue[idx]] = [P.queue[idx], P.queue[idx + 1]]; queueTab(body); });
      const rm = el('button', { class: 'icon-btn', title: 'Quitar de la cola', 'aria-label': 'Quitar de la cola' }, '✕');
      rm.addEventListener('click', (e) => { e.stopPropagation(); P.queue.splice(idx, 1); if (idx < P.i) P.i--; queueTab(body); });
      actions.append(up, down, rm);
    } else actions.append(el('span', { class: 'badge' }, '♪ suena ahora'));
    const row = el('div', { class: 'track' + (isCur ? ' current' : idx < P.i ? ' played' : ''), tabindex: '0', role: 'button', 'aria-label': `Reproducir ${t.title}` },
      el('div', { class: 't-num' }, String(idx + 1)),
      t.image ? el('img', { class: 't-cover', src: t.image, alt: '', loading: 'lazy' }) : el('div', { class: 't-cover' }),
      el('div', { class: 't-info' }, el('div', { class: 't-title' }, t.title), el('div', { class: 't-artist' }, t.artist)),
      el('span', { class: 'badge ' + srcClass(t.source) }, srcLabel(t.source)), actions);
    row.addEventListener('click', () => { if (!isCur) playAt(idx); });
    list.append(row);
  });
  parts.push(list, el('p', { class: 'sub' }, 'Toca una canción para saltar a ella. Con ↑ ↓ reordenas lo que viene después; la que suena no se mueve.'));
  body.replaceChildren(...parts);
}
async function lyricsTab(body, tok, t) {
  const res = await fetchLyrics(t);
  if (tok !== N.tok) return;
  if (!res) { body.replaceChildren(el('div', { class: 'empty' }, 'No encontré la letra de esta canción.')); return; }
  const synced = Array.isArray(res.synced) && res.synced.length ? res.synced : null;
  const lines = synced ? synced.map((x) => x.text) : res.text.split('\n').map((l) => l.replace(/\s+$/, ''));
  let tr = null; let showEs = false; let activeIdx = -1; let userScrollUntil = 0;
  const box = el('div', { class: 'ly' + (synced ? ' synced' : '') });
  const status = el('span', { class: 'sub' }, synced ? 'Letra sincronizada: toca una línea para saltar ahí.' : '');
  const btn = el('button', { type: 'button', class: 'btn small primary' }, 'Traducir al español');
  const paint = () => {
    box.replaceChildren();
    lines.forEach((l, i) => {
      if (!l.trim()) { box.append(el('div', { class: 'ly-gap' })); return; }
      const line = el('div', { class: 'ly-line' + (synced ? ' tap' : ''), 'data-i': String(i) }, l);
      if (synced) line.addEventListener('click', () => { seekTo(synced[i].time); if (!P.playing) togglePlay(); });
      box.append(line);
      if (showEs && tr && tr.out[i]) box.append(el('div', { class: 'ly-es', 'data-es': String(i) }, tr.out[i]));
    });
    btn.textContent = showEs ? 'Ver solo el original' : 'Traducir al español';
    activeIdx = -1;
  };
  btn.addEventListener('click', async () => {
    if (showEs) { showEs = false; paint(); return; }
    if (!tr) {
      btn.disabled = true; status.textContent = 'Traduciendo…';
      try { tr = await translateLines(lines); } catch { tr = null; }
      btn.disabled = false;
      if (tok !== N.tok) return;
      if (!tr) { status.textContent = 'No pude traducir ahora. Inténtalo de nuevo.'; return; }
      if (tr.lang === 'es') { status.textContent = 'La letra ya está en español.'; tr = null; return; }
      status.textContent = tr.failed ? `Traducción parcial (${tr.failed} líneas sin traducir).` : 'Traducción automática, puede no ser exacta.';
    }
    showEs = true; paint();
  });
  paint();
  body.replaceChildren(el('div', { class: 'ly-bar' }, btn, status), box, el('p', { class: 'sub' }, 'Letra: ' + res.from));
  if (synced) {
    const onUserScroll = () => { userScrollUntil = Date.now() + 5000; };
    body.addEventListener('wheel', onUserScroll, { passive: true });
    body.addEventListener('touchmove', onUserScroll, { passive: true });
    const timer = setInterval(() => {
      if (tok !== N.tok || !nowOpen() || N.tab !== 'lyrics' || !box.isConnected) { clearInterval(timer); return; }
      const pos = currentPos();
      let idx = -1;
      for (let i = 0; i < synced.length; i++) { if (synced[i].time <= pos + 0.15) idx = i; else break; }
      if (idx === activeIdx) return;
      activeIdx = idx;
      box.querySelectorAll('.ly-line').forEach((n) => n.classList.toggle('active', Number(n.dataset.i) === idx));
      box.querySelectorAll('.ly-es').forEach((n) => n.classList.toggle('active', Number(n.dataset.es) === idx));
      if (idx >= 0 && Date.now() > userScrollUntil) {
        const node = box.querySelector(`.ly-line[data-i="${idx}"]`);
        if (node) node.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }, 250);
  }
}

function albumCard(a, onOpen) {
  const year = String(a.release_date || '').slice(0, 4);
  const card = el('button', { type: 'button', class: 'pcard albumcard', title: a.title },
    a.cover_medium ? el('img', { src: a.cover_medium, alt: '', loading: 'lazy' }) : el('div', { class: 'pcover' }),
    el('div', { class: 'pname' }, a.title), el('div', { class: 'pauthor' }, [year, a.record_type === 'single' ? 'Sencillo' : a.record_type === 'ep' ? 'EP' : ''].filter(Boolean).join(' · ')));
  card.addEventListener('click', onOpen);
  return card;
}

async function showAlbum(body, tok, albumId, back) {
  body.replaceChildren(el('div', { class: 'empty' }, 'Cargando álbum…'));
  N.sub = { albumId };
  const a = await dz('/album/' + albumId);
  if (tok !== N.tok) return;
  let rows = (a.tracks && a.tracks.data) || [];
  if (!rows.length) rows = (await dz(`/album/${albumId}/tracks`, { limit: 200 })).data || [];
  const cover = a.cover_medium || a.cover;
  const cur = current();
  const tracks = rows.map((d) => {
    const t = lazyFrom(d, { image: cover, albumId, artist: a.artist && a.artist.name });
    if (cur && normT(t.title) === normT(cleanSongTitle(cur.title, cleanArtist(cur.artist)))) t.note = '♪ suena ahora';
    return t;
  });
  const year = String(a.release_date || '').slice(0, 4);
  body.replaceChildren(
    ...[back ? el('button', { type: 'button', class: 'btn small', onclick: back }, '← Volver') : null,
      el('div', { class: 'pl-head' },
        cover ? el('img', { class: 'pl-cover', src: cover, alt: '' }) : null,
        el('div', {}, el('h2', {}, a.title), el('p', { class: 'sub' }, [a.artist && a.artist.name, year, `${tracks.length} canciones`].filter(Boolean).join(' · '))),
        tracks.length ? el('div', { class: 'pl-actions' },
          el('button', { class: 'btn primary', onclick: () => playList(tracks, 0) }, '▶ Reproducir álbum'),
          el('button', { class: 'btn', onclick: () => playShuffled(tracks) }, '🔀')) : null),
      tracks.length ? trackList(tracks) : el('div', { class: 'empty' }, 'No hay canciones en este álbum.'),
      el('p', { class: 'sub' }, 'Cada canción se busca en YouTube cuando la reproduces.')].filter(Boolean));
}

async function albumTab(body, tok, t) {
  const alb = await findAlbumOf(t);
  if (tok !== N.tok) return;
  if (!alb) { body.replaceChildren(el('div', { class: 'empty' }, 'No encontré el álbum de esta canción.')); return; }
  await showAlbum(body, tok, alb.id, null);
}

async function artistTab(body, tok, t) {
  const a = N.override || await findArtist(t);
  if (tok !== N.tok) return;
  const search = el('form', { class: 'searchbar', onsubmit: async (e) => {
    e.preventDefault();
    const q = input.value.trim(); if (!q) return;
    try {
      const r = (await dz('/search/artist', { q, limit: 6 })).data || [];
      list.replaceChildren(...(r.length ? r.map((x) => el('button', { type: 'button', class: 'chip', onclick: () => { N.override = x; N.sub = null; renderTab(); } }, x.name)) : [el('span', { class: 'sub' }, 'Sin resultados.')]));
    } catch (ex) { toast(ex.message); }
  } });
  const input = el('input', { type: 'search', placeholder: '¿No es este artista? Búscalo aquí', maxlength: 80, 'aria-label': 'Buscar otro artista' });
  const list = el('div', { class: 'chips' });
  search.append(el('div', { class: 'sbox' }, input), el('button', { class: 'btn', type: 'submit' }, 'Buscar'));
  if (!a) { body.replaceChildren(el('div', { class: 'empty' }, 'No encontré a este artista.'), search, list); return; }

  const [topR, albums] = await Promise.all([dz(`/artist/${a.id}/top`, { limit: 10 }), artistAlbums(a.id)]);
  if (tok !== N.tok) return;
  const top = (topR.data || []).map((d) => lazyFrom(d));
  const show = () => renderArtist();
  function renderArtist() {
    N.sub = null;
    const sect = (title, items) => items.length ? [el('h2', {}, `${title} (${items.length})`), el('div', { class: 'pgrid' }, ...items.map((al) => albumCard(al, () => showAlbum(body, N.tok, al.id, show).catch((e) => body.replaceChildren(el('div', { class: 'notice warn' }, e.message)))))) ] : [];
    const kind = (k) => albums.filter((x) => (x.record_type || 'album') === k);
    const rest = albums.filter((x) => !['album', 'ep', 'single'].includes(x.record_type || 'album'));
    body.replaceChildren(...[
      el('div', { class: 'ahead' },
        a.picture_medium ? el('img', { src: a.picture_medium, alt: '' }) : null,
        el('div', {}, el('h2', {}, a.name), el('p', { class: 'sub' }, a.nb_fan ? `${Number(a.nb_fan).toLocaleString('es-ES')} seguidores` : ''),
          el('button', { type: 'button', class: 'btn primary', onclick: () => startArtistRadio(a) }, '📻 Radio de ' + a.name))),
      search, list,
      top.length ? el('h2', {}, 'Éxitos') : null,
      top.length ? el('div', { class: 'tracks' }, ...top.map((x, i) => trackRow(x, i, top))) : null,
      ...sect('Álbumes', kind('album')), ...sect('EP', kind('ep')), ...sect('Sencillos', kind('single')), ...sect('Otros', rest),
      el('p', { class: 'sub' }, 'Datos de Deezer. Cada canción se busca en YouTube cuando la reproduces.')].filter(Boolean));
  }
  renderArtist();
}

// Pulsar la pista que suena abre el panel
const npBox = document.querySelector('.np');
npBox.classList.add('clickable'); npBox.setAttribute('role', 'button'); npBox.setAttribute('tabindex', '0'); npBox.setAttribute('aria-label', 'Ver letra, álbum y artista de la canción que suena');
npBox.addEventListener('click', () => { if (current()) toggleNow(N.tab); });
npBox.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && current()) { e.preventDefault(); toggleNow(N.tab); } });

$('#new-playlist').addEventListener('click', newPlaylist);
window.addEventListener('hashchange', () => { toggleLyrics(false); closeNow(); renderRoute(); });

(async function boot() {
  try { state.config = await api('/config'); } catch { /* ignorar */ }
  try { state.user = (await api('/me')).user; } catch { /* ignorar */ }
  try { await loadUserData(); } catch { /* ignorar */ }
  renderRoute();
})();

/* Puente invisible con Android: avisa al servicio en primer plano y a la
   sesión multimedia nativa (coche por Bluetooth, mandos del volante).
   No cambia nada visible. */
(() => {
  if (!window.MelodiaAndroid || !window.MelodiaAndroid.playbackState) return;
  let last = '', lastSync = 0, ducked = false;
  const posSec = () => { try { return isYT() ? (P.yt && P.yt.getCurrentTime ? P.yt.getCurrentTime() : 0) : (audio.currentTime || 0); } catch (e) { return 0; } };
  const durSec = () => { try { const d = seekDur(); return d > 0 ? d : (current() && current().duration ? current().duration : 0); } catch (e) { return 0; } };
  const notify = (force) => {
    try {
      const t = current();
      const playing = !!P.playing;
      const dur = Math.round(durSec() * 1000), pos = Math.round(posSec() * 1000);
      const hasNext = P.i + 1 < P.queue.length || (P.repeat === 'all' && P.queue.length > 1), hasPrev = P.i > 0 || (P.repeat === 'all' && P.queue.length > 1);
      const key = [playing, t ? t.title : '', t ? t.artist : '', t ? (t.album || '') : '', dur, hasNext, hasPrev, t ? (t.image || '') : ''].join('|');
      const now = Date.now();
      if (force || key !== last || (playing && now - lastSync > 10000)) {
        last = key; lastSync = now;
        if (window.MelodiaAndroid.mediaState) {
          window.MelodiaAndroid.mediaState(playing, t ? t.title : '', t ? t.artist : '',
            t ? (t.album || '') : '', dur, pos, hasNext, hasPrev, t ? (t.image || '') : '');
        } else {
          window.MelodiaAndroid.playbackState(playing, t ? t.title : '', t ? t.artist : '');
        }
      }
    } catch (e) { /* ignorar */ }
  };
  setInterval(() => notify(false), 800);
  const after = () => { setTimeout(() => notify(true), 300); setTimeout(() => notify(true), 1200); };
  // Play/pausa nativos miran el estado REAL del reproductor, no P.playing:
  // así una orden repetida o con el estado desincronizado nunca invierte
  // la reproducción (toggle) ni para una canción que está sonando.
  const ytState = () => { try { return P.yt && P.yt.getPlayerState ? P.yt.getPlayerState() : -1; } catch (e) { return -1; } };
  window.__melodiaNativeToggle = () => { try { togglePlay(); } catch (e) {} after(); };
  window.__melodiaNativePlay = () => {
    try {
      if (isYT()) { if (ytState() !== 1 && P.yt && P.yt.playVideo) P.yt.playVideo(); }
      else if (audio.paused && audio.getAttribute('src')) audio.play().catch(() => {});
    } catch (e) {}
    after();
  };
  window.__melodiaNativePause = () => {
    try {
      if (isYT()) { if (ytState() === 1 && P.yt && P.yt.pauseVideo) P.yt.pauseVideo(); }
      else if (!audio.paused) audio.pause();
    } catch (e) {}
    after();
  };
  window.__melodiaNativeNext = () => { try { next(); } catch (e) {} after(); };
  window.__melodiaNativePrev = () => { try { prev(); } catch (e) {} after(); };
  window.__melodiaNativeSeek = (ms) => { try { seekTo(Math.max(0, ms / 1000)); } catch (e) {} after(); };
  // Sin duck nativo desde la 2.2: cualquier aviso antiguo solo restaura
  // el volumen completo, nunca lo baja.
  window.__melodiaNativeDuck = () => {
    ducked = false;
    try {
      audio.volume = P.volume;
      if (P.yt && P.yt.setVolume) P.yt.setVolume(P.volume * 100);
    } catch (e) {}
  };
  window.__melodiaNativeStop = () => {
    try {
      if (isYT()) { stopYT(); } else { audio.pause(); audio.removeAttribute('src'); audio.load(); }
      setPlaying(false);
    } catch (e) {}
    last = ''; notify(true);
  };
})();

try { applyLang(); } catch { /* menú aún no listo */ }
