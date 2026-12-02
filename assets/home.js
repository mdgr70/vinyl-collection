(() => {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const strip = html => { const d = document.createElement('div'); d.innerHTML = html || ''; return d.textContent.trim(); };

  // ---------- Notizie e Storie: foto spontanee di artisti (Wikimedia Commons, licenze libere) ----------
  // [nome, file su Commons, inquadratura opzionale]: soprattutto rock anni '80 dal vivo e a colori,
  // con qualche classico di rock '60/'70 e jazz in bianco e nero distribuito nella griglia
  const PHOTOS = [
    ['Bruce Springsteen (1985)', 'Bruce Springsteen Born in the U.S.A. Tour photo by Rocky Widner.jpg', 'center 20%'],
    ['Cyndi Lauper (1985)', 'Cyndi Lauper 1985.jpg', 'center 30%'],
    ['Mark Knopfler – Dire Straits (1985)', 'Dire straits 22101985 23 800.jpg', '22% 40%'],
    ['Miles Davis', 'Miles Davis by Palumbo cropped.jpg'],
    ['Tina Turner (1985)', 'Tina turner 21021985 01 350.jpg', 'center 25%'],
    ['Elvis Costello (1979)', 'ElvisCostello1979.jpg', 'center 30%'],
    ['Billy Idol', 'Billy Idol Brixton Academy London 11.11.2005 (1).JPG', 'center 20%'],
    ['Janis Joplin', 'Janis Joplin 1970.JPG'],
    ['Sting (1985)', 'Sting 21111985 06 700.jpg', '40% 30%'],
    ['Billy Joel (1994)', 'Billy Joel with guitar 1994.jpg', 'center 25%'],
    ['John Coltrane', 'John Coltrane 1963 cropped ver2.jpg'],
    ['Huey Lewis', 'HueyLewis06.jpg', 'center 25%'],
    ['Joan Jett', 'Joan Jett May 2005.jpg', 'center 25%'],
    ['Jimi Hendrix', 'Jimi Hendrix (1967) (cropped).jpg'],
    ['Pat Benatar (2007)', 'PAT BENATAR 2007-09-07 (cropped).jpg', 'center 25%'],
    ['Stevie Ray Vaughan (1983)', 'Stevie Ray Vaughan Ritz - behind the back - making a face.jpg', '35% 40%'],
    ['Billie Holiday', 'Portrait of Billie Holiday and Mister, Downbeat, New York, N.Y., ca. Feb. 1947 (LOC, 5020400274, cropped).jpg'],
    ['Bob Seger (1974, gli anni di Live Bullet)', 'Bob Seger (1974).jpg', 'center 30%']
  ];

  // ---------- La Collezione: copertine famose presenti nella collezione ----------
  const COVERS = [
    [380, 'Back In Black – AC/DC', 'https://img.discogs.com/_jUGELjy5HMO-369_cIDKjhv_Hc=/fit-in/600x591/filters:strip_icc():format(jpeg):mode_rgb():quality(90)/discogs-images/R-1949857-1409730882-9422.jpeg.jpg'],
    [135, 'Abbey Road – The Beatles', 'https://img.discogs.com/yy6gdZ8vH9cp7eUupty5C81J5Lw=/fit-in/600x593/filters:strip_icc():format(jpeg):mode_rgb():quality(90)/discogs-images/R-4037087-1370500367-8542.jpeg.jpg'],
    [3328, 'The Dark Side Of The Moon – Pink Floyd', 'https://img.discogs.com/xFl7wupgBXbO0jKV3bjlr6Xk_jU=/fit-in/600x600/filters:strip_icc():format(jpeg):mode_rgb():quality(90)/discogs-images/R-9287809-1478105781-7039.jpeg.jpg'],
    [2810, 'Rumours – Fleetwood Mac', 'https://img.discogs.com/e9KqeI0URdFbN-tJB9ysjfBTvoQ=/fit-in/600x600/filters:strip_icc():format(jpeg):mode_rgb():quality(90)/discogs-images/R-13199486-1621028352-8431.jpeg.jpg'],
    [3610, 'Thriller – Michael Jackson', 'https://img.discogs.com/8seklafVBHrlxOMmR-z53NFBL8I=/fit-in/600x593/filters:strip_icc():format(jpeg):mode_rgb():quality(90)/discogs-images/R-8498825-1514512241-4281.jpeg.jpg'],
    [2043, 'London Calling – The Clash', 'https://img.discogs.com/JV_oRElFb1t2LKk7Ut_5Hd002DE=/fit-in/500x500/filters:strip_icc():format(jpeg):mode_rgb():quality(90)/discogs-images/R-10665700-1501996734-6812.jpeg.jpg'],
    [1467, 'Hotel California – Eagles', 'https://img.discogs.com/JsP5_lR-AA0UFCZbb5c8mive-2I=/fit-in/300x300/filters:strip_icc():format(jpeg):mode_rgb():quality(90)/discogs-images/R-9847048-1487287966-2337.jpeg.jpg'],
    [2613, 'Purple Rain – Prince', 'https://img.discogs.com/MJfERxqRHhM_IeqBP4kvKtqUGxU=/fit-in/600x600/filters:strip_icc():format(jpeg):mode_rgb():quality(90)/discogs-images/R-10483180-1498382665-6133.jpeg.jpg'],
    [1794, 'Let It Bleed – The Rolling Stones', 'https://img.discogs.com/hzC1wVSG7I-USv4N8XSbO71tLcA=/fit-in/600x596/filters:strip_icc():format(jpeg):mode_rgb():quality(90)/discogs-images/R-459334-1421964831-5474.jpeg.jpg'],
    [2286, 'Nevermind – Nirvana', 'https://img.discogs.com/MO8FjqbF2BGJ1T_ckXlc2yr4cBE=/fit-in/400x400/filters:strip_icc():format(jpeg):mode_rgb():quality(90)/discogs-images/R-4537285-1367706749-9701.jpeg.jpg'],
    [3396, 'The Joshua Tree – U2', 'https://img.discogs.com/ehoIpSWM5-LJQBlkdlAMkbLo7F4=/fit-in/600x624/filters:strip_icc():format(jpeg):mode_rgb():quality(90)/discogs-images/R-10391869-1496553066-9415.jpeg.jpg'],
    [3905, 'Wish You Were Here – Pink Floyd', 'https://img.discogs.com/jn9gI15WMJMQFZpWS6TANN8N-Ck=/fit-in/600x588/filters:strip_icc():format(jpeg):mode_rgb():quality(90)/discogs-images/R-9981969-1489631884-5377.jpeg.jpg']
  ];

  // Disposizione "sparsa sul tavolo": griglia cols x rows sporcata da spostamenti e rotazioni casuali.
  // Il generatore ha un seme fisso, così la disposizione è sempre la stessa (niente salti a ogni visita).
  function scatter(count, cols, rows, seed, jitterX, jitterY, maxRot) {
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    return Array.from({ length: count }, (_, i) => {
      const col = i % cols, row = Math.floor(i / cols) % rows;
      return {
        left: ((col + 0.5) / cols) * 100 + (rnd() - 0.5) * jitterX,
        top: ((row + 0.5) / rows) * 100 + (rnd() - 0.5) * jitterY,
        rot: Math.round((rnd() - 0.5) * 2 * maxRot),
        z: Math.floor(rnd() * 100),
        r: rnd()                                       // un valore casuale in più per altri dettagli
      };
    });
  }

  // vinili: 6 x 2, da circa metà delle copertine spunta il disco con l'etichetta colorata
  const LABELS = ['#c81d25', '#e8a33d', '#2b6cb0', '#f4f0e6', '#2f855a', '#b03de8'];
  const coverPos = scatter(COVERS.length, 6, 2, 1984, 10, 22, 16);
  document.getElementById('covers').innerHTML = COVERS.map(([, title, src], i) => {
    const { left, top, rot, z, r } = coverPos[i];
    const disc = r < 0.55
      ? `<span class="disc" style="--out:${(22 + r * 30).toFixed(0)}%;--label:${LABELS[i % LABELS.length]}"></span>` : '';
    return `<div class="sleeve" style="left:${left.toFixed(1)}%;top:${top.toFixed(1)}%;--r:${rot}deg;z-index:${z}">${disc}` +
      `<img src="${esc(src)}" alt="${esc(title)}" title="${esc(title)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.style.display='none'"></div>`;
  }).join('');

  // film: locandine di titoli della videoteca, prese dalle voci di Wikipedia inglese (una richiesta, poi in cache)
  const FILM_TITLES = ['American Graffiti', 'The Blues Brothers (film)', 'Grease (film)', 'Rocky', 'Back to the Future',
    'Star Wars (film)', 'Easy Rider', 'Almost Famous', 'Jaws (film)', 'E.T. the Extra-Terrestrial', 'The Godfather', 'Pulp Fiction'];
  async function loadPosters() {
    const key = 'home:posters:v1';
    try { const c = JSON.parse(localStorage.getItem(key)); if (c && Date.now() - c.t < 30 * 864e5) return c.d; } catch { }
    const url = 'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=pageimages&piprop=thumbnail' +
      '&pithumbsize=200&pilicense=any&pilimit=50&titles=' + encodeURIComponent(FILM_TITLES.join('|'));
    const d = await (await fetch(url)).json();
    const alias = {};
    [...(d.query?.normalized || []), ...(d.query?.redirects || [])].forEach(n => { alias[n.from] = n.to; });
    const byTitle = {};
    Object.values(d.query?.pages || {}).forEach(p => { if (p.thumbnail) byTitle[p.title] = p.thumbnail.source; });
    const out = FILM_TITLES.map(t => { let f = t; while (alias[f]) f = alias[f]; return { t: t.replace(/ \(film\)$/, ''), src: byTitle[f] }; }).filter(x => x.src);
    try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), d: out })); } catch { }
    return out;
  }
  loadPosters().then(list => {
    const pos = scatter(list.length, 6, 2, 1973, 8, 18, 14);
    document.getElementById('posters').innerHTML = list.map((p, i) =>
      `<div class="poster-card" style="left:${pos[i].left.toFixed(1)}%;top:${pos[i].top.toFixed(1)}%;--r:${pos[i].rot}deg;z-index:${pos[i].z}">` +
      `<img src="${esc(p.src)}" alt="${esc(p.t)}" title="${esc(p.t)}" loading="lazy" referrerpolicy="no-referrer"></div>`).join('');
  }).catch(() => { /* senza rete resta lo sfondo colorato */ });

  // le miniature e i crediti arrivano dall'API di Wikimedia Commons (una sola richiesta, poi in cache)
  async function loadPhotos() {
    const key = 'home:photos:v5';
    try { const c = JSON.parse(localStorage.getItem(key)); if (c && Date.now() - c.t < 30 * 864e5) return c.d; } catch { }
    const titles = PHOTOS.map(p => 'File:' + p[1]).join('|');
    const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo' +
      '&iiprop=url|extmetadata&iiurlwidth=260&iiextmetadatafilter=Artist|LicenseShortName|LicenseUrl&titles=' + encodeURIComponent(titles);
    const d = await (await fetch(url)).json();
    const byTitle = {};
    for (const p of Object.values(d?.query?.pages || {})) {
      const ii = p.imageinfo?.[0];
      if (!ii) continue;
      const m = ii.extmetadata || {};
      byTitle[p.title] = { thumb: ii.thumburl, page: ii.descriptionurl, author: strip(m.Artist?.value), license: m.LicenseShortName?.value || '' };
    }
    const out = PHOTOS.map(([name, file, pos]) => ({ name, pos, ...byTitle['File:' + file] })).filter(p => p.thumb);
    try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), d: out })); } catch { }
    return out;
  }

  loadPhotos().then(photos => {
    // foto sparse sul tavolo: griglia 6 x 3, rotazioni da -18° a +18°
    const pos = scatter(photos.length, 6, 3, 1978, 9, 16, 18);
    const layout = photos.map((p, i) => ({ p, ...pos[i] }));
    document.getElementById('photos').innerHTML = layout.map(({ p, left, top, rot, z }) =>
      `<img src="${esc(p.thumb)}" alt="${esc(p.name)}" title="${esc(p.name)}" loading="lazy" ` +
      `style="left:${left.toFixed(1)}%;top:${top.toFixed(1)}%;--r:${rot}deg;z-index:${z}${p.pos ? `;object-position:${esc(p.pos)}` : ''}">`).join('');
    document.getElementById('photoCredits').innerHTML = photos.map(p =>
      `<li><a href="${esc(p.page)}" target="_blank" rel="noopener">${esc(p.name)}</a> – foto di ${esc(p.author || 'autore sconosciuto')}${p.license ? ', ' + esc(p.license) : ''}</li>`).join('');
  }).catch(() => { /* senza rete resta lo sfondo colorato */ });
})();
