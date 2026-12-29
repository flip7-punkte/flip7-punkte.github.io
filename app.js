/* Oberfläche und Ablauf. Der komplette Zustand liegt in S und wird nach jeder Änderung gespeichert. */
(function () {
  'use strict';
  const L = window.Logic, A = window.Art, IC = A.icons, KEY = 'flip7-zaehler-v1', MIN = 2, MAX = 10;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const PCOL = ['#0fa3a3', '#ea4a33', '#6d46b9', '#f07d12', '#2b9a4b', '#dd2f6e', '#2b8ade', '#8f5a2e', '#2c43b4', '#8fb51a'];

  /* ---------- Zustand ---------- */
  // names: Eingabeliste · game: { players, first, rounds, draft, edit:{round, entries}, open: 'draft'|'edit'|null, pick }
  const fresh = () => ({ names: ['', ''], game: null });
  function validEntry(e) {
    const c = e && e.cards;
    return e && typeof e.raw === 'string' && (!c || (Array.isArray(c.n) && Array.isArray(c.p) &&
      new Set(c.n).size === c.n.length && c.n.length <= 7 && c.n.every(n => Number.isInteger(n) && n >= 0 && n <= 12) && c.p.every(p => L.PLUS.includes(p))));
  }
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (!d || !Array.isArray(d.names)) return fresh();
      const names = d.names.map(String).slice(0, MAX); while (names.length < MIN) names.push('');
      const g = d.game, set = r => Array.isArray(r) && r.length === g.players.length && r.every(validEntry);
      const ok = g && Array.isArray(g.players) && g.players.length >= MIN && g.players.length <= MAX && Array.isArray(g.rounds) && g.rounds.every(set);
      if (!ok) return { names, game: null };
      if (!set(g.draft)) g.draft = blank(g.players.length);
      if (g.edit && !(set(g.edit.entries) && g.rounds[g.edit.round])) g.edit = null;
      if (g.open === 'edit' && !g.edit) g.open = null;
      return { names, game: g };
    } catch (_) { return fresh(); }
  }
  let warned = false;
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); }
    catch (_) { if (!warned) { warned = true; toast('Speichern nicht möglich – bitte die Seite nicht schließen.'); } }
  }
  const blank = n => Array.from({ length: n }, L.emptyEntry);
  const copy = x => JSON.parse(JSON.stringify(x));
  let S = load();
  const ev = () => L.evaluate(S.game.players.length, S.game.rounds);
  const entries = () => (S.game.open === 'edit' ? S.game.edit.entries : S.game.draft);
  const list = names => names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' und ' + names.at(-1);

  /* ---------- Hilfen ---------- */
  let toastT;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3200); }

  // Überlagerungen mit Zurück-Taste: jede geöffnete Ebene ist ein Eintrag im Verlauf
  const stack = []; let ignorePop = 0;
  function openLayer(html, cls, onClose) {
    const el = document.createElement('div'); el.className = cls; el.innerHTML = html;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.tabIndex = -1;
    const h = $('h2', el); if (h) el.setAttribute('aria-label', h.textContent);
    const back = document.activeElement;
    $('#overlays').append(el); stack.push({ el, onClose, back }); inertness();
    history.pushState({ d: stack.length }, ''); el.focus({ preventScroll: true });
    return el;
  }
  function dropTop() {
    const l = stack.pop(); if (!l) return;
    l.el.remove(); inertness(); if (l.onClose) l.onClose();
    if (l.back && l.back.isConnected) l.back.focus({ preventScroll: true });
  }
  function closeLayer() { if (!stack.length) return; ignorePop++; history.back(); dropTop(); }
  function inertness() {
    document.body.classList.toggle('lock', stack.length > 0);
    $('#app').inert = stack.length > 0; stack.forEach((l, i) => { l.el.inert = i < stack.length - 1; });
  }
  addEventListener('popstate', () => { if (ignorePop) { ignorePop--; return; } dropTop(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') { const p = $('.party'); if (p) p.remove(); else if (stack.length) closeLayer(); } });

  function ask(title, text, yes, fn, no = 'Abbrechen') {
    const el = openLayer(`<div class="panel"><h2>${title}</h2><p>${text}</p><button class="btn honey" data-y>${yes}</button><button class="btn" data-a="close">${no}</button></div>`, 'ask');
    $('[data-y]', el).onclick = () => { closeLayer(); fn(); };
  }

  /* ---------- Bausteine ---------- */
  const topbar = () => `<header class="top"><div class="brand">Punktezähler <b>für Flip 7</b></div>
    <button class="icon-btn" data-a="rules" aria-label="Kurzregeln">${IC.help}</button></header>`;
  const footer = () => `<footer class="foot"><div class="row"><button class="pill" data-a="share">${IC.share}App teilen</button><button class="pill" data-a="rules">${IC.help}Kurzregeln</button>
    ${installEvt ? `<button class="pill" data-a="install">${IC.install}App installieren</button>` : ''}</div>
    <strong>Inoffizielle Fan-App</strong>Keine Verbindung zu Autor oder Verlagen des Spiels.<br>Alle Daten bleiben auf diesem Gerät.</footer>`;

  function rankRows(e, reveal) {
    const g = S.game, r = g.rounds[e.counted - 1];
    return e.ranking.map((x, i) => {
      const en = r && r[x.player], res = en && L.readEntry(en);
      const cls = !en ? 'none' : en.bust ? 'bust' : res.flip7 ? 'f7' : '';
      return `<li class="rank ${x.place === 1 && x.total > 0 ? 'lead' : ''}" data-p="${x.player}">
        <span class="pos"><span class="vh">Platz </span>${e.counted ? x.place : '–'}</span><span class="nm">${esc(g.players[x.player])}</span><span class="tot">${x.total}<span class="vh"> Punkte</span></span>
        <span class="bar" aria-hidden="true"><i style="width:${Math.min(100, x.total / 2)}%;--c:${PCOL[x.player]}"></i></span>
        <span class="last"><span class="flip mini ${cls} ${en ? (reveal ? 'deal' : 'on') : ''}" style="--d:${(.15 + i * .1).toFixed(2)}s"><span class="flip-in"><span class="side back"></span><span class="side front"><span class="vh">Letzte Runde: </span>${en ? (en.bust ? '0' : '+' + res.value) : ''}</span></span></span></span></li>`;
    }).join('');
  }
  function table(e) {
    const g = S.game;
    if (!g.rounds.length) return '<p class="empty">Hier erscheint nach der ersten Runde die Tabelle mit allen Punkten.</p>';
    const row = (r, i) => `<tr class="${i >= e.counted ? 'void' : ''}" data-a="edit" data-r="${i}"><th scope="row"><button class="rowbtn" aria-label="Runde ${i + 1} korrigieren">${i + 1}${IC.edit}</button></th>${r.map(en => {
      const x = L.readEntry(en); return `<td class="${en.bust ? 'bust' : x.flip7 ? 'f7' : ''}"><span>${x.value}</span></td>`; }).join('')}</tr>`;
    return `<p class="hint">Vertippt? Einfach die Runde antippen und korrigieren.</p><div class="scroll" tabindex="0" role="group" aria-label="Punktetabelle"><table>
      <thead><tr><th scope="col">Runde</th>${g.players.map(p => `<th scope="col" title="${esc(p)}">${esc(p)}</th>`).join('')}</tr></thead>
      <tbody>${g.rounds.map(row).join('')}</tbody><tfoot><tr><th scope="row">Summe</th>${e.totals.map(t => `<td>${t}</td>`).join('')}</tr></tfoot></table></div>
      <div class="legend"><span><b style="color:var(--coral-dk);text-decoration:underline">0</b> verzockt</span><span><b style="background:var(--honey);border:2px solid;border-radius:6px;padding:1px 5px">99</b> Flip 7</span>${e.counted < g.rounds.length ? '<span><s>Durchgestrichen</s>: zählt nicht, das Spiel war vorher entschieden</span>' : ''}</div>`;
  }

  /* ---------- Bildschirme ---------- */
  let installEvt = null, party = null;
  function render(opt = {}) {
    if (party) { party(); party = null; }
    keepAwake();
    if (!S.game) return renderSetup();
    const e = ev();
    if (e.finished) renderWin(e); else renderGame(e, opt);
  }

  function renderSetup() {
    $('#app').innerHTML = `<div class="wrap">${topbar()}
      <div class="hero"><div class="fan" aria-hidden="true">${[12, 7, 'x2'].map((c, i) => A.flipCard(c, { plain: true, cls: 'deal', style: `--d:${.15 + i * .18}s` })).join('')}</div>
        <h1>Punktezähler</h1><p>für eure Flip-7-Runde</p></div>
      <section class="panel"><h2>Wer spielt mit?</h2><p class="hint">In Sitzreihenfolge, links herum. Wer oben steht, gibt zuerst. Zum Umsortieren am Griff ${'☰'} ziehen.</p>
        <ol class="names"></ol>
        <div class="setup-row"><button class="btn" data-a="add">${IC.plus}Spieler dazu</button><button class="link" data-a="clear">Liste leeren</button></div></section>
      <button class="btn big start" data-a="start">Spiel starten</button>${footer()}</div>`;
    drawNames();
  }
  function drawNames(errs = []) {
    $('.names').innerHTML = S.names.map((n, i) => `<li class="pl ${errs[i] ? 'bad' : ''}" data-i="${i}">
      <button class="grip" aria-label="Platz ${i + 1} verschieben, Pfeiltasten hoch und runter">${IC.grip}</button>
      <input value="${esc(n)}" maxlength="16" placeholder="Name ${i + 1}" aria-label="Name ${i + 1}" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="next" ${errs[i] ? 'aria-invalid="true"' : ''}>
      <button class="del" data-a="del" aria-label="Platz ${i + 1} entfernen" ${S.names.length <= MIN ? 'disabled' : ''}>${IC.close}</button><p class="err" role="alert">${errs[i] || ''}</p></li>`).join('');
    $('[data-a=add]').style.display = S.names.length >= MAX ? 'none' : '';
  }
  const focusName = i => { const el = $$('.pl input')[i]; if (el) el.focus(); };
  function moveName(a, b) { if (b < 0 || b >= S.names.length) return false; S.names.splice(b, 0, S.names.splice(a, 1)[0]); save(); return true; }

  // Umsortieren per Ziehen
  document.addEventListener('pointerdown', e => {
    const grip = e.target.closest('.grip'); if (!grip || e.button) return;
    e.preventDefault(); if (document.activeElement) document.activeElement.blur();
    const li = grip.closest('.pl'), items = $$('.pl'), from = +li.dataset.i, tops = items.map(x => x.offsetTop), hts = items.map(x => x.offsetHeight + 8), y0 = e.clientY + scrollY;
    let to = from; li.classList.add('drag'); grip.setPointerCapture(e.pointerId);
    const move = m => {
      const dy = Math.max(tops[0] - tops[from], Math.min(tops.at(-1) - tops[from], m.clientY + scrollY - y0));
      li.style.transform = `translateY(${dy}px)`; const mid = tops[from] + dy + hts[from] / 2;
      to = 0; tops.forEach((t, i) => { if (mid > t) to = i; });
      items.forEach((x, i) => { if (x === li) return; x.style.transition = 'transform .15s';
        x.style.transform = i > from && i <= to ? `translateY(${-hts[from]}px)` : i < from && i >= to ? `translateY(${hts[from]}px)` : ''; });
      if (m.clientY > innerHeight - 60) scrollBy(0, 8); else if (m.clientY < 60) scrollBy(0, -8);
    };
    const end = () => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', end); grip.removeEventListener('pointercancel', end);
      if (to !== from) moveName(from, to); drawNames(); };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
  });

  function renderGame(e, { reveal, before } = {}) {
    const g = S.game, n = g.rounds.length;
    $('#app').innerHTML = `<div class="wrap game">${topbar()}
      <div class="head"><div class="rd"><small>Runde</small><b>${n + 1}</b></div><div class="dl">${IC.deal}<div><small>Es gibt</small><b>${esc(g.players[L.dealer(g.first, n, g.players.length)])}</b></div></div></div>
      ${e.tie.length ? `<div class="notice" role="status"><b>Gleichstand!</b>${esc(list(e.tie.map(i => g.players[i])))} liegen mit ${e.ranking[0].total} Punkten gleichauf. Spielt noch eine Runde, alle machen mit.</div>` : ''}
      <div class="cols"><div><div class="capt"><h2>Rangliste</h2><span>${n ? 'zuletzt' : 'Ziel: 200'}</span></div><ol class="ranks">${rankRows(e, reveal)}</ol>
      <div class="dock"><button class="btn big" data-a="enter">${L.readRound(g.draft).filled ? 'Weiter eintragen' : 'Punkte eintragen'}</button></div></div>
      <section class="panel tablebox"><h2>Alle Runden</h2>${table(e)}</section></div>
      ${footer()}<div style="text-align:center"><button class="link" data-a="quit">Spiel abbrechen</button></div></div>`;
    if (before && !calm.matches) $$('.rank').forEach(el => { // Plätze sichtbar tauschen
      const dy = before[el.dataset.p] - el.offsetTop, w = $('.bar i', el); if (dy) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 600, delay: 250, fill: 'backwards', easing: 'cubic-bezier(.3,1.2,.5,1)' });
      const old = before['w' + el.dataset.p]; if (old) w.animate([{ width: old }, { width: w.style.width }], { duration: 800, easing: 'ease-out' });
    });
  }
  const snapshot = () => { const m = {}; $$('.rank').forEach(el => { m[el.dataset.p] = el.offsetTop; m['w' + el.dataset.p] = $('.bar i', el).style.width; }); return m; };

  function renderWin(e) {
    const g = S.game, name = g.players[e.winner], fs = Math.min(50, Math.floor(360 / Math.max(7, name.length)));
    const crown = `<svg class="crown" viewBox="0 0 120 84" aria-hidden="true"><path d="M12 72 4 22l28 20L60 6l28 36 28-20-8 50Z" fill="${A.HONEY}" stroke="${A.INK}" stroke-width="6" stroke-linejoin="round"/><path d="M16 60h88" stroke="${A.INK}" stroke-width="4"/><g fill="${A.CORAL}" stroke="${A.INK}" stroke-width="4"><circle cx="60" cy="42" r="8"/><circle cx="32" cy="50" r="5"/><circle cx="88" cy="50" r="5"/></g></svg>`;
    $('#app').innerHTML = `<div class="win"><div class="rays"></div><div class="wrap">${topbar()}
      <div class="flip wcard deal" style="--d:.35s"><div class="flip-in"><div class="side back">${A.back().replace('viewBox', 'preserveAspectRatio="none" viewBox')}</div>
        <div class="side front">${crown}<span class="lbl">Gewonnen hat</span><h1 style="font-size:${fs}px">${esc(name)}</h1><span class="pts">${e.ranking[0].total}</span><small>Punkte</small></div></div></div>
      <div class="capt"><h2>Endrangliste</h2><span>nach ${e.counted} ${e.counted === 1 ? 'Runde' : 'Runden'}</span></div><ol class="ranks">${rankRows(e)}</ol>
      <div class="acts"><button class="btn big" style="font-size:23px" data-a="again">Nochmal mit denselben Spielern</button><button class="btn" data-a="newplayers">Neue Spieler</button><button class="btn" data-a="edit" data-r="${e.counted - 1}">${IC.edit}Letzte Runde korrigieren</button></div>
      <details class="panel"><summary>Alle Runden ansehen</summary>${table(e)}</details>${footer()}</div></div>`;
    if (!calm.matches) party = confetti();
    scrollTo(0, 0);
  }

  function confetti(z = 10) {
    const c = document.createElement('canvas'); c.id = 'confetti'; c.style.zIndex = z; document.body.append(c);
    const x = c.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1); let W, H, raf, t0 = performance.now(), last = t0;
    const fit = () => { W = innerWidth; H = innerHeight; c.width = W * dpr; c.height = H * dpr; x.scale(dpr, dpr); }; fit(); addEventListener('resize', fit);
    const P = Array.from({ length: Math.min(190, 90 + W / 8) }, (_, i) => ({ x: Math.random() * W, y: -20 - Math.random() * H * 1.1, v: 130 + Math.random() * 150, s: 7 + Math.random() * 8, a: Math.random() * 6, w: 2 + Math.random() * 5, c: A.COLORS[i % 13], k: i % 3 }));
    const stop = () => { cancelAnimationFrame(raf); removeEventListener('resize', fit); c.remove(); };
    const tick = t => {
      const dt = Math.min(.05, (t - last) / 1000); last = t; x.clearRect(0, 0, W, H); let alive = 0;
      for (const p of P) { p.y += p.v * dt; p.a += p.w * dt; if (p.y > H + 20) { if (t - t0 < 4500) p.y = -20; else continue; } alive++;
        x.save(); x.translate(p.x + Math.sin(p.a) * 18, p.y); x.rotate(p.a * .7); x.scale(1, Math.cos(p.a)); x.fillStyle = p.c; x.strokeStyle = A.INK; x.lineWidth = 1.2; x.beginPath();
        if (p.k === 0) x.arc(0, 0, p.s * .55, 0, 7); else if (p.k === 1) x.rect(-p.s * .5, -p.s * .7, p.s, p.s * 1.4); else { x.moveTo(-p.s * .7, p.s * .4); x.arc(0, p.s * .4, p.s * .7, Math.PI, 0); x.closePath(); }
        x.fill(); x.stroke(); x.restore(); }
      if (alive) raf = requestAnimationFrame(tick); else stop();
    };
    raf = requestAnimationFrame(tick); return stop;
  }

  /* ---------- Punkte eintragen ---------- */
  let entryEl = null, marked = false;
  function openEntry(mode) {
    const g = S.game; g.open = mode; save(); marked = false;
    const isEdit = mode === 'edit', r = isEdit ? g.edit.round : g.rounds.length;
    entryEl = openLayer(`<div class="wrap"><div class="ovh"><h2>${isEdit ? `Runde ${r + 1} korrigieren` : `Runde ${r + 1}`}<small>${isEdit ? 'Danach wird alles neu berechnet' : 'Für alle Mitspieler eintragen'}</small></h2><button class="icon-btn" data-a="close" aria-label="${isEdit ? 'Abbrechen' : 'Schließen, Eingaben bleiben erhalten'}">${IC.close}</button></div>
      <div class="grow">${g.players.map((p, i) => `<section class="erow" data-i="${i}"><div class="n"><b>${esc(p)}</b><span class="st"></span></div>
        <div class="c"><input inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="5" placeholder="Punkte" enterkeyhint="next" aria-label="Punkte für ${esc(p)}">
        <button class="btn bst" data-a="bust" aria-pressed="false">Verzockt</button><button class="btn crd" data-a="cards" aria-label="Karten antippen für ${esc(p)}">${IC.cards}Karten</button></div>
        <p class="calc"></p><p class="err" role="alert"></p></section>`).join('')}</div>
      <div class="dock"><button class="btn big" data-a="commit"></button></div></div>`, 'ov', () => {
      if (g.open === 'edit') g.edit = null;
      g.open = null; entryEl = null; save(); if (S.game === g && !g.committing) render();
    });
    drawEntry();
  }
  const formula = c => {
    const s = L.scoreCards(c); let t = c.n.length ? [...c.n].sort((a, b) => a - b).join(' + ') : '0';
    if (c.x2) t = (c.n.length > 1 ? `(${t})` : t) + ' × 2';
    if (c.p.length) t += ` + ${[...c.p].sort((a, b) => a - b).join(' + ')} Bonus`;
    return s.flip7 ? t + ' + 15 Flip 7' : t;
  };
  function drawEntry() {
    if (!entryEl) return; const es = entries(), R = L.readRound(es);
    $$('.erow', entryEl).forEach((el, i) => {
      const e = es[i], r = R.results[i], good = r.value !== null && !r.error, inp = $('input', el), miss = marked && !good;
      const v = e.bust ? '0' : L.hasCards(e.cards) ? String(r.value) : e.raw; if (inp.value !== v) inp.value = v;
      el.classList.toggle('done', good && !e.bust); el.classList.toggle('isbust', e.bust); el.classList.toggle('miss', miss);
      inp.setAttribute('aria-invalid', String(!!r.error || miss));
      $('.bst', el).setAttribute('aria-pressed', String(e.bust));
      $('.st', el).innerHTML = e.bust ? 'Verzockt, 0 Punkte' : good ? IC.check + 'Eingetragen' : miss ? (r.error ? 'Bitte prüfen' : 'Fehlt noch!') : '';
      $('.calc', el).textContent = !e.bust && L.hasCards(e.cards) ? `${formula(e.cards)} = ${r.value}` : '';
      const er = $('.err', el); if (er.textContent !== r.error) er.textContent = r.error;
    });
    const left = es.length - R.filled, edit = S.game.open === 'edit';
    $('[data-a=commit]', entryEl).innerHTML = left ? `Noch ${left} von ${es.length} offen` : edit ? 'Korrektur speichern' : 'Runde abschließen';
    save();
  }
  function commit() {
    const g = S.game, es = entries(), R = L.readRound(es);
    if (!R.ok) {
      marked = true; drawEntry(); const el = $('.erow.miss', entryEl);
      el.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
      toast(R.results.some(r => r.error) ? 'Bitte die markierten Einträge prüfen' : 'Bei den markierten Spielern fehlen noch Punkte'); return;
    }
    const was = ev(), before = snapshot(), edit = g.open === 'edit', clean = es.map(e => e.bust ? { raw: '', bust: true, cards: null } : L.hasCards(e.cards) ? { raw: '', bust: false, cards: e.cards } : { raw: String(+e.raw.trim()), bust: false, cards: null });
    if (edit) { g.rounds[g.edit.round] = clean; g.edit = null; } else { g.rounds.push(clean); g.draft = blank(g.players.length); }
    g.open = null; g.committing = true; closeLayer(); delete g.committing; save();
    scrollTo(0, 0); render({ reveal: true, before });
    if (edit) { const now = ev(); toast(was.finished && !now.finished ? 'Korrigiert. Das Spiel geht weiter!' : now.finished && !was.finished ? 'Korrigiert. Damit ist das Spiel entschieden!' : 'Korrigiert und neu berechnet'); }
  }

  /* ---------- Karten antippen ---------- */
  function openPicker(i) {
    const es = entries(), g = S.game; let c = es[i].cards ? copy(es[i].cards) : { n: [], p: [], x2: false };
    const b = id => `<button data-c="${id}" aria-pressed="false" aria-label="${id === 'x2' ? 'Bonuskarte mal 2' : typeof id === 'number' ? 'Zahlenkarte ' + id : 'Bonuskarte plus ' + id.slice(1)}">${A.flipCard(id, { small: true })}</button>`;
    const el = openLayer(`<div class="wrap"><div class="ovh"><h2>${esc(g.players[i])}<small>Alle ausliegenden Karten antippen</small></h2><button class="icon-btn" data-a="close" aria-label="Fertig">${IC.close}</button></div>
      <div class="grow"><h3 class="ptitle">Zahlenkarten<span class="pips" role="img"></span></h3><div class="pick">${[...Array(13).keys()].map(b).join('')}</div>
      <h3 class="ptitle b">Bonuskarten</h3><div class="pick bonus">${['+2', '+4', '+6', '+8', '+10', 'x2'].map(b).join('')}</div></div>
      <div class="dock pick-bot"><div class="sum" aria-live="polite"><span></span><b></b></div><button class="btn big" data-a="close">Fertig</button></div></div>`, 'ov', drawEntry);
    const draw = () => {
      const s = L.scoreCards(c), any = L.hasCards(c);
      $$('[data-c]', el).forEach(x => { const id = x.dataset.c, on = id === 'x2' ? c.x2 : id[0] === '+' ? c.p.includes(+id) : c.n.includes(+id);
        x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); x.disabled = !on && /^\d/.test(id) && s.flip7; });
      $('.pips', el).innerHTML = Array.from({ length: 7 }, (_, k) => `<i class="${k < c.n.length ? 'x' : ''}"></i>`).join(''); $('.pips', el).setAttribute('aria-label', `${c.n.length} von 7`);
      $('.sum span', el).textContent = any ? formula(c) : 'Noch keine Karte gewählt'; $('.sum b', el).textContent = any ? s.total : '–'; $('.sum', el).classList.toggle('f7', s.flip7);
    };
    $('.grow', el).addEventListener('click', e => {
      const x = e.target.closest('[data-c]'); if (!x || x.disabled) return; const id = x.dataset.c, was = L.scoreCards(c).flip7;
      const tog = (a, v) => { const k = a.indexOf(v); if (k < 0) a.push(v); else a.splice(k, 1); };
      if (id === 'x2') c.x2 = !c.x2; else tog(id[0] === '+' ? c.p : c.n, +id);
      es[i] = L.hasCards(c) ? { raw: '', bust: false, cards: copy(c) } : L.emptyEntry(); save(); draw();
      if (!was && L.scoreCards(c).flip7) {
        if (L.readRound(es).results[i].error) toast('Achtung: In dieser Runde ist schon ein Flip 7 eingetragen'); else celebrate(c.n);
      }
    });
    draw();
  }
  function celebrate(n) {
    const el = document.createElement('button'); el.className = 'party'; el.setAttribute('aria-label', 'Flip 7! 15 Extrapunkte. Antippen zum Schließen');
    el.innerHTML = `<div class="rays"></div><div class="seven">${[...n].sort((a, b) => a - b).map((x, i) => A.flipCard(x, { plain: true, small: true, cls: 'deal', style: `--i:${i};--d:${(.35 + i * .09).toFixed(2)}s` })).join('')}</div><h2>Flip 7!</h2><p>+15 Extrapunkte</p>`;
    document.body.append(el); el.focus(); if (navigator.vibrate) navigator.vibrate([40, 60, 40, 60, 120]);
    const stop = calm.matches ? () => {} : confetti(65); let t;
    const off = () => { clearTimeout(t); stop(); el.remove(); }; el.onclick = off; t = setTimeout(off, 3600);
  }

  /* ---------- Kurzregeln ---------- */
  function openRules() {
    const row = ids => `<div class="cardrow" aria-hidden="true">${ids.map(i => A.face(i, true)).join('')}</div>`;
    openLayer(`<div class="wrap"><div class="ovh"><h2>Kurzregeln</h2><button class="icon-btn" data-a="close" aria-label="Schließen">${IC.close}</button></div><div class="rules">
      <section class="panel"><h3>Darum geht’s</h3><p>Sammelt über mehrere Runden Punkte. Sobald jemand nach einer Runde mindestens <b>200</b> hat, ist Schluss, und die höchste Punktzahl gewinnt. Liegen mehrere gleichauf vorn, spielt ihr eine Runde mehr.</p></section>
      <section class="panel"><h3>So läuft eine Runde</h3><p>Reihum bekommt ihr offene Karten. Wer dran ist, entscheidet: <b>noch eine Karte</b> oder <b>aufhören</b> und die Punkte sichern.</p>
        ${row([5, 9, 5])}<p>Kommt eine Zahl, die schon vor dir liegt, hast du dich <b>verzockt</b>: 0 Punkte für diese Runde. Die Runde endet, wenn niemand mehr weitermacht. Dann gibt die Person links daneben.</p></section>
      <section class="panel"><h3>Flip 7</h3><p>Sieben verschiedene Zahlenkarten vor dir? Das ist ein <b>Flip 7</b>! Die Runde ist sofort vorbei und du bekommst <b>15 Punkte extra</b>. Das schafft höchstens eine Person pro Runde. Bonuskarten zählen dafür nicht mit.</p></section>
      <section class="panel"><h3>So wird gezählt</h3><ol><li>Zahlenkarten zusammenzählen</li><li>Bei <b>x2</b> diese Summe verdoppeln</li><li>Pluskarten dazurechnen</li><li>Bei Flip 7 noch 15 dazu</li></ol>
        ${row([12, 11, 5, 'x2', '+4'])}<p class="eq">(12 + 11 + 5) × 2 + 4 = 60</p><p>Mehr als <b>171</b> Punkte sind in einer Runde nicht möglich.</p></section>
      <section class="panel"><h3>Aktionskarten</h3><p>Sie bringen selbst keine Punkte:</p><ul><li><b>Freeze:</b> Die gewählte Person ist sofort raus, behält aber ihre Punkte.</li><li><b>Flip Three:</b> Die gewählte Person muss drei Karten hintereinander nehmen.</li><li><b>Second Chance:</b> Rettet dich einmal vor einer doppelten Zahl. Beide Karten kommen dann weg.</li></ul></section>
      <section class="panel"><h3>App auf den Startbildschirm</h3><ul><li><b>iPhone, iPad:</b> in Safari auf „Teilen“ tippen, dann „Zum Home-Bildschirm“.</li><li><b>Android:</b> im Chrome-Menü „App installieren“ oder „Zum Startbildschirm hinzufügen“.</li></ul><p>Danach klappt das Zählen auch ohne Internet.</p></section>
      </div>${footer()}<div style="height:24px"></div></div>`, 'ov');
  }

  /* ---------- Teilen ---------- */
  async function share() {
    const url = location.origin + location.pathname.replace(/index\.html$/, '');
    const data = { title: 'Flip-7-Punktezähler', text: 'Punkte zählen ohne Zettel – für unsere nächste Flip-7-Runde:', url };
    if (navigator.share) { try { await navigator.share(data); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); toast('Link kopiert. Jetzt einfach einfügen und verschicken!'); }
    catch (_) {
      const el = openLayer(`<div class="panel"><h2>App teilen</h2><p>Diesen Link kopieren und verschicken:</p><input readonly value="${esc(url)}" style="width:100%;padding:12px;margin-bottom:18px;border:2px solid;border-radius:10px;font-size:16px"><button class="btn honey" data-a="close">Fertig</button></div>`, 'ask');
      $('input', el).select();
    }
  }

  /* ---------- Display anlassen ---------- */
  // Nur während eines laufenden Spiels. Nach 20 Minuten ohne Berührung darf das Display wieder ausgehen.
  const IDLE = 20 * 60 * 1000; let lock = null, asking = false, idleT;
  const playing = () => !!S.game && !document.hidden && !ev().finished;
  const letSleep = () => { clearTimeout(idleT); if (lock) { const l = lock; lock = null; l.release().catch(() => {}); } };
  async function keepAwake() {
    if (!navigator.wakeLock) return;
    if (!playing()) { letSleep(); return; }
    clearTimeout(idleT); idleT = setTimeout(letSleep, IDLE);
    if (lock || asking) return;
    asking = true;
    try {
      const l = await navigator.wakeLock.request('screen'); lock = l;
      l.addEventListener('release', () => { if (lock === l) lock = null; });
    } catch (_) { /* z. B. Energiesparmodus: dann bleibt alles wie bisher */ }
    asking = false;
    if (!playing()) letSleep();
  }
  document.addEventListener('visibilitychange', keepAwake);
  document.addEventListener('pointerup', keepAwake);
  document.addEventListener('keyup', keepAwake);

  /* ---------- Spiel starten / beenden ---------- */
  function startGame(players, first = 0) {
    S.names = [...players]; S.game = { players: [...players], first, rounds: [], draft: blank(players.length), edit: null, open: null };
    save(); render(); scrollTo(0, 0);
  }
  const toSetup = () => { S.names = [...S.game.players]; S.game = null; save(); render(); scrollTo(0, 0); };

  const actions = {
    close: closeLayer, rules: openRules, share,
    add() { if (S.names.length >= MAX) return; S.names.push(''); save(); drawNames(); focusName(S.names.length - 1); },
    del(t) { S.names.splice(+t.closest('.pl').dataset.i, 1); save(); drawNames(); },
    clear() { S.names = ['', '']; save(); drawNames(); focusName(0); },
    start() {
      const errs = L.checkNames(S.names);
      if (errs.some(Boolean)) { drawNames(errs); focusName(errs.findIndex(Boolean)); return; }
      startGame(S.names.map(n => n.trim().replace(/\s+/g, ' ')));
    },
    enter() { openEntry('draft'); },
    edit(t) { const r = +t.closest('[data-r]').dataset.r; S.game.edit = { round: r, entries: copy(S.game.rounds[r]) }; openEntry('edit'); },
    bust(t) { const i = +t.closest('.erow').dataset.i, es = entries(); es[i] = es[i].bust ? L.emptyEntry() : { raw: '', bust: true, cards: null }; drawEntry(); },
    cards(t) { openPicker(+t.closest('.erow').dataset.i); },
    commit,
    again() { const g = S.game; startGame(g.players, L.dealer(g.first, ev().counted, g.players.length)); },
    newplayers: toSetup,
    quit() { ask('Spiel abbrechen?', 'Alle Punkte dieses Spiels werden gelöscht. Die Namen bleiben erhalten.', 'Ja, abbrechen', toSetup, 'Weiterspielen'); },
    async install() { if (!installEvt) return; const e = installEvt; installEvt = null; await e.prompt(); $$('[data-a=install]').forEach(x => x.remove()); }
  };
  document.addEventListener('click', e => { const t = e.target.closest('[data-a]'); if (t) actions[t.dataset.a](t); });
  document.addEventListener('input', e => {
    const p = e.target.closest('.pl'), r = e.target.closest('.erow');
    if (p) { S.names[+p.dataset.i] = e.target.value; p.classList.remove('bad'); $('.err', p).textContent = ''; save(); }
    if (r) { entries()[+r.dataset.i] = { raw: e.target.value, bust: false, cards: null }; drawEntry(); }
  });
  document.addEventListener('keydown', e => {
    const g = e.target.closest('.grip');
    if (g && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); const i = +g.closest('.pl').dataset.i, to = i + (e.key === 'ArrowUp' ? -1 : 1); if (moveName(i, to)) { drawNames(); $$('.grip')[to].focus(); } }
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    const p = e.target.closest('.pl'), r = e.target.closest('.erow');
    if (p) { e.preventDefault(); const i = +p.dataset.i; if (i < S.names.length - 1) focusName(i + 1); else if (e.target.value.trim() && S.names.length < MAX) actions.add(); }
    if (r) { e.preventDefault(); const next = $$('.erow', entryEl).slice(+r.dataset.i + 1).find(x => !$('input', x).value); if (next) $('input', next).focus(); else e.target.blur(); }
  });
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (!stack.length && !S.game) { const f = $('.foot'); if (f) f.outerHTML = footer(); } });
  addEventListener('appinstalled', () => { installEvt = null; });

  /* ---------- Los geht's ---------- */
  history.replaceState({ d: 0 }, '');
  render();
  if (S.game && S.game.open) openEntry(S.game.open);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
})();
