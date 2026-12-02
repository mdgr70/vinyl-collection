(() => {
  'use strict';

  const app = document.getElementById('app');
  const searchInput = document.getElementById('search');
  const PAGE = 60;

  // ---------- utilità ----------
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const split = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);
  const parseJSON = s => { if (!s) return []; try { return JSON.parse(s); } catch { return []; } };
  const paragraphs = t => String(t || '').split(/\n+/).filter(x => x.trim()).map(x => `<p>${esc(x)}</p>`).join('');
  const fmtRuntime = m => { m = +m; if (!m) return ''; const h = Math.floor(m / 60); return h ? `${h} h ${m % 60 ? (m % 60) + ' min' : ''}`.trim() : `${m} min`; };
  const fmtDate = s => { if (!s) return ''; const d = new Date(s.replace(/\//g, '-').slice(0, 10)); return isNaN(d) ? s : d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }); };

  const cache = {
    get(k) { try { const v = JSON.parse(localStorage.getItem('fm:' + k)); return v && Date.now() - v.t < 30 * 864e5 ? v.d : undefined; } catch { return undefined; } },
    set(k, d) { try { localStorage.setItem('fm:' + k, JSON.stringify({ t: Date.now(), d })); } catch { /* memoria piena */ } }
  };
  async function getJSON(url, opts) { const r = await fetch(url, opts); if (!r.ok) throw new Error(r.status); return r.json(); }

  // ---------- dati ----------
  const films = (window.FILMS || []).map(f => {
    const cast = parseJSON(f.c).filter(x => x && x.actor);
    return {
      ...f, cast, _gen: split(f.g),
      _cat: f.cat || (f.ct === 'TV Show' ? 'Serie' : 'Film'),
      _key: norm([f.t, f.ot, f.d, cast.slice(0, 12).map(x => x.actor).join(' ')].join(' '))
    };
  });
  const byId = new Map(films.map(f => [String(f.id), f]));
  const CAT_ORDER = ['Film', 'Concerti', 'Serie', 'Film tv e documentari'];
  const cats = [...new Set(films.map(f => f._cat))].sort((a, b) => (CAT_ORDER.indexOf(a) + 1 || 99) - (CAT_ORDER.indexOf(b) + 1 || 99));
  const genres = [...new Set(films.flatMap(f => f._gen))].sort((a, b) => a.localeCompare(b, 'it'));

  // ---------- Wikipedia via Wikidata (codice IMDb), con richieste a blocchi e cache ----------
  // fw:<imdb> -> { it, en } titoli delle pagine Wikipedia;  fp:<imdb> -> url locandina ('' se assente)
  async function resolveWiki(ids) {
    const todo = ids.filter(id => cache.get('fw:' + id) === undefined);
    for (let i = 0; i < todo.length; i += 60) {
      const batch = todo.slice(i, i + 60);
      const q = `SELECT ?imdb ?it ?en WHERE { VALUES ?imdb { ${batch.map(x => `"${x}"`).join(' ')} } ?item wdt:P345 ?imdb . ` +
        `OPTIONAL { ?it schema:about ?item ; schema:isPartOf <https://it.wikipedia.org/> . } ` +
        `OPTIONAL { ?en schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> . } }`;
      try {
        const d = await getJSON('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), { headers: { Accept: 'application/sparql-results+json' } });
        const found = {};
        const title = (u, lang) => decodeURIComponent(u.replace(`https://${lang}.wikipedia.org/wiki/`, '')).replace(/_/g, ' ');
        for (const b of d.results.bindings) {
          const id = b.imdb.value; found[id] = found[id] || { it: '', en: '' };
          if (b.it) found[id].it = title(b.it.value, 'it');
          if (b.en) found[id].en = title(b.en.value, 'en');
        }
        batch.forEach(id => cache.set('fw:' + id, found[id] || { it: '', en: '' }));
      } catch { /* rete non disponibile: si riproverà alla prossima visita */ }
    }
    return Object.fromEntries(ids.map(id => [id, cache.get('fw:' + id) || { it: '', en: '' }]));
  }

  async function pageImages(lang, titles, size, license = 'any') {
    const out = {};
    for (let i = 0; i < titles.length; i += 50) {
      const batch = titles.slice(i, i + 50);
      const url = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=pageimages` +
        `&piprop=thumbnail&pithumbsize=${size}&pilicense=${license}&pilimit=50&titles=${encodeURIComponent(batch.join('|'))}`;
      try {
        const d = await getJSON(url);
        const alias = {};
        [...(d.query?.normalized || []), ...(d.query?.redirects || [])].forEach(n => { alias[n.from] = n.to; });
        const byTitle = {};
        Object.values(d.query?.pages || {}).forEach(p => { if (p.thumbnail) byTitle[p.title] = p.thumbnail.source; });
        batch.forEach(t => { let f = t, n = 0; while (alias[f] && n++ < 5) f = alias[f]; if (byTitle[f]) out[t] = byTitle[f]; });
      } catch { }
    }
    return out;
  }

  async function resolvePosters(ids) {
    const todo = ids.filter(id => cache.get('fp:' + id) === undefined);
    if (todo.length) {
      const wiki = await resolveWiki(todo);
      const en = todo.filter(id => wiki[id].en), it = todo.filter(id => !wiki[id].en && wiki[id].it);
      const pe = await pageImages('en', en.map(id => wiki[id].en), 342);
      const pi = await pageImages('it', it.map(id => wiki[id].it), 342);
      todo.forEach(id => {
        const w = wiki[id];
        const url = (w.en && pe[w.en]) || (w.it && pi[w.it]) || '';
        if (w.en || w.it || url) cache.set('fp:' + id, url);    // senza risposta da Wikidata non salviamo nulla
      });
    }
    return Object.fromEntries(ids.map(id => [id, cache.get('fp:' + id) || '']));
  }

  // coda: le locandine si cercano solo per le card visibili, a blocchi, una richiesta alla volta
  const pending = new Set(); let timer = null, busy = false;
  function queuePoster(imdb) { pending.add(imdb); clearTimeout(timer); timer = setTimeout(flush, 250); }
  async function flush() {
    if (busy || !pending.size) return;
    busy = true;
    const batch = [...pending].slice(0, 50); batch.forEach(id => pending.delete(id));
    const res = await resolvePosters(batch).catch(() => ({}));
    Object.entries(res).forEach(([id, url]) => { if (url) document.querySelectorAll(`.poster[data-imdb="${id}"]`).forEach(el => setPoster(el, url)); });
    busy = false;
    if (pending.size) flush();
  }
  function setPoster(el, url) {
    if (el.querySelector('img')) return;
    const img = new Image();
    img.alt = ''; img.referrerPolicy = 'no-referrer';
    img.onload = () => { el.querySelector('.ph')?.remove(); };
    img.onerror = () => img.remove();
    img.src = url;
    el.prepend(img);
  }

  const placeholderHTML = f => `<div class="ph" style="background:linear-gradient(160deg, hsl(${(f.id * 47) % 360},35%,24%), #16161a)">${esc(f.t)}<span>${esc(f.y || '')}</span></div>`;
  function posterHTML(f, big) {
    const tag = f._cat !== 'Film' ? `<span class="tag">${esc(f._cat === 'Film tv e documentari' ? 'Doc' : f._cat)}</span>` : '';
    const img = f.img ? `<img src="${esc(f.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
    return `<div class="poster" ${!f.img && f.imdb ? `data-imdb="${esc(f.imdb)}"` : ''}${big ? ' id="bigPoster"' : ''}>${img}${img ? '' : placeholderHTML(f)}${big ? '' : tag}</div>`;
  }

  // ---------- elenco ----------
  const state = { q: '', cat: 'Tutti', genre: '', sort: 'title', shown: PAGE, scroll: 0 };
  let listObserver, posterObserver;

  function filtered() {
    const terms = norm(state.q).split(/\s+/).filter(Boolean);
    const list = films.filter(f => (state.cat === 'Tutti' || f._cat === state.cat) && (!state.genre || f._gen.includes(state.genre)) && terms.every(t => f._key.includes(t)));
    const cmp = {
      title: (a, b) => a.t.localeCompare(b.t, 'it', { sensitivity: 'base', ignorePunctuation: true }),
      yearDesc: (a, b) => (+b.y || 0) - (+a.y || 0),
      year: (a, b) => (+a.y || 9999) - (+b.y || 9999),
      added: (a, b) => String(b.da).localeCompare(String(a.da))
    }[state.sort];
    return list.sort(cmp);
  }

  function renderList() {
    document.title = 'Film – Chrome & Vinyl';
    const list = filtered();
    const counts = Object.fromEntries(cats.map(c => [c, films.filter(f => f._cat === c).length]));
    app.innerHTML = `
      <h1 class="page-title">Film e concerti</h1>
      <p class="page-sub">La videoteca: film, concerti e serie della collezione.</p>
      <div class="tabs">${['Tutti', ...cats].map(c => `<button data-cat="${esc(c)}" class="${c === state.cat ? 'on' : ''}">${esc(c)}<small>${c === 'Tutti' ? films.length : counts[c]}</small></button>`).join('')}</div>
      <div class="toolbar">
        <span class="count">${list.length.toLocaleString('it')} titoli${state.q || state.genre ? ' trovati' : ''}</span>
        <label>Genere <select id="genre"><option value="">Tutti</option>${genres.map(g => `<option ${g === state.genre ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></label>
        <label>Ordina per <select id="sort">${[['title', 'Titolo'], ['yearDesc', 'Anno ↓'], ['year', 'Anno ↑'], ['added', 'Aggiunti di recente']]
          .map(([v, l]) => `<option value="${v}" ${v === state.sort ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      ${list.length ? '<div class="grid" id="grid"></div><div class="sentinel" id="sentinel"></div>' : '<div class="empty">Nessun titolo trovato 🙁</div>'}`;

    app.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { state.cat = b.dataset.cat; state.shown = PAGE; renderList(); });
    document.getElementById('genre').onchange = e => { state.genre = e.target.value; state.shown = PAGE; renderList(); };
    document.getElementById('sort').onchange = e => { state.sort = e.target.value; state.shown = PAGE; renderList(); };
    if (!list.length) return;

    posterObserver?.disconnect();
    posterObserver = new IntersectionObserver(entries => entries.forEach(en => {
      if (en.isIntersecting) { posterObserver.unobserve(en.target); queuePoster(en.target.dataset.imdb); }
    }), { rootMargin: '400px' });

    const grid = document.getElementById('grid');
    let drawn = 0;
    const draw = upTo => {
      grid.insertAdjacentHTML('beforeend', list.slice(drawn, upTo).map(f => `
        <a class="card" href="#/film/${f.id}">
          ${posterHTML(f)}
          <div class="ti">${esc(f.t)}</div>
          <div class="yr">${esc([f.y, f.d && f._cat === 'Film' ? f.d.split(',')[0] : ''].filter(Boolean).join(' · '))}</div>
        </a>`).join(''));
      grid.querySelectorAll('.poster[data-imdb]:not([data-obs])').forEach(el => { el.dataset.obs = 1; posterObserver.observe(el); });
      drawn = Math.min(upTo, list.length);
      state.shown = Math.max(state.shown, drawn);
    };
    draw(state.shown);

    listObserver?.disconnect();
    listObserver = new IntersectionObserver(e => { if (e[0].isIntersecting && drawn < list.length) draw(drawn + PAGE); }, { rootMargin: '800px' });
    listObserver.observe(document.getElementById('sentinel'));
  }

  let searchTimer;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.q = searchInput.value; state.shown = PAGE;
      if (location.hash.startsWith('#/film/')) { state.scroll = 0; location.hash = '#/'; } else { renderList(); window.scrollTo(0, 0); }
    }, 200);
  });

  // ---------- dettaglio ----------
  const SKIP = /^(trama|plot|synopsis|note|notes|bibliografia|bibliography|collegamenti esterni|external links|voci correlate|see also|altri progetti|references|riferimenti$|further reading|interpreti e personaggi|cast$|doppiatori|edizione italiana|doppiaggio|tracce|tracklist|track listing|episodi|episodes|personaggi)/i;

  function articleHTML(text, maxChars = 9000) {
    const parts = String(text).split(/\n(={2,4})\s*(.+?)\s*\1\n/);
    let html = paragraphs(parts[0]), chars = parts[0].length, skipping = false;
    for (let i = 1; i < parts.length; i += 3) {
      const level = parts[i].length, title = parts[i + 1], body = (parts[i + 2] || '').trim();
      if (level === 2) skipping = SKIP.test(title);
      if (skipping || chars > maxChars) continue;
      if (level > 2 && /^(disco|disc|cd|lato|side|lp)\s*\w?\b|^tracce|^brani/i.test(title)) continue;   // elenchi dei brani
      if (!body) { if (level === 2) html += `<h3>${esc(title)}</h3>`; continue; }
      html += `<h3>${esc(title)}</h3>${paragraphs(body)}`;
      chars += body.length;
    }
    return html.replace(/(<h3>[^<]*<\/h3>)+(?=<h3>|$)/g, m => m.split('</h3>').filter(Boolean).slice(-1).map(x => x + '</h3>').join('')).replace(/<h3>[^<]*<\/h3>$/, '');
  }

  async function fallbackWikiByTitle(f) {        // senza codice IMDb: ricerca per titolo su it.wikipedia
    const k = 'fs:' + f.id, hit = cache.get(k);
    if (hit !== undefined) return hit;
    const url = `https://it.wikipedia.org/w/api.php?action=query&format=json&origin=*&list=search&srlimit=5&srsearch=${encodeURIComponent(`${f.t} ${f.y || ''} ${f._cat === 'Concerti' ? 'concerto' : 'film'}`)}`;
    const d = await getJSON(url).catch(() => null);
    const want = norm(f.t).replace(/[^a-z0-9]+/g, ' ').trim();
    const page = (d?.query?.search || []).find(p => norm(p.title).replace(/\s*\(.*\)$/, '').replace(/[^a-z0-9]+/g, ' ').trim() === want);
    const res = { it: page ? page.title : '', en: '' };
    cache.set(k, res);
    return res;
  }

  function renderDetail(id) {
    const f = byId.get(id);
    if (!f) { app.innerHTML = '<a class="back" href="#/">← Torna all\'elenco</a><div class="empty">Titolo non trovato.</div>'; return; }
    document.title = `${f.t} – Film – Chrome & Vinyl`;
    window.scrollTo(0, 0);

    const isTV = f.ct === 'TV Show';
    const facts = [
      [isTV ? 'Ideata da' : 'Regia', isTV ? f.cr : f.d],
      ['Sceneggiatura', f.w],
      [isTV ? 'Rete' : '', isTV ? f.net : ''],
      ['Stagioni', isTV ? f.se : ''],
      ['Uscita', fmtDate(f.rd) || f.y],
      ['Lingue', split(f.lang).join(', ')],
      ['Classificazione', f.fr]
    ].filter(x => x[0] && x[1]);
    const leads = f.cast.slice(0, 6), others = f.cast.slice(6);

    app.innerHTML = `
      <a class="back" href="#/">← Torna all'elenco</a>
      <section class="hero-film">
        ${posterHTML(f, true)}
        <div>
          <h1>${esc(f.t)}</h1>
          ${f.ot && f.ot !== f.t ? `<div class="orig">${esc(f.ot)}</div>` : '<div class="orig" id="origTitle"></div>'}
          <div class="meta-line">
            ${f.y ? `<span><b>${esc(f.y)}</b></span>` : ''}
            ${f.rt ? `<span>⏱ ${esc(fmtRuntime(f.rt))}</span>` : ''}
            <span>${esc(f._cat)}</span>
          </div>
          ${f._gen.length ? `<div class="chips">${f._gen.map(g => `<span class="chip">${esc(g)}</span>`).join('')}</div>` : ''}
          <dl class="facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
          ${f.s ? `<p class="plot">${esc(f.s)}</p>` : ''}
          <div class="links">
            ${f.yt ? '<button class="btn-trailer" id="trailerBtn">▶ Guarda il trailer</button>' : ''}
            ${f.imdb ? `<a href="https://www.imdb.com/title/${esc(f.imdb)}/" target="_blank" rel="noopener">IMDb ↗</a>` : ''}
            <span id="wikiLinks"></span>
            ${f.yt ? '' : `<a href="https://www.youtube.com/results?search_query=${encodeURIComponent(f.t + ' ' + (f.y || '') + ' trailer')}" target="_blank" rel="noopener">Trailer su YouTube ↗</a>`}
          </div>
          <div id="trailer"></div>
        </div>
      </section>

      ${leads.length ? `
        <h2 class="section-title">${f._cat === 'Concerti' ? 'Sul palco' : 'Protagonisti'}</h2>
        <div class="leads">${leads.map(c => `
          <div class="lead"><div class="ph-img" data-actor="${esc(c.actor)}">👤</div>
            <div class="nm">${esc(c.actor)}</div><div class="ch">${esc(c.character || '')}</div></div>`).join('')}</div>` : ''}
      ${others.length ? `
        <h2 class="section-title">Cast</h2>
        <ul class="cast-list" id="castList">${others.slice(0, 24).map(c => `<li>${esc(c.actor)}${c.character ? ` <span>— ${esc(c.character)}</span>` : ''}</li>`).join('')}</ul>
        ${others.length > 24 ? `<button class="more" id="moreCast">Mostra tutto il cast (${f.cast.length})</button>` : ''}` : ''}

      <h2 class="section-title">Info e curiosità</h2>
      <div class="trivia" id="trivia"><div class="loading">Cerco informazioni e curiosità su Wikipedia</div></div>`;

    document.getElementById('trailerBtn')?.addEventListener('click', () => {
      const t = document.getElementById('trailer');
      t.className = 'player';
      t.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(f.yt)}?autoplay=1" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
    });
    document.getElementById('moreCast')?.addEventListener('click', e => {
      document.getElementById('castList').innerHTML = others.map(c => `<li>${esc(c.actor)}${c.character ? ` <span>— ${esc(c.character)}</span>` : ''}</li>`).join('');
      e.target.remove();
    });

    loadDetailOnline(f, leads);
  }

  async function loadDetailOnline(f, leads) {
    const here = () => location.hash === `#/film/${f.id}`;

    // foto dei protagonisti (solo immagini con licenza libera)
    if (leads.length) {
      pageImages('en', leads.map(c => c.actor), 320, 'free').then(photos => {
        if (!here()) return;
        document.querySelectorAll('.lead .ph-img').forEach(el => {
          const url = photos[el.dataset.actor];
          if (url) el.outerHTML = `<img src="${esc(url)}" alt="${esc(el.dataset.actor)}" loading="lazy">`;
        });
      });
    }

    const wiki = f.imdb ? (await resolveWiki([f.imdb]))[f.imdb] : await fallbackWikiByTitle(f);
    if (!here()) return;

    // locandina grande
    const big = document.getElementById('bigPoster');
    if (big && !big.querySelector('img')) {
      const lang = wiki.en ? 'en' : 'it', title = wiki.en || wiki.it;
      if (title) pageImages(lang, [title], 500).then(r => { if (r[title] && here()) setPoster(big, r[title]); });
    }

    const links = [];
    if (wiki.it) links.push(`<a href="https://it.wikipedia.org/wiki/${encodeURIComponent(wiki.it.replace(/ /g, '_'))}" target="_blank" rel="noopener">Wikipedia ↗</a>`);
    if (wiki.en) links.push(`<a href="https://en.wikipedia.org/wiki/${encodeURIComponent(wiki.en.replace(/ /g, '_'))}" target="_blank" rel="noopener">Wikipedia (EN) ↗</a>`);
    document.getElementById('wikiLinks').innerHTML = links.join(' &nbsp; ');
    if (!f.ot && wiki.en && norm(wiki.en) !== norm(f.t)) {
      const o = document.getElementById('origTitle'); if (o) o.textContent = wiki.en.replace(/\s*\((?:\d{4} )?(?:film|TV series|miniseries)\)$/i, '');
    }

    // curiosità: voce Wikipedia (italiana se c'è, altrimenti inglese), senza trama e cast
    const trivia = document.getElementById('trivia');
    const lang = wiki.it ? 'it' : wiki.en ? 'en' : '';
    if (!lang) { trivia.innerHTML = '<div class="empty" style="padding:10px 0">Nessuna voce Wikipedia trovata per questo titolo.</div>'; return; }
    const title = wiki[lang];
    const k = `fx:${lang}:${title}`;
    let text = cache.get(k);
    if (text === undefined) {
      const d = await getJSON(`https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=extracts&explaintext=1&exsectionformat=wiki&titles=${encodeURIComponent(title)}`).catch(() => null);
      text = Object.values(d?.query?.pages || {})[0]?.extract || '';
      if (d) cache.set(k, text);
    }
    if (!here()) return;
    trivia.innerHTML = text
      ? `${articleHTML(text)}<p class="src">Testo tratto da <a href="https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}" target="_blank" rel="noopener">Wikipedia${lang === 'en' ? ' (inglese)' : ''} – ${esc(title)}</a>, licenza CC BY-SA.</p>`
      : '<div class="empty" style="padding:10px 0">Nessuna informazione trovata.</div>';
  }

  // ---------- router ----------
  function route() {
    const m = location.hash.match(/^#\/film\/(\d+)/);
    if (m) { if (!app.querySelector('.hero-film')) state.scroll = window.scrollY; renderDetail(m[1]); }
    else { renderList(); requestAnimationFrame(() => window.scrollTo(0, state.scroll)); }
  }
  window.addEventListener('hashchange', route);
  const q0 = new URLSearchParams(location.search).get('q');
  if (q0) { searchInput.value = q0; state.q = q0; }
  route();
})();
