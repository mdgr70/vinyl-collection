(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const fmt = s => { s = Math.floor(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };

  let storage = '', episodes = [], current = null;
  const audio = $('audio');

  // ---------- copertina generata (usata finché l'episodio non ha un'immagine propria) ----------
  function hash(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }
  function wrap(text, max) {
    const lines = []; let line = '';
    for (const w of text.split(/\s+/)) {
      if ((line + ' ' + w).trim().length > max && line) { lines.push(line); line = w; } else line = (line + ' ' + w).trim();
    }
    if (line) lines.push(line);
    return lines.length > 3 ? [...lines.slice(0, 2), lines.slice(2).join(' ').slice(0, max - 1) + '…'] : lines;
  }
  function generatedCover(ep, n) {
    const h = hash(ep.title + ep.artist);
    const hue = (n * 137.508 + h % 25) % 360, hue2 = (hue + 35 + h % 50) % 360;   // angolo aureo sul n. episodio: episodi vicini hanno colori ben distinti
    const lines = wrap(ep.title, 24);
    const grooves = Array.from({ length: 9 }, (_, i) => `<circle cx="640" cy="200" r="${170 - i * 14}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="1.5"/>`).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="hsl(${hue},55%,22%)"/><stop offset="1" stop-color="hsl(${hue2},70%,45%)"/></linearGradient></defs>
      <rect width="800" height="500" fill="url(#g)"/>
      <circle cx="640" cy="200" r="185" fill="#111"/>${grooves}
      <circle cx="640" cy="200" r="55" fill="hsl(${hue2},75%,60%)"/><circle cx="640" cy="200" r="7" fill="#111"/>
      <text x="48" y="80" font-family="Segoe UI,Arial" font-size="26" font-weight="700" fill="#fff" fill-opacity=".75" letter-spacing="4">CHROME &amp; VINYL PODCAST · EP ${n}</text>
      ${lines.map((l, i) => `<text x="48" y="${330 + i * 52}" font-family="Segoe UI,Arial" font-size="44" font-weight="800" fill="#fff">${esc(l)}</text>`).join('')}
      <text x="48" y="${330 + lines.length * 52 + 10}" font-family="Segoe UI,Arial" font-size="26" fill="#fff" fill-opacity=".8">${esc(ep.artist || '')}</text>
    </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  const imageFor = ep => ep.image ? resolve(ep.image) : ep._cover;

  // un file può essere un URL completo, un nome di file sullo storage cloud o un percorso locale
  function resolve(path) {
    if (!path) return '';
    if (/^https?:\/\//i.test(path)) return path;
    if (storage && !/XXXX/.test(storage)) return storage.replace(/\/$/, '') + '/' + path.replace(/^\//, '');
    return path;
  }

  // ---------- elenco ----------
  function render() {
    if (!episodes.length) {                       // nessun episodio pubblicato: messaggio "prossimamente"
      $('search').hidden = true;
      $('list').innerHTML = `
        <section class="coming">
          <div class="coming-disc"></div>
          <span class="coming-tag">Prossimamente</span>
          <h2>Il lato B sta per girare.</h2>
          <p>Stiamo mettendo la puntina sulle prime storie: dischi, artisti e aneddoti della collezione, da ascoltare qui.<br>Resta sintonizzato.</p>
        </section>`;
      return;
    }
    $('search').hidden = false;
    const q = norm($('search').value);
    const list = episodes.filter(ep => !q || norm(`${ep.title} ${ep.artist} ${ep.description}`).includes(q));
    if (!list.length) { $('list').innerHTML = '<div class="empty">Nessun episodio trovato.</div>'; return; }
    $('list').innerHTML = `<div class="episodes">${list.map(ep => {
      const pos = +localStorage.getItem('pod:' + ep.id) || 0, dur = +localStorage.getItem('podd:' + ep.id) || 0;
      return `
      <article class="ep ${current === ep ? 'playing' : ''}" data-id="${esc(ep.id)}">
        <div class="art">
          <img src="${esc(imageFor(ep))}" alt="" loading="lazy">
          <button class="playbtn" data-play="${esc(ep.id)}" ${ep.audio ? '' : 'disabled title="Audio non ancora disponibile"'}>${current === ep && !audio.paused ? '❚❚' : '▶'}</button>
        </div>
        <div class="body">
          <div class="meta"><span>EP ${ep._n}</span>${ep.date ? `<span>${new Date(ep.date).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })}</span>` : ''}${ep.duration ? `<span>${esc(ep.duration)}</span>` : ''}</div>
          <h3>${esc(ep.title)}</h3>
          ${ep.artist ? `<div class="meta"><a href="../storie/#/artista/${encodeURIComponent(ep.artist)}">🎤 ${esc(ep.artist)}</a><a href="../collection/?q=${encodeURIComponent(ep.artist)}">💿 Dischi in collezione</a></div>` : ''}
          <p>${esc(ep.description)}</p>
          ${ep.audio ? (pos && dur ? `<div class="progress" title="Ripreso da ${fmt(pos)}"><i style="width:${Math.min(100, pos / dur * 100)}%"></i></div>` : '') : '<div class="soon">🎧 Audio in arrivo</div>'}
        </div>
      </article>`; }).join('')}</div>`;
  }

  $('list').addEventListener('click', e => {
    const btn = e.target.closest('[data-play]');
    if (!btn || btn.disabled) return;
    const ep = episodes.find(x => x.id === btn.dataset.play);
    if (current === ep) { audio.paused ? audio.play() : audio.pause(); } else play(ep);
  });
  $('search').addEventListener('input', render);

  // ---------- player ----------
  function play(ep) {
    current = ep;
    audio.src = resolve(ep.audio);
    const resume = +localStorage.getItem('pod:' + ep.id) || 0;
    audio.addEventListener('loadedmetadata', () => { if (resume && resume < audio.duration - 5) audio.currentTime = resume; }, { once: true });
    audio.play().catch(err => console.warn('Riproduzione non avviata:', err));
    $('player').hidden = false;
    $('pImg').src = imageFor(ep);
    $('pTitle').textContent = ep.title;
    $('pArtist').textContent = ep.artist || '';
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: ep.title, artist: ep.artist || 'Chrome & Vinyl', album: 'Chrome & Vinyl Podcast', artwork: ep.image ? [{ src: resolve(ep.image) }] : [] });
    }
    render();
  }
  const syncButtons = () => {
    $('play').textContent = audio.paused ? '▶' : '❚❚';
    document.querySelectorAll('[data-play]').forEach(b => { b.textContent = current && b.dataset.play === current.id && !audio.paused ? '❚❚' : '▶'; });
  };
  audio.addEventListener('play', syncButtons);
  audio.addEventListener('pause', syncButtons);
  audio.addEventListener('ended', () => { if (current) localStorage.removeItem('pod:' + current.id); syncButtons(); });
  audio.addEventListener('error', () => { if (current) alert(`Impossibile riprodurre "${current.title}". Controlla l'indirizzo del file audio in podcasts.json.`); });

  let lastSave = 0;
  audio.addEventListener('timeupdate', () => {
    if (!audio.duration) return;
    $('cur').textContent = fmt(audio.currentTime);
    $('dur').textContent = fmt(audio.duration);
    if (!seeking) $('seek').value = audio.currentTime / audio.duration * 1000;
    if (current && Date.now() - lastSave > 3000) {
      lastSave = Date.now();
      localStorage.setItem('pod:' + current.id, Math.floor(audio.currentTime));
      localStorage.setItem('podd:' + current.id, Math.floor(audio.duration));
    }
  });
  let seeking = false;
  $('seek').addEventListener('input', () => { seeking = true; if (audio.duration) $('cur').textContent = fmt($('seek').value / 1000 * audio.duration); });
  $('seek').addEventListener('change', () => { if (audio.duration) audio.currentTime = $('seek').value / 1000 * audio.duration; seeking = false; });
  $('play').onclick = () => audio.paused ? audio.play() : audio.pause();
  $('back15').onclick = () => { audio.currentTime = Math.max(0, audio.currentTime - 15); };
  $('fwd30').onclick = () => { audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 30); };
  const speeds = [1, 1.25, 1.5, 2, 0.75];
  $('speed').onclick = () => { audio.playbackRate = speeds[(speeds.indexOf(audio.playbackRate) + 1) % speeds.length]; $('speed').textContent = audio.playbackRate + '×'; };

  // ---------- caricamento episodi ----------
  fetch('podcasts.json', { cache: 'no-cache' })
    .then(r => r.json())
    .then(d => {
      storage = d.storage || '';
      episodes = (d.episodes || []).map((ep, i) => ({ ...ep, _n: i + 1 }));
      episodes.forEach(ep => { ep._cover = generatedCover(ep, ep._n); });
      episodes.sort((a, b) => String(b.date).localeCompare(String(a.date)));
      render();
    })
    .catch(() => { $('list').innerHTML = '<div class="empty">Impossibile leggere podcasts.json.</div>'; });
})();
