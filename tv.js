'use strict';
/* TV por países (globo giratorio) y series coreanas. Solo enlaces a webs oficiales: se abren en su propia página. */

const yt = (h) => 'https://www.youtube.com/@' + h;
// [ISO3, país, latitud, longitud, canales [nombre, url, nota]]
const TV_COUNTRIES = [
  // Europa occidental
  ['ESP', 'España', 40, -4, [['RTVE · La 1, La 2, 24h', 'https://www.rtve.es/play/videos/directo/'], ['Telemadrid', 'https://www.telemadrid.es/'], ['Canal Sur', 'https://www.canalsur.es/'], ['3Cat (Cataluña)', 'https://www.3cat.cat/'], ['À Punt (C. Valenciana)', 'https://www.apuntmedia.es/'], ['EITB (Euskadi)', 'https://www.eitb.eus/'], ['CRTVG (Galicia)', 'https://www.crtvg.es/']]],
  ['PRT', 'Portugal', 39.5, -8, [['RTP Play', 'https://www.rtp.pt/play/direto']]],
  ['FRA', 'Francia', 47, 2.5, [['France 24 en español', 'https://www.france24.com/es/'], ['france.tv', 'https://www.france.tv/', 'Algunos programas solo en Francia'], ['Euronews en español', 'https://es.euronews.com/'], ['ARTE en español', 'https://www.arte.tv/es/']]],
  ['GBR', 'Reino Unido', 53, -2, [['BBC iPlayer', 'https://www.bbc.co.uk/iplayer', 'Solo desde Reino Unido'], ['Sky News', yt('SkyNews')]]],
  ['IRL', 'Irlanda', 53.2, -8, [['RTÉ Player', 'https://www.rte.ie/player/']]],
  ['DEU', 'Alemania', 51, 10, [['DW en español', 'https://www.dw.com/es/'], ['ARD Mediathek', 'https://www.ardmediathek.de/'], ['ZDF en directo', 'https://www.zdf.de/live-tv']]],
  ['NLD', 'Países Bajos', 52.2, 5.5, [['NPO Start', 'https://npo.nl/start']]],
  ['BEL', 'Bélgica', 50.6, 4.6, [['RTBF Auvio', 'https://auvio.rtbf.be/'], ['VRT MAX', 'https://www.vrt.be/vrtmax/']]],
  ['LUX', 'Luxemburgo', 49.7, 6.1, [['RTL Luxemburgo', 'https://www.rtl.lu/']]],
  ['CHE', 'Suiza', 46.8, 8.2, [['RTS', 'https://www.rts.ch/'], ['SRF', 'https://www.srf.ch/play/tv']]],
  ['AUT', 'Austria', 47.5, 14.5, [['ORF ON', 'https://on.orf.at/']]],
  ['ITA', 'Italia', 42.5, 12.5, [['RaiPlay', 'https://www.raiplay.it/dirette'], ['Rai News 24', 'https://www.rainews.it/']]],
  ['DNK', 'Dinamarca', 56, 9.5, [['DR TV', 'https://www.dr.dk/drtv/']]],
  ['NOR', 'Noruega', 61, 9, [['NRK TV', 'https://tv.nrk.no/']]],
  ['SWE', 'Suecia', 62, 15, [['SVT Play', 'https://www.svtplay.se/']]],
  ['FIN', 'Finlandia', 63, 26, [['Yle Areena', 'https://areena.yle.fi/tv']]],
  ['ISL', 'Islandia', 65, -19, [['RÚV', 'https://www.ruv.is/']]],
  // Europa del este y Balcanes
  ['POL', 'Polonia', 52, 19, [['TVP', 'https://vod.tvp.pl/'], ['Polsat News', 'https://www.polsatnews.pl/']]],
  ['CZE', 'Chequia', 49.8, 15.5, [['Česká televize', 'https://www.ceskatelevize.cz/']]],
  ['SVK', 'Eslovaquia', 48.7, 19.7, [['STVR', 'https://www.stvr.sk/']]],
  ['HUN', 'Hungría', 47, 19.5, [['MédiaKlikk', 'https://mediaklikk.hu/']]],
  ['ROU', 'Rumanía', 46, 25, [['TVR+', 'https://tvrplus.ro/']]],
  ['BGR', 'Bulgaria', 42.7, 25, [['BNT', 'https://bnt.bg/']]],
  ['SRB', 'Serbia', 44, 21, [['RTS', 'https://www.rts.rs/']]],
  ['HRV', 'Croacia', 45.2, 16, [['HRT', 'https://www.hrt.hr/']]],
  ['SVN', 'Eslovenia', 46, 14.8, [['RTV SLO', 'https://www.rtvslo.si/']]],
  ['BIH', 'Bosnia y Herzegovina', 44, 18, [['BHRT', 'https://bhrt.ba/']]],
  ['MNE', 'Montenegro', 42.7, 19.3, [['RTCG', 'https://rtcg.me/']]],
  ['MKD', 'Macedonia del Norte', 41.6, 21.7, [['MRT', 'https://mrt.com.mk/']]],
  ['ALB', 'Albania', 41, 20, [['RTSH', 'https://www.rtsh.al/']]],
  ['GRC', 'Grecia', 39, 22, [['ERTFLIX', 'https://www.ertflix.gr/']]],
  ['CYP', 'Chipre', 35, 33, [['RIK (CyBC)', 'https://www.rik.cy/']]],
  ['EST', 'Estonia', 58.7, 25.5, [['ERR', 'https://etv.err.ee/']]],
  ['LVA', 'Letonia', 56.9, 25, [['LSM', 'https://www.lsm.lv/']]],
  ['LTU', 'Lituania', 55.3, 24, [['LRT', 'https://www.lrt.lt/']]],
  ['MDA', 'Moldavia', 47.2, 28.5, [['Moldova 1', 'https://trm.md/']]],
  ['UKR', 'Ucrania', 49, 32, [['Suspilne Novyny (directo)', yt('suspilnenews') + '/streams'], ['FREEДОМ (en ruso, directo)', yt('FREEDOM_LIVE') + '/streams'], ['Suspilne (web)', 'https://suspilne.media/']]],
  ['BLR', 'Bielorrusia', 53.5, 28, [['Belsat (independiente)', 'https://belsat.eu/']]],
  ['RUS', 'Rusia', 56, 38, [['TV Rain · Dozhd (independiente)', 'https://tvrain.tv/'], ['Current Time (en ruso)', 'https://www.currenttime.tv/'], ['DW en ruso', 'https://www.dw.com/ru/']]],
  ['GEO', 'Georgia', 42, 43.5, [['GPB 1TV', 'https://1tv.ge/']]],
  ['ARM', 'Armenia', 40.2, 45, [['1TV Armenia', 'https://www.1tv.am/']]],
  ['AZE', 'Azerbaiyán', 40.3, 47.8, [['İTV', 'https://itv.az/']]],
  ['KAZ', 'Kazajistán', 48, 67, [['Qazaqstan TV', 'https://qazaqstan.tv/']]],
  ['TUR', 'Turquía', 39, 35, [['TRT World', 'https://www.trtworld.com/'], ['TRT İzle', 'https://www.tabii.com/']]],
  // América
  ['CAN', 'Canadá', 56, -100, [['CBC News', 'https://www.cbc.ca/news'], ['CBC Gem', 'https://gem.cbc.ca/', 'Sobre todo desde Canadá'], ['ICI Tou.tv', 'https://ici.tou.tv/']]],
  ['USA', 'Estados Unidos', 39, -98, [['PBS News', 'https://www.pbs.org/newshour/live'], ['NASA+', 'https://plus.nasa.gov/'], ['ABC News', yt('ABCNews')], ['NBC News', yt('NBCNews')], ['Bloomberg', 'https://www.bloomberg.com/live']]],
  ['MEX', 'México', 23, -102, [['Canal Once', 'https://canalonce.mx/'], ['Canal 22', 'https://www.canal22.org.mx/'], ['Milenio TV', 'https://www.milenio.com/']]],
  ['CUB', 'Cuba', 22, -79, [['Televisión Cubana', 'https://www.tvcubana.icrt.cu/']]],
  ['DOM', 'República Dominicana', 19, -70.5, [['CERTV', 'https://certv.gob.do/']]],
  ['GTM', 'Guatemala', 15.5, -90.3, [['TGW / TV Maya', 'https://www.tvmaya.gt/']]],
  ['CRI', 'Costa Rica', 10, -84, [['Teletica', 'https://www.teletica.com/']]],
  ['PAN', 'Panamá', 8.5, -80, [['SERTV', 'https://sertv.gob.pa/']]],
  ['VEN', 'Venezuela', 7, -66, [['VTV', 'https://www.vtv.gob.ve/']]],
  ['COL', 'Colombia', 4, -73, [['Señal Colombia', 'https://www.senalcolombia.tv/'], ['RTVCPlay', 'https://www.rtvcplay.co/']]],
  ['ECU', 'Ecuador', -1.5, -78.5, [['Ecuador TV', 'https://www.ecuadortv.ec/']]],
  ['PER', 'Perú', -10, -75, [['TV Perú', 'https://www.tvperu.gob.pe/']]],
  ['BRA', 'Brasil', -10, -52, [['TV Brasil', 'https://tvbrasil.ebc.com.br/'], ['TV Cultura', 'https://cultura.uol.com.br/']]],
  ['BOL', 'Bolivia', -17, -65, [['Bolivia TV', 'https://www.boliviatv.bo/']]],
  ['PRY', 'Paraguay', -23, -58, [['Paraguay TV', 'https://www.paraguaytv.gov.py/']]],
  ['URY', 'Uruguay', -33, -56, [['TNU / Canal 5', 'https://www.canal5.com.uy/']]],
  ['CHL', 'Chile', -33, -71, [['24 Horas (TVN)', 'https://www.24horas.cl/']]],
  ['ARG', 'Argentina', -36, -64, [['TV Pública', 'https://www.tvpublica.com.ar/'], ['Encuentro', 'https://encuentro.gob.ar/']]],
  // África y Oriente Próximo
  ['MAR', 'Marruecos', 31.8, -7, [['SNRT', 'https://snrtlive.ma/']]],
  ['DZA', 'Argelia', 28, 2.5, [['ENTV', 'https://www.entv.dz/']]],
  ['TUN', 'Túnez', 34, 9.5, [['Watania', 'https://www.watania1.tn/']]],
  ['SEN', 'Senegal', 14.5, -14.5, [['RTS', 'https://www.rts.sn/']]],
  ['NGA', 'Nigeria', 9, 8, [['Channels TV', 'https://www.channelstv.com/']]],
  ['KEN', 'Kenia', 0.5, 38, [['KBC', 'https://www.kbc.co.ke/']]],
  ['ZAF', 'Sudáfrica', -29, 25, [['SABC News', 'https://www.sabcnews.com/']]],
  ['ISR', 'Israel', 31.3, 34.9, [['KAN', 'https://www.kan.org.il/']]],
  ['JOR', 'Jordania', 31, 36.5, [['Al Mamlaka', 'https://www.almamlakatv.com/']]],
  ['SAU', 'Arabia Saudí', 24, 45, [['SBA', 'https://www.sba.sa/']]],
  ['ARE', 'Emiratos Árabes', 24, 54, [['Dubai TV (Awaan)', 'https://www.awaan.ae/']]],
  ['QAT', 'Catar', 25.3, 51.2, [['Al Jazeera English', 'https://www.aljazeera.com/live'], ['Al Jazeera en árabe', 'https://www.aljazeera.net/live']]],
  // Asia y Oceanía
  ['IND', 'India', 22, 79, [['DD India', yt('DDIndia')], ['WION', yt('WION')]]],
  ['CHN', 'China', 35, 103, [['CGTN en español', 'https://espanol.cgtn.com/'], ['CGTN', 'https://www.cgtn.com/tv']]],
  ['TWN', 'Taiwán', 23.8, 121, [['TaiwanPlus', 'https://www.taiwanplus.com/']]],
  ['KOR', 'Corea del Sur', 36.5, 128, [['KBS World', yt('kbsworldtv')], ['Arirang', 'https://www.arirang.com/']]],
  ['JPN', 'Japón', 36, 139, [['NHK World-Japan', 'https://www3.nhk.or.jp/nhkworld/en/live/']]],
  ['PHL', 'Filipinas', 12.5, 122.5, [['PTV', 'https://ptni.gov.ph/']]],
  ['VNM', 'Vietnam', 16, 107, [['VTVgo', 'https://vtvgo.vn/']]],
  ['THA', 'Tailandia', 15.5, 101, [['Thai PBS', 'https://www.thaipbs.or.th/live']]],
  ['IDN', 'Indonesia', -2, 113, [['TVRI', 'https://tvri.go.id/']]],
  ['AUS', 'Australia', -25, 134, [['ABC News', 'https://www.abc.net.au/news'], ['SBS On Demand', 'https://www.sbs.com.au/ondemand/']]],
  ['NZL', 'Nueva Zelanda', -42, 173, [['TVNZ+', 'https://www.tvnz.co.nz/']]],
];
const TV_BY_ID = new Map(TV_COUNTRIES.map((c) => [c[0], c]));
// Atajos: [nombre, latitud, longitud, zoom]
const TV_VIEWS = [['Mundo', 20, 0, 1], ['Europa', 50, 12, 3], ['Europa del este', 50, 30, 3.2], ['América N.', 40, -95, 1.7], ['América S.', -18, -62, 1.7], ['África', 3, 20, 1.6], ['Asia', 30, 95, 1.6], ['Oceanía', -25, 140, 1.9]];

function pauseForExternal() { if (P.playing) togglePlay(); }
function extLink(href, label, cls = 'btn') {
  return el('a', { class: cls, href, target: '_blank', rel: 'noopener noreferrer', onclick: pauseForExternal }, label);
}

const RAD = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const inRing = (lon, lat, r) => {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [x1, y1] = r[i], [x2, y2] = r[j];
    if ((y1 > lat) !== (y2 > lat) && lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
};

// Globo en <canvas> (proyección ortográfica): se arrastra para girar, pellizco o rueda para ampliar, toque para elegir.
function makeGlobe(canvas, onPick) {
  const G = { lat: 20, lon: 0, zoom: 1, sel: null, spin: !matchMedia('(prefers-reduced-motion: reduce)').matches };
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, R = 0, queued = false;

  const project = (lon, lat) => {
    const f = lat * RAD, f0 = G.lat * RAD, dl = (lon - G.lon) * RAD;
    const front = Math.sin(f0) * Math.sin(f) + Math.cos(f0) * Math.cos(f) * Math.cos(dl);
    let x = Math.cos(f) * Math.sin(dl);
    let y = Math.cos(f0) * Math.sin(f) - Math.sin(f0) * Math.cos(f) * Math.cos(dl);
    if (front < 0) { const n = Math.hypot(x, y) || 1; x /= n; y /= n; } // lo de detrás se pega al borde
    return [W / 2 + x * R, H / 2 - y * R, front >= 0];
  };
  const unproject = (px, py) => {
    const x = (px - W / 2) / R, y = (H / 2 - py) / R, rho = Math.hypot(x, y);
    if (rho > 1) return null;
    const c = Math.asin(rho), f0 = G.lat * RAD;
    const lat = rho ? Math.asin(Math.cos(c) * Math.sin(f0) + y * Math.sin(c) * Math.cos(f0) / rho) : f0;
    const lon = G.lon * RAD + Math.atan2(x * Math.sin(c), rho * Math.cos(c) * Math.cos(f0) - y * Math.sin(c) * Math.sin(f0));
    return [((lon / RAD + 540) % 360) - 180, lat / RAD];
  };
  function draw() {
    queued = false;
    const dpr = window.devicePixelRatio || 1;
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W) return;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    R = (Math.min(W, H) / 2 - 6) * G.zoom;
    ctx.beginPath(); ctx.arc(W / 2, H / 2, R, 0, 7); ctx.fillStyle = '#10314d'; ctx.fill();
    ctx.lineWidth = 0.7; ctx.strokeStyle = '#0b1c2c';
    for (const [id, rings] of WORLD) {
      ctx.beginPath();
      for (const ring of rings) {
        const pts = ring.map(([lon, lat]) => project(lon, lat));
        if (!pts.some((p) => p[2])) continue;
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
      }
      ctx.fillStyle = id === G.sel ? '#1ed760' : TV_BY_ID.has(id) ? '#3f7a58' : '#3a3f45';
      ctx.fill(); ctx.stroke();
    }
    // Nombres al ampliar
    if (G.zoom >= 2.2) {
      ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = '#000a'; ctx.fillStyle = '#fff';
      const used = [];
      for (const [id, name, lat, lon] of TV_COUNTRIES) {
        const [x, y, front] = project(lon, lat);
        if (!front || x < 0 || x > W || y < 0 || y > H) continue;
        const w = ctx.measureText(name).width;
        if (id !== G.sel && used.some((u) => Math.abs(u[0] - x) < (u[2] + w) / 2 + 2 && Math.abs(u[1] - y) < 13)) continue;
        used.push([x, y, w]); ctx.strokeText(name, x, y); ctx.fillText(name, x, y);
      }
    }
  }
  const redraw = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
  const setZoom = (z) => { G.zoom = clamp(z, 0.9, 9); redraw(); };

  const pointers = new Map();
  let moved = 0, pinch = 0, last = null;
  canvas.addEventListener('pointerdown', (e) => {
    G.spin = false; canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (pointers.size === 1) { moved = 0; last = [e.offsetX, e.offsetY]; }
    pinch = 0;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) setZoom(G.zoom * d / pinch);
      pinch = d; moved = 99;
    } else {
      const dx = e.offsetX - last[0], dy = e.offsetY - last[1];
      last = [e.offsetX, e.offsetY]; moved += Math.abs(dx) + Math.abs(dy);
      G.lon -= dx / R / RAD; G.lat = clamp(G.lat + dy / R / RAD, -85, 85); redraw();
    }
  });
  const release = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    pinch = 0;
    if (pointers.size === 1) last = [...pointers.values()][0];
    if (e.type !== 'pointerup' || pointers.size || moved > 10) return;
    const geo = unproject(e.offsetX, e.offsetY);
    if (!geo) return;
    const hit = WORLD.find(([, rings]) => rings.some((r) => inRing(geo[0], geo[1], r)));
    let id = hit && hit[0];
    // Países pequeños o toques en la costa: el país con canales más cercano (a menos de 22 px).
    if (!TV_BY_ID.has(id)) {
      let best = 22;
      for (const c of TV_COUNTRIES) {
        const [x, y, front] = project(c[3], c[2]);
        const d = Math.hypot(x - e.offsetX, y - e.offsetY);
        if (front && d < best) { best = d; id = c[0]; }
      }
    }
    if (id) onPick(id);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); G.spin = false; setZoom(G.zoom * (e.deltaY < 0 ? 1.15 : 0.87)); }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    const step = 12 / G.zoom;
    const k = { ArrowLeft: () => { G.lon -= step; }, ArrowRight: () => { G.lon += step; }, ArrowUp: () => { G.lat = clamp(G.lat + step, -85, 85); }, ArrowDown: () => { G.lat = clamp(G.lat - step, -85, 85); }, '+': () => setZoom(G.zoom * 1.4), '-': () => setZoom(G.zoom / 1.4) }[e.key];
    if (k) { e.preventDefault(); G.spin = false; k(); redraw(); }
  });

  let prev = 0;
  const tick = (now) => {
    if (!canvas.isConnected) { window.removeEventListener('resize', redraw); return; }
    const box = canvas.getBoundingClientRect();
    if (G.spin && box.width && box.bottom > 0 && box.top < innerHeight && !document.hidden) { G.lon = ((G.lon + Math.min(now - prev, 100) * 0.006 + 540) % 360) - 180; draw(); }
    prev = now;
    if (G.spin) requestAnimationFrame(tick);
  };
  window.addEventListener('resize', redraw);
  return {
    start() { redraw(); requestAnimationFrame(tick); },
    zoomBy(f) { G.spin = false; setZoom(G.zoom * f); },
    look(lat, lon, zoom) { G.spin = false; G.lat = lat; G.lon = lon; setZoom(zoom); },
    select(id) { G.sel = id; redraw(); },
    get zoom() { return G.zoom; },
  };
}

function renderTV() {
  ++viewToken;
  const canvas = el('canvas', { class: 'tv-globe', tabindex: '0', role: 'application', 'aria-label': 'Globo terráqueo. Arrastra para girar y toca un país. También puedes usar la lista de países.' });
  const panel = el('div', { 'aria-live': 'polite' });
  const sorted = [...TV_COUNTRIES].sort((a, b) => a[1].localeCompare(b[1], 'es'));
  const select = el('select', { 'aria-label': 'País' }, el('option', { value: '' }, `Lista de países (${sorted.length})`), ...sorted.map(([id, name]) => el('option', { value: id }, name)));

  function show(id) {
    const c = TV_BY_ID.get(id);
    globe.select(id);
    select.value = c ? id : '';
    if (!c) { panel.replaceChildren(el('div', { class: 'empty' }, 'Todavía no hay canales de ese país. Los países en verde sí tienen.')); return; }
    LS.set('tvCountry', id);
    panel.replaceChildren(el('h2', {}, `${c[1]} · ${c[4].length} ${c[4].length === 1 ? 'canal' : 'canales'}`), el('div', { class: 'tv-channels' },
      ...c[4].map(([name, url, note]) => el('div', { class: 'tv-channel' },
        el('div', {}, el('div', { class: 't-title' }, name), note ? el('div', { class: 't-artist' }, note) : null),
        extLink(url, '▶ Ver', 'btn primary small')))));
  }
  const globe = makeGlobe(canvas, (id) => { show(id); if (TV_BY_ID.has(id)) panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
  select.addEventListener('change', () => {
    const c = TV_BY_ID.get(select.value);
    if (!c) return;
    globe.look(c[2], c[3], Math.max(globe.zoom, 3));
    show(c[0]);
  });

  const zoomBtn = (label, text, f) => el('button', { type: 'button', class: 'tv-zoom-btn', 'aria-label': label, onclick: () => globe.zoomBy(f) }, text);
  $('#main').replaceChildren(el('h1', {}, 'TV'),
    el('p', { class: 'sub' }, 'Gira el globo con el dedo, amplía y toca un país. Cada canal se abre en su web oficial.'),
    el('div', { class: 'chips tv-zones' }, ...TV_VIEWS.map(([name, lat, lon, z]) => el('button', { type: 'button', class: 'chip', onclick: () => globe.look(lat, lon, z) }, name))),
    el('div', { class: 'tv-globe-box' }, canvas, el('div', { class: 'tv-zoom' }, zoomBtn('Ampliar', '＋', 1.5), zoomBtn('Reducir', '－', 1 / 1.5))),
    el('div', { class: 'field' }, select), panel);
  const saved = TV_BY_ID.get(LS.get('tvCountry', 'ESP')) || TV_BY_ID.get('ESP');
  show(saved[0]);
  globe.start();
}

const KDRAMAS = ['Goblin', 'Crash Landing on You', 'Descendants of the Sun', "What's Wrong with Secretary Kim", 'Healer', 'My Love from the Star'];
// [nombre, url, nota]
const SERIES_SITES = [
  ['KBS World', yt('kbsworldtv'), 'Canal de la televisión pública coreana. Algunas series con subtítulos.'],
  ['KBS Drama', yt('KBSDrama'), 'Series de KBS; muchas en coreano, a menudo fragmentos.'],
  ['MBC Drama', yt('MBCdrama'), 'Series de MBC; sobre todo fragmentos y clásicos.'],
  ['SBS Drama', yt('SBSdrama'), 'Series de SBS; sobre todo fragmentos.'],
  ['tvN Drama', yt('tvNDRAMA'), 'Fragmentos y resúmenes de series de tvN.'],
  ['JTBC Drama', yt('JTBCDrama'), 'Fragmentos y resúmenes de series de JTBC.'],
  ['Rakuten TV', 'https://www.rakuten.tv/', 'Tiene una zona gratis con anuncios; el catálogo coreano varía.'],
  ['Pluto TV', 'https://pluto.tv/', 'Gratis con anuncios; el contenido coreano varía según el país.'],
  ['Plex', 'https://watch.plex.tv/', 'Gratis con anuncios; el catálogo varía según el país.'],
];
function renderSeries() {
  ++viewToken;
  const viki = (q) => 'https://www.viki.com/search?q=' + encodeURIComponent(q);
  const input = el('input', { type: 'search', placeholder: 'Busca una serie en Viki', 'aria-label': 'Buscar en Rakuten Viki', maxlength: 80 });
  const form = el('form', { class: 'searchbar', role: 'search', onsubmit: (e) => {
    e.preventDefault();
    const q = input.value.trim(); if (!q) return;
    pauseForExternal(); window.open(viki(q), '_blank', 'noopener');
  } }, el('div', { class: 'sbox' }, input), el('button', { class: 'btn primary', type: 'submit' }, 'Buscar'));
  $('#main').replaceChildren(el('h1', {}, 'Series coreanas'),
    el('h2', {}, 'Rakuten Viki'),
    el('p', { class: 'sub' }, 'Se abre en la web de Viki. Parte del catálogo es gratis con anuncios y parte requiere suscripción; cambia según el país.'),
    form, el('div', { class: 'chips' }, ...KDRAMAS.map((t) => extLink(viki(t), t, 'chip'))),
    extLink('https://www.viki.com/', 'Abrir Rakuten Viki'),
    el('h2', {}, 'Más sitios gratuitos'),
    el('div', { class: 'tv-channels' }, ...SERIES_SITES.map(([name, url, note]) => el('div', { class: 'tv-channel' },
      el('div', {}, el('div', { class: 't-title' }, name), el('div', { class: 'tv-note' }, note)),
      extLink(url, 'Abrir', 'btn primary small')))));
}
