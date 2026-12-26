'use strict';
/* TV por países y series coreanas. Solo enlaces a webs oficiales: se abren en su propia página. */

// [código, país, latitud, longitud, región, canales [nombre, url, nota]]
const TV_COUNTRIES = [
  ['ES', 'España', 40, -4, 'eu', [['RTVE · La 1, La 2, 24h', 'https://www.rtve.es/play/videos/directo/']]],
  ['PT', 'Portugal', 39.5, -8.5, 'eu', [['RTP Play', 'https://www.rtp.pt/play/direto']]],
  ['FR', 'Francia', 47, 2.5, 'eu', [['France 24 en español', 'https://www.france24.com/es/'], ['france.tv', 'https://www.france.tv/', 'Algunos programas solo en Francia']]],
  ['GB', 'Reino Unido', 53, -2, 'eu', [['BBC iPlayer', 'https://www.bbc.co.uk/iplayer', 'Solo desde Reino Unido']]],
  ['IE', 'Irlanda', 53.2, -8, 'eu', [['RTÉ Player', 'https://www.rte.ie/player/']]],
  ['DE', 'Alemania', 51, 10, 'eu', [['DW en español', 'https://www.dw.com/es/'], ['ARD Mediathek', 'https://www.ardmediathek.de/'], ['ZDF en directo', 'https://www.zdf.de/live-tv']]],
  ['CH', 'Suiza', 46.8, 8.2, 'eu', [['RTS', 'https://www.rts.ch/']]],
  ['IT', 'Italia', 42.5, 12.5, 'eu', [['RaiPlay', 'https://www.raiplay.it/dirette']]],
  ['TR', 'Turquía', 39, 35, 'eu', [['TRT World', 'https://www.trtworld.com/']]],
  ['MA', 'Marruecos', 31.8, -7, 'af', [['SNRT', 'https://snrtlive.ma/']]],
  ['ZA', 'Sudáfrica', -29, 25, 'af', [['SABC News', 'https://www.sabcnews.com/']]],
  ['CA', 'Canadá', 56, -100, 'am', [['CBC News', 'https://www.cbc.ca/news'], ['CBC Gem', 'https://gem.cbc.ca/', 'Sobre todo desde Canadá']]],
  ['US', 'Estados Unidos', 39, -98, 'am', [['PBS News', 'https://www.pbs.org/newshour/live'], ['NASA+', 'https://plus.nasa.gov/']]],
  ['MX', 'México', 23, -102, 'am', [['Canal Once', 'https://canalonce.mx/']]],
  ['CO', 'Colombia', 4, -73, 'am', [['Señal Colombia', 'https://www.senalcolombia.tv/']]],
  ['PE', 'Perú', -10, -75, 'am', [['TV Perú', 'https://www.tvperu.gob.pe/']]],
  ['BR', 'Brasil', -10, -52, 'am', [['TV Brasil', 'https://tvbrasil.ebc.com.br/']]],
  ['CL', 'Chile', -33, -71, 'am', [['24 Horas (TVN)', 'https://www.24horas.cl/']]],
  ['AR', 'Argentina', -36, -64, 'am', [['TV Pública', 'https://www.tvpublica.com.ar/']]],
  ['QA', 'Catar', 25.3, 51.2, 'as', [['Al Jazeera English', 'https://www.aljazeera.com/live']]],
  ['IN', 'India', 22, 79, 'as', [['DD India', 'https://www.youtube.com/@DDIndia']]],
  ['CN', 'China', 35, 103, 'as', [['CGTN', 'https://www.cgtn.com/tv']]],
  ['KR', 'Corea del Sur', 36.5, 128, 'as', [['KBS World', 'https://www.youtube.com/@kbsworldtv'], ['Arirang', 'https://www.arirang.com/']]],
  ['JP', 'Japón', 36, 139, 'as', [['NHK World-Japan', 'https://www3.nhk.or.jp/nhkworld/en/live/']]],
  ['AU', 'Australia', -25, 134, 'as', [['ABC News', 'https://www.abc.net.au/news']]],
];

// Contornos muy simplificados de los continentes: pares [longitud, latitud].
const TV_LAND = [
  [[-168,66],[-156,71],[-125,70],[-95,69],[-82,73],[-62,60],[-55,52],[-66,45],[-70,42],[-76,35],[-81,25],[-90,30],[-97,26],[-97,20],[-88,21],[-83,10],[-78,8],[-85,11],[-105,20],[-115,30],[-124,40],[-124,48],[-135,58],[-150,60],[-165,55]],
  [[-78,8],[-62,11],[-50,0],[-35,-6],[-39,-15],[-48,-26],[-58,-35],[-65,-42],[-69,-55],[-74,-50],[-72,-30],[-71,-18],[-81,-5]],
  [[-52,82],[-22,82],[-20,70],[-44,60],[-53,66],[-70,78]],
  [[-10,36],[-9,43],[-2,44],[-5,48],[4,52],[8,55],[5,59],[12,66],[25,71],[40,67],[60,69],[75,73],[105,77],[140,73],[180,69],[180,65],[160,61],[156,51],[140,54],[135,44],[129,42],[126,35],[122,39],[118,39],[122,30],[110,21],[106,10],[100,13],[104,1],[98,8],[92,22],[80,15],[77,8],[72,20],[66,25],[57,25],[56,27],[48,30],[52,24],[59,22],[52,17],[43,13],[35,28],[35,36],[27,37],[29,41],[23,40],[22,37],[19,42],[13,45],[18,40],[16,38],[8,44],[3,43],[-1,37],[-6,36]],
  [[-6,36],[10,37],[20,31],[32,31],[37,22],[43,12],[51,12],[40,-5],[40,-15],[35,-24],[27,-34],[18,-35],[12,-18],[9,-1],[9,4],[-8,4],[-17,15],[-13,28]],
  [[-5,50],[1,51],[2,53],[-2,56],[-5,58],[-6,55],[-3,54],[-5,52]],
  [[-10,52],[-6,52],[-6,55],[-10,54]],
  [[130,31],[136,35],[141,36],[142,40],[145,44],[141,45],[139,38],[132,34]],
  [[114,-22],[122,-18],[131,-12],[137,-12],[142,-11],[146,-19],[153,-27],[150,-37],[140,-38],[131,-32],[115,-34]],
  [[95,5],[106,-6],[120,-9],[140,-8],[134,-1],[120,1],[109,1]],
  [[44,-25],[44,-16],[50,-13],[47,-25]],
];
// Vista de cada región: x, y, ancho, alto (x = longitud, y = -latitud).
const TV_VIEWS = { world: ['Mundo', -170, -80, 350, 140], eu: ['Europa', -13, -61, 52, 29], am: ['América', -135, -65, 105, 125], as: ['Asia y Oceanía', 40, -55, 118, 98], af: ['África', -22, -38, 75, 76] };

function pauseForExternal() { if (P.playing) togglePlay(); }
function extLink(href, label, cls = 'btn') {
  return el('a', { class: cls, href, target: '_blank', rel: 'noopener noreferrer', onclick: pauseForExternal }, label);
}

function renderTV() {
  ++viewToken;
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
  let view = TV_VIEWS[LS.get('tvView', 'world')] ? LS.get('tvView', 'world') : 'world';
  let code = LS.get('tvCountry', 'ES');
  const svg = svgEl('svg', { class: 'tv-map', role: 'group', 'aria-label': 'Mapa para elegir país' });
  const tabs = el('div', { class: 'chips' });
  const panel = el('div');
  const select = el('select', { 'aria-label': 'País' },
    ...[...TV_COUNTRIES].sort((a, b) => a[1].localeCompare(b[1], 'es')).map(([c, n]) => el('option', { value: c }, n)));
  select.addEventListener('change', () => { const c = TV_COUNTRIES.find((x) => x[0] === select.value); view = c[4]; choose(c[0]); });

  function choose(c) {
    const found = TV_COUNTRIES.find((x) => x[0] === c) || TV_COUNTRIES[0];
    code = found[0]; LS.set('tvCountry', code); select.value = code;
    paint();
    panel.replaceChildren(el('h2', {}, found[1]), el('div', { class: 'tv-channels' },
      ...found[5].map(([name, url, note]) => el('div', { class: 'tv-channel' },
        el('div', {}, el('div', { class: 't-title' }, name), note ? el('div', { class: 't-artist' }, note) : null),
        extLink(url, '▶ Ver', 'btn primary small')))));
  }
  function paint() {
    LS.set('tvView', view);
    const [, x, y, w, h] = TV_VIEWS[view];
    svg.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
    const shapes = TV_LAND.map((p) => svgEl('polygon', { class: 'tv-land', points: p.map(([lon, lat]) => `${lon},${-lat}`).join(' ') }));
    const r = w / 75; // tamaño del punto proporcional al zoom
    const pins = TV_COUNTRIES.map(([c, name, lat, lon, region]) => {
      const g = svgEl('g', { class: 'tv-pin' + (c === code ? ' on' : ''), tabindex: '0', role: 'button', 'aria-label': name });
      const title = svgEl('title', {}); title.textContent = name;
      g.append(title, svgEl('circle', { cx: lon, cy: -lat, r: r * 2, class: 'tv-hit' }), svgEl('circle', { cx: lon, cy: -lat, r: c === code ? r * 1.5 : r, class: 'tv-dot' }));
      if (view !== 'world' && region === view) { const t = svgEl('text', { x: lon, y: -lat - r * 1.6, 'font-size': r * 2, 'text-anchor': 'middle' }); t.textContent = c; g.append(t); }
      // En la vista mundial, el primer toque sobre una zona la amplía para poder acertar.
      const act = () => { if (view === 'world') view = region; choose(c); };
      g.addEventListener('click', act);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); act(); } });
      return g;
    });
    svg.replaceChildren(...shapes, ...pins);
    tabs.replaceChildren(...Object.entries(TV_VIEWS).map(([k, v]) =>
      el('button', { type: 'button', class: 'chip' + (view === k ? ' on' : ''), 'aria-pressed': String(view === k), onclick: () => { view = k; paint(); } }, v[0])));
  }
  $('#main').replaceChildren(el('h1', {}, 'TV'),
    el('p', { class: 'sub' }, 'Elige un país en el mapa o en la lista. Cada canal se abre en su web oficial.'),
    tabs, svg, el('div', { class: 'field' }, select), panel);
  choose(code);
}

const KDRAMAS = ['Goblin', 'Crash Landing on You', 'Descendants of the Sun', "What's Wrong with Secretary Kim", 'Healer', 'My Love from the Star'];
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
    el('h2', {}, 'KBS World'),
    el('p', { class: 'sub' }, 'Canal oficial de la televisión pública coreana en YouTube.'),
    extLink('https://www.youtube.com/@kbsworldtv', 'Abrir KBS World'));
}
