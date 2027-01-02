/*
 * O.R.T.I. 2.0 – Mer i TV-vyn (webb/index.html), byggt som Mer i mobilvyn (webb/mobil.js, Mer.draw):
 * grupperade listor med rubrik, rader med ikon, titel, underrad, värde och pil. Yuris önskan 2026-12-05.
 *
 * Arket #sheet och all logik i app.js stannar: fälten, knapparna och meddelandena behåller sina id:n och flyttas bara in
 * under en rad som fälls ut (som editRow i mobilvyn). Raderna som bara gör något (Connect, Budget, Mobilvy …) klickar
 * på app.js egna knappar, så att det finns ett enda ställe som gör jobbet.
 * Knappen längst till höger i listen heter nu Mer och har samma ikon som fliken i mobilvyn.
 */
(function () {
  'use strict';
  var d = document, $ = function (id) { return d.getElementById(id); };
  var sheet = $('sheet'), box = sheet && sheet.querySelector('.box');
  if (!box || box.dataset.mer) return;
  box.dataset.mer = '1';

  var NS = 'http://www.w3.org/2000/svg';
  var ICON = {
    lista: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
    tema: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 0 0 17z" fill="currentColor" stroke="none"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
    tv: '<rect x="3" y="4.5" width="18" height="12" rx="2.5"/><path d="M8.5 20h7"/>',
    budget: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="M3.5 9.5h17M7 14.5h4"/><circle cx="16.5" cy="14.5" r="1.3"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    sync: '<path d="M19.5 12a7.5 7.5 0 0 1-13.2 4.9M4.5 12a7.5 7.5 0 0 1 13.2-4.9"/><path d="M17.7 3.5v3.6h-3.6M6.3 20.5v-3.6h3.6"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    music: '<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5h4"/>',
    cloud: '<path d="M7 18.5h10.5a4 4 0 0 0 .6-8 6 6 0 0 0-11.6 1.6A3.3 3.3 0 0 0 7 18.5z"/>',
    key: '<circle cx="8" cy="15" r="3.8"/><path d="M10.8 12.2L19 4M15.5 7.5l2.5 2.5M17.5 5.5l2 2"/>',
    rotate: '<rect x="4" y="8" width="16" height="9" rx="2.5"/><path d="M8 4.5h5a4 4 0 0 1 4 4"/><path d="M15.5 6.5l1.5 2 2-1.5"/>',
    remote: '<rect x="7" y="2.5" width="10" height="19" rx="5"/><circle cx="12" cy="8.5" r="2.2"/><path d="M10 14h4M10 17h4"/>',
    hand: '<path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4.5a1.5 1.5 0 0 1 3 0V11M14 10.5V6a1.5 1.5 0 0 1 3 0v7.5a7 7 0 0 1-7 7 6 6 0 0 1-5.2-3L3 14.2a1.5 1.5 0 0 1 2.5-1.6L8 15"/>',
    start: '<path d="M4 11.5L12 5l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
    chev: '<path d="M9 5.5l6.5 6.5L9 18.5"/>',
    mer: '<circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/>'
  };

  function el(tag, cls, parent, text) {
    var e = d.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function svg(path, parent) {
    var s = d.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = path;
    if (parent) parent.appendChild(s);
    return s;
  }
  function read(k, def) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? def : v; } catch (e) { return def; } }

  // Den gamla sidans avsnitt, hittade på rubriken (app.js kör redan sina lyssnare på fälten inuti)
  var old = {};
  [].forEach.call(box.querySelectorAll('section'), function (s) {
    var h = s.querySelector('h3');
    old[h ? h.textContent.trim() : (s.id || 'knappar')] = s;
  });
  var install = $('s-install');

  /** Flyttar ett gammalt avsnitts innehåll (utom rubriken) in i en utfällbar ruta. */
  function take(sec) {
    var f = d.createDocumentFragment();
    if (!sec) return f;
    [].slice.call(sec.childNodes).forEach(function (n) { if (!(n.nodeType === 1 && n.tagName === 'H3')) f.appendChild(n); });
    return f;
  }

  // MARK: - Arket: rubrik, listor

  $('s-title').textContent = 'Mer';
  var head = box.querySelector('.head');
  var body = el('div', 'mer');
  [].slice.call(box.children).forEach(function (n) { if (n !== head) n.hidden = true; });
  box.appendChild(body);
  box.classList.add('mer-box');

  function group(title, foot) {
    if (title) el('h3', 'mer-h', body, title);
    var l = el('div', 'mer-list', body);
    if (foot) el('p', 'mer-foot', body, foot);
    return l;
  }

  function row(list, icon, title, sub, onclick, value, tone) {
    var r = el('button', 'mer-row' + (tone ? ' ' + tone : ''), list);
    r.type = 'button';
    svg(icon, el('span', 'mer-ri', r));
    var t = el('span', 'mer-rt', r);
    el('b', '', t, title);
    if (sub) el('span', '', t, sub);
    var v = el('span', 'mer-rv', r, value || '');
    svg(ICON.chev, r).setAttribute('class', 'mer-chev');
    r.addEventListener('click', onclick);
    r.val = function (x, ok) { v.textContent = x || ''; v.className = 'mer-rv' + (ok ? ' ok' : ''); };
    return r;
  }

  /** Rad som fäller ut ett gammalt avsnitt under sig, som editRow i mobilvyn. */
  function fold(list, icon, title, sub, sec, value) {
    var pane = el('div', 'mer-pane');
    pane.hidden = true;
    pane.appendChild(take(sec));
    var r = row(list, icon, title, sub, function () {
      pane.hidden = !pane.hidden;
      r.classList.toggle('open', !pane.hidden);
      r.setAttribute('aria-expanded', String(!pane.hidden));
      if (!pane.hidden) { var i = pane.querySelector('input:not([readonly]):not([type=checkbox])'); if (i && !('ontouchstart' in window)) setTimeout(function () { i.focus(); }, 60); }
    }, value);
    r.setAttribute('aria-expanded', 'false');
    list.insertBefore(pane, r.nextSibling);
    r.pane = pane;
    return r;
  }

  /** Strömbrytare som rad: den gamla kryssrutan (med app.js lyssnare) flyttas till höger i raden. */
  function toggle(list, icon, title, sub, input) {
    var r = el('label', 'switch mer-row mer-switch', list);
    svg(icon, el('span', 'mer-ri', r));
    var t = el('span', 'mer-rt', r);
    el('b', '', t, title);
    if (sub) el('span', '', t, sub);
    if (input) r.appendChild(input);
    return r;
  }

  function click(id) { return function () { var b = $(id); if (b) b.click(); }; }

  // MARK: - Innehållet, i mobilvyns ordning

  var rows = {};

  if (window.OrtiUtseendeVy) {
    rows.tema = row(group('Utseende'), ICON.tema, 'Tema och färgläge', '', function () { OrtiUtseendeVy.open(); });
  }

  var vg = group('Konton och nycklar');
  rows.valv = fold(vg, ICON.lock, 'O.R.T.I.-valvet', 'Alla nycklar och länkar, krypterade med din huvudfras', old['O.R.T.I.-valvet']);
  rows.tvk = fold(vg, ICON.tv, 'Nycklar på TV:arna', 'Vilka nycklar och länkar TV:arna har', old['Nycklar på TV:arna']);
  rows.keys = fold(vg, ICON.key, 'Nycklar i den här webbläsaren', 'IPTV, TMDB, Claude, Plex och Stremio', old['Nycklar i den här webbläsaren']);

  var og = group('O.R.T.I.');
  rows.connect = row(og, ICON.mer, 'O.R.T.I. Connect', 'Styr TV:arna, sök och prata med O.R.T.I.', click('s-connect'));
  rows.connect.querySelector('.mer-ri').innerHTML = '<img src="ikoner/emblem.png" alt="">';
  if (window.OrtiAgent) {
    // Agenten: vem som svarar (O.R.T.I. eller SELMA). Väljs i Utseende → Agent eller i Connects flik O.R.T.I.
    var ad = OrtiAgent.def();
    rows.agent = row(og, ICON.mer, 'Prata med ' + ad.namn, 'Byt agent under Utseende eller i samtalet', click('b-agent'));
    var ai = document.createElement('img'); ai.src = ad.id === 'orti' ? 'ikoner/emblem.png' : OrtiAgent.src(ad.ikon); ai.alt = '';
    var ri = rows.agent.querySelector('.mer-ri'); ri.textContent = ''; ri.appendChild(ai);
    OrtiAgent.on(function (a) {
      rows.agent.querySelector('.mer-rt b').textContent = 'Prata med ' + a.namn;
      ai.src = a.id === 'orti' ? 'ikoner/emblem.png' : OrtiAgent.src(a.ikon);
    });
  }
  rows.pair = fold(og, ICON.link, 'Lägg till My TV i Connect', 'Så kan Connect styra den här webbläsaren', old['O.R.T.I. Connect']);
  rows.budget = row(og, ICON.budget, 'Hushållsbudget', 'Privat, krypterad i valvet', click('b-budget'));
  // Hemmalistan (egen app i Lovable): inköpslistan, det vi har hemma och butikernas priser. Egen flik, egen inloggning.
  rows.hemmalistan = row(og, ICON.lista, 'Hemmalistan', 'Inköpslistan, det vi har hemma och butikernas priser', function () {
    var w = null;
    try { w = window.open('https://hemmalistan.lovable.app', '_blank'); if (w) w.opener = null; } catch (e) {}
    if (!w) location.href = 'https://hemmalistan.lovable.app';
  });
  // O.R.T.I. Studio (webb/studio.html): prova ändringar i O.R.T.I. och få en prompt till Claude
  rows.studio = row(og, '<path d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10z"/><path d="M13.5 7.5l3 3"/><path d="M18 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>', 'O.R.T.I. Studio', 'Prova ändringar och skapa en prompt till Claude', function () {
    location.href = (window.WEBB_home || String)('studio.html');
  });
  // Hemma i levande 3D (webb/hemma3d.html, Yuri 2027-01-02): lamporna via Home Assistant, modellen från Mac minin
  rows.hemma3d = row(og, '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>', 'Hemma i 3D', 'Tänd, dimra och färga lamporna i en levande modell av hemmet', function () {
    location.href = (window.WEBB_home || String)('hemma3d.html');
  });
  // AI:n hemma (O3-207, webb/fraga-ai.js)
  if (window.OrtiFraga) rows.fraga = row(og, '<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 17h-7l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z"/><path d="M8 10h8M8 13h5"/>', 'Fråga AI:n hemma', 'Skriv en fråga, Mac minin svarar. Inget lämnar huset', function () { OrtiFraga.open(); });
  // 3D-hjärnan (Yuri 2026-12-28): börjar vid ugglan; trycket på ugglan eller hjärnan i fliken Hemma öppnar samma sida
  rows.hjarna = row(og, '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="1.8"/><circle cx="8" cy="7.8" r="1.1"/><circle cx="16.6" cy="9" r="1.1"/><circle cx="9.2" cy="16.6" r="1.1"/><path d="M8.7 8.7l2 2M15.6 9.6l-2 1.4M9.8 15.6l1.2-2"/>', 'O.R.T.I.:s hjärna', 'Hela O.R.T.I. i 3D: flyg in genom ugglan och res mellan solsystemen', function () {
    location.href = (window.WEBB_home || String)('neural-universe-test.html');
  });
  // O.R.T.I. Roadmap (Yuri 2026-12-20): ORTI 3.0 i hjärnan (neural-universe-test.html?orti3=karta); 2.0 som historik
  rows.roadmap = row(og, '<path d="M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z"/><path d="M9 4v13.5"/><path d="M15 6.5V20"/>', 'O.R.T.I. Roadmap', 'ORTI 3.0: var vi är, vad som är kvar och processen', function () {
    location.href = (window.WEBB_home || String)('neural-universe-test.html?orti3=karta');
  });
  rows.roadmap2 = row(og, '<path d="M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z"/><path d="M9 4v13.5"/><path d="M15 6.5V20"/>', 'Roadmap 2.0 (historik)', 'Den gamla planen för O.R.T.I. 2.0', function () {
    location.href = (window.WEBB_home || String)('roadmap.html');
  });
  rows.reload = row(og, ICON.sync, 'Ladda om flikarna', 'Laddar om Hemma, Jobbet och IPTV med den senaste koden', click('s-reload'));

  var sg = group('Inställningar');
  rows.strom = fold(sg, ICON.cloud, 'Strömproxy', 'För live-tv, filmer och serier i webbläsaren', old['Strömproxy för IPTV']);
  rows.spotify = fold(sg, ICON.music, 'Spotify', 'Spotify-rutan i Jobbet', old['Spotify']);
  rows.rem = fold(sg, ICON.bell, 'Mission Control (Jobbet)', 'Påminnelserna från iPhonen', old['Mission Control (Jobbet)']);
  rows.start = row(sg, ICON.start, 'Startvy', 'Vad My TV öppnar med på den här enheten', function () {
    var sk = read('webb.skal', {});
    sk.vy = sk.vy === 'mobil' ? 'tv' : 'mobil';
    try { localStorage.setItem('webb.skal', JSON.stringify(sk)); } catch (e) {}
    drawValues();
  });
  rows.mobil = row(sg, ICON.phone, 'Öppna mobilvyn', 'Byggd för iPhone och iPad', click('s-mobil'));

  var vis = group('Visning', 'Piltangenterna, Enter och Esc fungerar som fjärrkontrollen. På mobilen flyttar ett svep markeringen, och musens hjul går upp och ner.');
  toggle(vis, ICON.rotate, 'Liggande bild', 'När telefonen hålls stående', $('s-rotate'));
  toggle(vis, ICON.remote, 'Fjärrkontrollen vid start', 'Visas när My TV startar', $('s-remote'));

  var dg = group('');
  rows.forget = row(dg, ICON.trash, 'Glöm allt i den här webbläsaren', 'Nycklar, favoriter och inställningar', function () {
    var b = $('s-forget');
    if (!b) return;
    b.click();
    if (b.dataset.sure) rows.forget.querySelector('.mer-rt b').textContent = 'Tryck igen för att glömma allt';
  }, '', 'danger');

  if (install) { install.hidden = false; body.appendChild(install); }

  // MARK: - Värdena till höger i raderna, varje gång arket öppnas

  function drawValues() {
    if (rows.tema && window.OrtiUtseende) {
      try {
        var us = OrtiUtseende.state();
        rows.tema.querySelector('.mer-rt').lastChild.textContent = us.tema.namn + ', ' + ({auto: 'följer enheten', light: 'ljust', dark: 'mörkt'})[us.cfg.lage];
      } catch (e) {}
    }
    var on = !!(window.Valv && Valv.on && Valv.on());
    rows.valv.val(on ? 'inloggad' : 'utloggad', on);
    var st = read('webb.strom', null);
    rows.strom.val(st ? 'inlagd' : 'saknas', !!st);
    var sp = window.WebSpotify;
    rows.spotify.val(sp ? (sp.connected() ? 'inloggad' : sp.configured() ? 'inte inloggad' : 'saknas') : '', !!(sp && sp.connected()));
    var rt = window.TvNycklar ? TvNycklar.remTopic() : '';
    rows.rem.val(rt ? 'inlagd' : 'saknas', !!rt);
    var dl = read('webb.delat', {}), n = ['iptv', 'tmdb', 'claude', 'plex', 'stremio'].filter(function (k) { return dl[k]; }).length;
    rows.keys.val(n + ' av 5', n > 0);
    rows.start.val(read('webb.skal', {}).vy === 'mobil' ? 'Mobilvy' : 'TV-vy');
    rows.forget.querySelector('.mer-rt b').textContent = 'Glöm allt i den här webbläsaren';
  }

  // Temaraden: underraden fylls i drawValues
  if (rows.tema) el('span', '', rows.tema.querySelector('.mer-rt'), '');
  drawValues();

  // Arket öppnas av app.js (b-set och Spotify-rutan): värdena ritas om, och alla utfällda rader stängs
  new MutationObserver(function () {
    if (sheet.hidden) return;
    drawValues();
    [].forEach.call(body.querySelectorAll('.mer-pane'), function (p) { p.hidden = true; });
    [].forEach.call(body.querySelectorAll('.mer-row.open'), function (r) { r.classList.remove('open'); r.setAttribute('aria-expanded', 'false'); });
    box.scrollTop = 0;
  }).observe(sheet, {attributes: true, attributeFilter: ['hidden']});

  // Spotify-rutan i Jobbet öppnar arket och rullar till #s-spotify-sec: fäll ut Spotify-raden i stället
  var spSec = $('s-spotify-sec');
  if (spSec) spSec.scrollIntoView = function () { setTimeout(function () { rows.spotify.click(); rows.spotify.scrollIntoView({block: 'start'}); }, 0); };

  // MARK: - Knappen i listen: Mer, med mobilvyns ikon
  var bs = $('b-set');
  if (bs) {
    bs.title = 'Mer';
    bs.setAttribute('aria-label', 'Mer');
    bs.innerHTML = '';
    svg(ICON.mer, bs).setAttribute('class', 'mer-dots');
  }
})();
