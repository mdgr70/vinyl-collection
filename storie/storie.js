(() => {
  'use strict';
  const app = document.getElementById('app');

  // ---------- utilità ----------
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const cleanArtist = s => String(s || '').replace(/\s*\(\d+\)$/, '').trim();          // "Adele (3)" -> "Adele"
  const paragraphs = t => t.split(/\n+/).filter(x => x.trim()).map(x => `<p>${esc(x)}</p>`).join('');
  const today = new Date();
  const dayKey = today.toISOString().slice(0, 10);

  function seeded(seedStr) {               // generatore pseudo-casuale stabile per tutto il giorno
    let h = 2166136261;
    for (const c of seedStr) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const shuffle = (arr, rnd) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  const cache = {
    get(k, maxAgeDays = 30) { try { const v = JSON.parse(localStorage.getItem('st:' + k)); return v && Date.now() - v.t < maxAgeDays * 864e5 ? v.d : undefined; } catch { return undefined; } },
    set(k, d) { try { localStorage.setItem('st:' + k, JSON.stringify({ t: Date.now(), d })); } catch { } }
  };
  async function getJSON(key, url, maxAgeDays) {
    const hit = cache.get(key, maxAgeDays);
    if (hit !== undefined) return hit;
    const r = await fetch(url);
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    cache.set(key, d);
    return d;
  }

  // ---------- dati collezione ----------
  const albums = (window.ALBUMS || []);
  const artistMap = new Map();               // chiave normalizzata -> {name, albums[]}
  for (const a of albums) {
    const name = cleanArtist(a.a);
    if (!name || /^various/i.test(name)) continue;
    const k = norm(name);
    if (!artistMap.has(k)) artistMap.set(k, { name, key: k, albums: [] });
    artistMap.get(k).albums.push(a);
  }
  const artists = [...artistMap.values()].sort((x, y) => y.albums.length - x.albums.length || x.name.localeCompare(y.name));
  const collectionLink = name => `../collection/?q=${encodeURIComponent(name)}`;
  const albumLink = a => `../collection/#/disco/${a.id}`;
  const cover = a => a.img ? `<img src="${esc(a.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.visibility='hidden'">` : '<img alt="">';

  // ---------- Wikipedia ----------
  const MUSIC_RE = /gruppo musicale|\bband\b|\b(cantant|musicist|chitarrist|batterist|bassist|tastierist|pianist|compositor|cantautor|rapper|singer|musician|composer|orchestr|guitarist|drummer|songwriter|keyboardist)|\bduo\b|\bmusical group|\bdj\b/i;
  const NOT_MUSIC_RE = /\b(actor|actress|attor|attric|model|politic|footballer|calciator)/i;

  async function findArtistPage(name) {
    const k = norm(name);
    for (const lang of ['it', 'en']) {
      const url = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search` +
        `&gsrsearch=${encodeURIComponent(name + (lang === 'it' ? ' musica' : ' music'))}&gsrlimit=10&prop=extracts|info|pageimages` +
        `&exintro=1&explaintext=1&exsentences=6&exlimit=10&inprop=url&piprop=thumbnail&pithumbsize=500&pilimit=10`;
      const d = await getJSON(`wp:${lang}:${k}`, url).catch(() => null);
      const pages = Object.values(d?.query?.pages || {}).sort((x, y) => x.index - y.index);
      const p = pages.find(p => {
        if (!p.extract || /disambigu/i.test(p.extract)) return false;
        const paren = (p.title.match(/\((.*)\)$/) || [])[1] || '';
        if (norm(p.title.replace(/\s*\(.*\)$/, '')) !== k) return false;
        if (paren && !MUSIC_RE.test(paren)) return false;
        return !/\b(album|singolo|single|brano|canzone|song|film)\b/i.test(p.extract.slice(0, 200));
      });
      if (p) return { lang, title: p.title, url: p.fullurl, intro: p.extract, thumb: p.thumbnail?.source };
    }
    return null;
  }

  async function fullArticle(page) {
    const url = `https://${page.lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&prop=extracts` +
      `&explaintext=1&exsectionformat=wiki&titles=${encodeURIComponent(page.title)}`;
    const d = await getJSON(`wf:${page.lang}:${page.title}`, url);
    return Object.values(d?.query?.pages || {})[0]?.extract || '';
  }

  const SKIP_SECTIONS = /^(discografia|discography|note|notes|bibliografia|bibliography|collegamenti esterni|external links|altri progetti|voci correlate|see also|references|riferimenti|formazione|members|band members|membri|tour|videografia|filmografia|premi|awards|further reading|onorificenze)/i;

  function articleHTML(text) {
    const parts = text.split(/\n(={2,4})\s*(.+?)\s*\1\n/);
    let html = paragraphs(parts[0]);
    let skipping = false, chars = parts[0].length;
    for (let i = 1; i < parts.length; i += 3) {
      const level = parts[i].length, title = parts[i + 1], body = parts[i + 2] || '';
      if (level === 2) skipping = SKIP_SECTIONS.test(title);
      if (skipping || chars > 14000) continue;
      if (!body.trim()) { if (level === 2) html += `<h3>${esc(title)}</h3>`; continue; }
      html += `<h3>${esc(title)}</h3>${paragraphs(body)}`;
      chars += body.length;
    }
    return html;
  }

  // ---------- pagina principale ----------
  function renderHome() {
    document.title = 'Notizie e Storie – Chrome & Vinyl';
    const rnd = seeded(dayKey);
    const candidates = artists.filter(a => a.albums.length >= 2);
    const recent = [...albums].sort((x, y) => String(y.da).localeCompare(String(x.da))).slice(0, 12);
    const dateLabel = today.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

    app.innerHTML = `
      <h1 class="page-title">Notizie e Storie</h1>
      <p class="page-sub">${esc(dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1))} · storie dagli ${artists.length.toLocaleString('it')} artisti della collezione</p>

      <section class="section"><div id="spotlight" class="spotlight"><div class="loading">Scelgo l'artista del giorno</div></div></section>

      <section class="section">
        <h2>🗓️ Accadde oggi nella musica</h2>
        <p class="hint">Eventi, nascite e scomparse di questo giorno. In evidenza gli artisti presenti nella collezione.</p>
        <div id="onthisday"><div class="loading">Consulto Wikipedia</div></div>
      </section>

      <section class="section">
        <h2>🆕 Nuove uscite</h2>
        <p class="hint">Gli ultimi album pubblicati da alcuni artisti della collezione (selezione che cambia ogni giorno).</p>
        <div id="releases"><div class="loading">Cerco le nuove uscite</div></div>
      </section>

      <section class="section">
        <h2>📦 Ultimi arrivi in collezione</h2>
        <p class="hint">Gli ultimi vinili aggiunti allo scaffale.</p>
        <div class="row">${recent.map(a => `
          <a class="tile" href="${albumLink(a)}">${cover(a)}
            <div class="m"><b>${esc(a.t)}</b><span>${esc(cleanArtist(a.a))}</span><em>${esc((a.da || '').slice(0, 10).replace(/\//g, '-'))}</em></div>
          </a>`).join('')}</div>
      </section>

      <section class="section">
        <h2>📖 Le storie degli artisti</h2>
        <p class="hint">Scegli un artista per leggerne la storia.</p>
        <input class="artist-search" id="artistSearch" type="search" placeholder="Cerca un artista…">
        <div class="artists" id="artistList"></div>
        <button class="more" id="moreArtists">Mostra altri</button>
      </section>`;

    // elenco artisti
    let limit = 60;
    const listEl = document.getElementById('artistList'), moreBtn = document.getElementById('moreArtists'), searchEl = document.getElementById('artistSearch');
    const drawArtists = () => {
      const q = norm(searchEl.value);
      const list = q ? artists.filter(a => a.key.includes(q)) : artists;
      listEl.innerHTML = list.slice(0, limit).map(a => `<a href="#/artista/${encodeURIComponent(a.name)}">${esc(a.name)}<small>${a.albums.length}</small></a>`).join('') || '<span class="loading" style="font-style:normal">Nessun artista trovato</span>';
      moreBtn.style.display = list.length > limit ? '' : 'none';
    };
    searchEl.oninput = () => { limit = 60; drawArtists(); };
    moreBtn.onclick = () => { limit += 120; drawArtists(); };
    drawArtists();

    loadSpotlight(candidates, rnd);
    loadOnThisDay();
    loadReleases(shuffle(candidates.slice(0, 120), seeded(dayKey + 'r')).slice(0, 14));
  }

  // Scelta dell'artista del giorno, in ordine di priorità:
  // 1. prima visita al sito -> Bruce Springsteen
  // 2. ricorrenza di oggi (nascita/scomparsa, poi evento) di un artista presente in collezione
  // 3. rotazione casuale giornaliera
  async function loadSpotlight(candidates, rnd) {
    const box = document.getElementById('spotlight');
    const order = [];                                  // elementi { art, reason }
    const FIRST_VISIT_KEY = 'st:firstVisitDone';
    const featured = artistMap.get(norm('Bruce Springsteen'));
    const firstSession = !localStorage.getItem(FIRST_VISIT_KEY) || sessionStorage.getItem(FIRST_VISIT_KEY);
    if (featured && firstSession) {   // resta Springsteen per tutta la prima navigazione, anche tornando indietro
      order.push({ art: featured, reason: 'In evidenza per la tua prima visita' });
      try { localStorage.setItem(FIRST_VISIT_KEY, '1'); sessionStorage.setItem(FIRST_VISIT_KEY, '1'); } catch { }
    }

    const items = await getOnThisDay().catch(() => null) || [];
    const dateStr = today.toLocaleDateString('it-IT', { day: 'numeric', month: 'long' });
    const anniv = items.filter(it => it.match)
      .map(it => {
        const years = it.year ? today.getFullYear() - it.year : 0;
        const reason = it.type === 'deaths' ? `Ricorrenza · ${years} anni dalla scomparsa (${dateStr} ${it.year})`
          : it.type === 'births' ? `Ricorrenza · ${years} anni dalla nascita (${dateStr} ${it.year})`
          : `Accadde oggi · ${it.year}: ${it.text}`;
        return { art: it.match, reason, prio: it.type === 'events' || it.type === 'selected' ? 1 : 0 };
      })
      .sort((a, b) => a.prio - b.prio || b.art.albums.length - a.art.albums.length);   // prima nascite/scomparse, poi chi ha più dischi
    order.push(...anniv);
    order.push(...shuffle(candidates, rnd).map(art => ({ art, reason: 'Artista del giorno' })));

    const tried = new Set();
    for (const { art, reason } of order) {            // prova finché trova un artista con pagina Wikipedia
      if (tried.has(art) || tried.size >= 8) continue;
      tried.add(art);
      const page = await findArtistPage(art.name).catch(() => null);
      if (!page || !box.isConnected) continue;
      box.innerHTML = `
        ${page.thumb ? `<img class="photo" src="${esc(page.thumb)}" alt="">` : '<div class="photo ph">🎤</div>'}
        <div>
          <div class="tag">Artista del giorno</div>
          ${reason !== 'Artista del giorno' ? `<div class="reason">${esc(reason)}</div>` : ''}
          <h3>${esc(art.name)}</h3>
          ${paragraphs(page.intro)}
          <p><a href="#/artista/${encodeURIComponent(art.name)}">Leggi la storia completa →</a> &nbsp; <a href="${collectionLink(art.name)}">I suoi ${art.albums.length} dischi in collezione →</a></p>
          <div class="minis">${art.albums.slice(0, 8).map(a => `<a class="mini" href="${albumLink(a)}">${cover(a)}${esc(a.t)}</a>`).join('')}</div>
          <p class="src">Fonte: <a href="${esc(page.url)}" target="_blank" rel="noopener">Wikipedia (${page.lang})</a></p>
        </div>`;
      return;
    }
    box.innerHTML = '<div class="empty">Artista del giorno non disponibile.</div>';
  }

  // eventi musicali di oggi da Wikipedia (it + en); calcolato una volta e condiviso da "Accadde oggi" e "Artista del giorno"
  let otdPromise;
  const getOnThisDay = () => otdPromise ||= fetchOnThisDay();
  async function fetchOnThisDay() {
    const mm = String(today.getMonth() + 1).padStart(2, '0'), dd = String(today.getDate()).padStart(2, '0');
    // italiano + inglese: il feed inglese è molto più ricco di nascite e scomparse di musicisti
    const feeds = await Promise.all(['it', 'en'].map(lang =>
      getJSON(`otd:${lang}:${mm}${dd}`, `https://api.wikimedia.org/feed/v1/wikipedia/${lang}/onthisday/all/${mm}/${dd}`, 300).catch(() => null)));
    if (!feeds.some(Boolean)) return null;

    const kinds = { events: 'Evento', selected: 'Evento', births: 'Nascita', deaths: 'Scomparsa' };
    const seen = new Set(), seenArtist = new Set(), items = [];
    for (const d of feeds.filter(Boolean)) for (const [type, label] of Object.entries(kinds)) {
      for (const ev of d[type] || []) {
        if (seen.has(ev.text)) continue;
        const pages = ev.pages || [];
        const match = pages.map(p => artistMap.get(norm((p.titles?.normalized || p.title || '').replace(/_/g, ' ').replace(/\s*\(.*\)$/, '')))).find(Boolean);
        const isPerson = type === 'births' || type === 'deaths';
        const musicText = MUSIC_RE.test(ev.text) || /\balbum\b|\bconcerto\b|\bfestival\b|\bsanremo\b|\bsingle\b|\bsingolo\b|\brecords?\b/i.test(ev.text);
        // per nascite/scomparse il testo deve parlare di un musicista (evita gli omonimi)
        const musical = isPerson ? musicText && (match || !NOT_MUSIC_RE.test(ev.text)) : (match || musicText);
        if (!musical) continue;
        if (match) {                                       // evita doppioni (it + en, "selected" + "events")
          const k = label + match.key + (isPerson ? '' : ev.year);
          if (seenArtist.has(k)) continue;
          seenArtist.add(k);
        }
        seen.add(ev.text);
        const pic = (match ? pages.find(p => p.thumbnail) : pages[0])?.thumbnail?.source;
        items.push({ year: ev.year, text: ev.text, type, label, match, pic, score: match ? 2 : 1 });
      }
    }
    items.sort((a, b) => b.score - a.score || (b.year || 0) - (a.year || 0));
    return items;
  }

  async function loadOnThisDay() {
    const el = document.getElementById('onthisday');
    const items = await getOnThisDay().catch(() => null);
    if (!el.isConnected) return;
    if (!items) { el.innerHTML = '<div class="empty">Impossibile contattare Wikipedia.</div>'; return; }
    el.innerHTML = items.length ? `<ul class="timeline">${items.slice(0, 16).map(it => `
      <li>
        <span class="yr">${esc(it.year ?? '')}</span>
        <div class="txt">
          <div class="kind">${it.label}</div>
          ${esc(it.text)}
          ${it.match ? `<br><a class="badge" href="#/artista/${encodeURIComponent(it.match.name)}">💿 ${esc(it.match.name)} è nella collezione (${it.match.albums.length})</a>` : ''}
        </div>
        ${it.pic ? `<img src="${esc(it.pic)}" alt="" loading="lazy">` : ''}
      </li>`).join('')}</ul>` : '<div class="empty">Oggi nessun evento musicale in archivio.</div>';
  }

  async function loadReleases(list) {
    const el = document.getElementById('releases');
    const cached = cache.get('rel:' + dayKey, 1);
    let found = cached;
    if (!found) {
      found = [];
      const limitDate = new Date(Date.now() - 548 * 864e5);       // ultimi ~18 mesi
      const queue = [...list];
      const worker = async () => {
        while (queue.length) {
          const art = queue.shift();
          const url = `https://itunes.apple.com/search?term=${encodeURIComponent(art.name)}&entity=album&attribute=artistTerm&limit=30&country=it`;
          const d = await fetch(url).then(r => r.json()).catch(() => null);
          const owned = new Set(art.albums.map(a => norm(a.t.replace(/\s*[([].*$/, ''))));
          for (const r of d?.results || []) {
            if (norm(r.artistName) !== art.key || new Date(r.releaseDate) < limitDate) continue;
            const t = r.collectionName.replace(/\s*[([].*$/, '');
            if (found.some(f => f.artist === art.name && norm(f.t) === norm(t))) continue;
            found.push({ artist: art.name, t, full: r.collectionName, date: r.releaseDate.slice(0, 10), img: (r.artworkUrl100 || '').replace('100x100', '400x400'), url: r.collectionViewUrl, owned: owned.has(norm(t)) });
          }
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      found.sort((a, b) => b.date.localeCompare(a.date));
      cache.set('rel:' + dayKey, found);
    }
    if (!el.isConnected) return;
    el.innerHTML = found.length ? `<div class="row">${found.slice(0, 18).map(r => `
      <a class="tile" href="${esc(r.url)}" target="_blank" rel="noopener">
        <img src="${esc(r.img)}" alt="" loading="lazy">
        <div class="m"><b title="${esc(r.full)}">${esc(r.t)}</b><span>${esc(r.artist)}</span>
        <em>${r.date > dayKey ? 'In uscita il ' : ''}${new Date(r.date).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' })}${r.owned ? ' · ✔ in collezione' : ''}</em></div>
      </a>`).join('')}</div>` : '<div class="empty">Nessuna nuova uscita recente per gli artisti di oggi.</div>';
  }

  // ---------- storia di un artista ----------
  async function renderArtist(name) {
    const art = artistMap.get(norm(name)) || { name, albums: [] };
    document.title = `${art.name} – Storie – Chrome & Vinyl`;
    window.scrollTo(0, 0);
    const q = encodeURIComponent(art.name);
    app.innerHTML = `
      <a class="back" href="#/">← Tutte le storie</a>
      <div class="story">
        <article id="article"><h1>${esc(art.name)}</h1><div class="loading">Recupero la storia da Wikipedia</div></article>
        <aside>
          <div id="photo"></div>
          ${art.albums.length ? `<h4>Nella collezione (${art.albums.length})</h4>
          <div class="minis">${art.albums.map(a => `<a class="mini" href="${albumLink(a)}">${cover(a)}${esc(a.t)}</a>`).join('')}</div>
          <p><a href="${collectionLink(art.name)}">Apri nella collezione →</a></p>` : ''}
          <h4 style="margin-top:24px">Ultime notizie</h4>
          <div class="newslinks">
            <a href="https://news.google.com/search?q=${q}&hl=it&gl=IT&ceid=IT:it" target="_blank" rel="noopener">📰 Google News ↗</a>
            <a href="https://www.rockol.it/cerca?q=${q}" target="_blank" rel="noopener">🎸 Rockol ↗</a>
            <a href="https://www.discogs.com/search/?q=${q}&type=artist" target="_blank" rel="noopener">💿 Discogs ↗</a>
          </div>
        </aside>
      </div>`;

    const page = await findArtistPage(art.name).catch(() => null);
    const articleEl = document.getElementById('article');
    if (!articleEl) return;
    if (!page) { articleEl.innerHTML = `<h1>${esc(art.name)}</h1><div class="empty">Non ho trovato una pagina Wikipedia per questo artista.</div>`; return; }
    if (page.thumb) document.getElementById('photo').innerHTML = `<img class="photo" src="${esc(page.thumb)}" alt="">`;
    const text = await fullArticle(page).catch(() => page.intro);
    if (!articleEl.isConnected) return;
    articleEl.innerHTML = `<h1>${esc(art.name)}</h1>${articleHTML(text || page.intro)}
      <p class="src">Testo tratto da <a href="${esc(page.url)}" target="_blank" rel="noopener">Wikipedia (${page.lang}) – ${esc(page.title)}</a>, licenza CC BY-SA.</p>`;
  }

  // ---------- router ----------
  function route() {
    const m = location.hash.match(/^#\/artista\/(.+)$/);
    if (m) renderArtist(decodeURIComponent(m[1]));
    else if (!document.getElementById('spotlight')) renderHome();
  }
  window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/artista/')) app.innerHTML = ''; route(); });
  route();
})();
