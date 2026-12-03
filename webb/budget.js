/*
 * Hushållsbudgeten i O.R.T.I. Hem (webb/budget.html). Samma budget som Claude-artifacten "Hushållsbudget": inkomster,
 * fasta och rörliga utgifter, års- och periodkostnader, sparande och separata räkningar, budget mot utfall per månad,
 * kreditkortets abonnemang och en årsöversikt.
 *
 * Privat: repot är publikt, så här finns bara koden. Beloppen ligger krypterade med huvudfrasen i O.R.T.I.-valvet,
 * en post per år (Valv.post('budget-<år>')), och hålls bara i minnet medan sidan är öppen; ingenting om budgeten
 * sparas i webbläsaren utom vilken flik och månad som visades. Utan inloggning i valvet syns bara inloggningsrutan.
 */
(function () {
  'use strict';

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Maj', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dec'];
  var MLONG = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
  // Ett nytt år läggs till här (start = första månaden, 0 = januari).
  var YEARS = [{year: 2026, start: 9}, {year: 2027, start: 0}];
  var GROUP_DEF = [
    {id: 'inc', title: 'Inkomster', kind: 'in'},
    {id: 'fix', title: 'Fasta utgifter', kind: 'out'},
    {id: 'var', title: 'Rörliga utgifter', kind: 'out'},
    {id: 'ann', title: 'Års- & periodkostnader', kind: 'out'},
    {id: 'sav', title: 'Sparande', kind: 'save'},
    {id: 'sep', title: 'Separata räkningar', kind: 'sep'}
  ];

  var nf = new Intl.NumberFormat('sv-SE', {maximumFractionDigits: 0});
  function kr(n) { return nf.format(Math.round(n || 0)) + ' kr'; }
  function z() { var a = []; for (var i = 0; i < 12; i++) a.push(0); return a; }
  function nl() { var a = []; for (var i = 0; i < 12; i++) a.push(null); return a; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function uid() { return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function $(id) { return document.getElementById(id); }
  var A = function (s) { return '<span class="amt">' + s + '</span>'; };   // belopp som döljs med Dölj

  // Inbyggd i mobilvyn: utan egen tillbaka-pil.
  var INB = /[?&]inbyggd\b/.test(location.search);
  if (INB) document.documentElement.classList.add('inbyggd');
  else $('back').href = (window.WEBB_home || String)(/iPhone|iPad|Android/.test(navigator.userAgent) ? 'mobil.html#hem' : 'index.html');

  function arr12(a, fill) {
    var out = [];
    for (var i = 0; i < 12; i++) {
      var v = Array.isArray(a) ? a[i] : undefined;
      out.push(v === null || v === undefined || v === '' ? fill : (isFinite(+v) ? +v : fill));
    }
    return out;
  }
  function emptyBudget() {
    return normalize({year: year, startMonth: yearDef().start, groups: [], subs: []});
  }
  function normalize(s) {
    var st = {year: s.year || year, startMonth: s.startMonth >= 0 && s.startMonth < 12 ? s.startMonth | 0 : yearDef().start, groups: [], subs: []};
    GROUP_DEF.forEach(function (def) {
      var g = (s.groups || []).filter(function (x) { return x.id === def.id; })[0] || {items: []};
      st.groups.push({id: def.id, title: g.title || def.title, kind: def.kind,
        items: (g.items || []).map(function (it) {
          return {id: it.id || uid(), name: it.name || '', card: !!it.card, budget: arr12(it.budget, 0), actual: arr12(it.actual, null)};
        })});
    });
    var sep = st.groups.filter(function (g) { return g.id === 'sep'; })[0];
    if (!sep.items.some(function (i) { return i.card; })) sep.items.unshift({id: 'kort', name: 'Kreditkort', card: true, budget: z(), actual: nl()});
    st.subs = (s.subs || []).map(function (x) {
      return {id: x.id || uid(), name: x.name || '', amount: +x.amount || 0,
        from: Math.min(12, Math.max(1, +x.from || 1)), to: Math.min(12, Math.max(1, +x.to || 12))};
    });
    return st;
  }

  // MARK: - Läge

  var state = null, loaded = false, rev, lastSaved = '', saving = false, dirty = false, saveTimer = 0, deferred = false, loadErr = '';
  var tab = 'month', sheet = null, gen = 0;
  var today = new Date();
  var year = YEARS.some(function (y) { return y.year === today.getFullYear(); }) ? today.getFullYear() : YEARS[YEARS.length - 1].year;
  var month = today.getMonth();
  try {
    var mem = JSON.parse(localStorage.getItem('webb.budget.vy') || 'null');
    if (mem) {
      if (['month', 'card', 'year'].indexOf(mem.tab) >= 0) tab = mem.tab;
      if (YEARS.some(function (y) { return y.year === mem.year; })) { year = mem.year; if (mem.month >= 0 && mem.month < 12) month = mem.month; }
    }
  } catch (e) {}
  function remember() { try { localStorage.setItem('webb.budget.vy', JSON.stringify({tab: tab, year: year, month: month})); } catch (e) {} }
  function yearDef() { return YEARS.filter(function (y) { return y.year === year; })[0]; }
  function store(y) { return Valv.post('budget-' + (y || year)); }

  function S() { return (state && state.startMonth) || 0; }
  function active() { var a = []; for (var i = S(); i < 12; i++) a.push(i); return a; }
  function cardBudget(m) { return state.subs.reduce(function (s, x) { return s + (x.from <= m + 1 && x.to >= m + 1 ? (+x.amount || 0) : 0); }, 0); }
  function itemBudget(it, m) { return it.card ? cardBudget(m) : (it.budget[m] || 0); }
  function subYear() { return state.subs.reduce(function (s, x) { return s + (+x.amount || 0) * Math.max(0, x.to - Math.max(x.from, S() + 1) + 1); }, 0); }
  function periodLabel() { return S() > 0 ? MLONG[S()] + '–december ' + state.year : 'hela ' + state.year; }
  function grp(id) { return state.groups.filter(function (g) { return g.id === id; })[0]; }
  function findItem(gid, iid) { var g = grp(gid); return {g: g, it: g && g.items.filter(function (i) { return i.id === iid; })[0]}; }
  function cardItem() { return grp('sep').items.filter(function (i) { return i.card; })[0]; }

  function totals(m) {
    var b = {in: 0, out: 0, save: 0, sep: 0}, a = {in: 0, out: 0, save: 0, sep: 0}, any = false;
    state.groups.forEach(function (g) {
      g.items.forEach(function (it) {
        b[g.kind] += itemBudget(it, m);
        var v = it.actual[m];
        if (v !== null) { a[g.kind] += v; if (g.kind !== 'sep') any = true; }
      });
    });
    b.left = b.in - b.out - b.save; a.left = a.in - a.out - a.save;
    return {b: b, a: a, any: any};
  }
  function gsum(g, m, w) { return g.items.reduce(function (s, it) { return s + (w === 'b' ? itemBudget(it, m) : (it.actual[m] == null ? 0 : it.actual[m])); }, 0); }
  function ghasA(g, m) { return g.items.some(function (it) { return it.actual[m] !== null; }); }

  function parseAmt(s) {
    var t = String(s == null ? '' : s).replace(/kr/gi, '').replace(/\s/g, '').replace(',', '.');
    if (t === '') return null;
    var n = Number(t);
    return isFinite(n) ? n : NaN;
  }

  // MARK: - Status och sparande (valvet)

  var toastT = 0;
  function toast(t) {
    var e = $('toast'); e.textContent = t; e.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { e.classList.remove('on'); }, 2600);
  }
  function setStatus(t, err) { var e = $('state'); e.textContent = t; e.classList.toggle('err', !!err); }

  function save() {
    dirty = true; setStatus('Sparar…');
    clearTimeout(saveTimer); saveTimer = setTimeout(flush, 600);
  }
  function flush() {
    if (saving || !dirty || !state) return Promise.resolve();
    saving = true; dirty = false;
    var body = JSON.parse(JSON.stringify(state)), str = JSON.stringify(body), myGen = gen;
    return store().save(body, rev).then(function (r) {
      if (myGen !== gen) return;
      rev = r.rev; lastSaved = str;
      setStatus('Sparat i valvet · krypterat');
    }, function (e) {
      if (myGen !== gen) return;
      if (e.konflikt) {
        // En annan enhet sparade emellan: den senaste versionen visas, och ändringen här görs om.
        state = e.data ? normalize(e.data) : null; rev = e.rev; lastSaved = JSON.stringify(e.data || '');
        toast('Budgeten ändrades på en annan enhet – visar den senaste. Gör om din sista ändring.');
        setStatus('Hämtad från valvet');
        if (isEditing()) deferred = true; else render();
      } else {
        dirty = true;
        setStatus('Sparades inte: ' + e.message + '. Ändra något igen när du har nät.', true);
      }
    }).then(function () {
      saving = false;
      if (dirty && myGen === gen) flush();
    });
  }

  function isEditing() {
    var a = document.activeElement;
    return !!sheet || !!(a && a.matches && a.matches('#budget input, #budget select'));
  }

  function load(quiet) {
    var myGen = gen;
    if (!quiet) setStatus('Hämtar från valvet…');
    return store().load().then(function (r) {
      if (myGen !== gen || saving || dirty) return;
      var str = r.data ? JSON.stringify(r.data) : '';
      rev = r.rev; loadErr = '';
      if (loaded && str === lastSaved) { setStatus('Privat · krypterad i valvet'); return; }
      state = r.data ? normalize(r.data) : null; lastSaved = str; loaded = true;
      setStatus('Privat · krypterad i valvet');
      if (isEditing()) { deferred = true; return; }
      render();
    }, function (e) {
      if (myGen !== gen) return;
      loaded = true; loadErr = e.message;
      setStatus('Kunde inte hämta budgeten: ' + e.message, true);
      if (!state) render();
    });
  }

  function switchYear(y) {
    if (y === year) return;
    clearTimeout(saveTimer);
    (dirty ? flush() : Promise.resolve()).then(function () {
      gen++;
      year = y; month = yearDef().start;
      state = null; loaded = false; lastSaved = ''; rev = undefined; deferred = false; saving = false; dirty = false;
      remember(); render(); window.scrollTo(0, 0);
      load();
    });
  }

  // MARK: - Ritning

  function head() {
    var showM = loaded && state && tab !== 'year';
    return '<div class="bar"><div class="row1">' +
      '<div class="seg" role="group" aria-label="År">' + YEARS.map(function (y) {
        return '<button data-act="year" data-k="' + y.year + '" aria-pressed="' + (y.year === year) + '">' + (y.start > 0 ? MONTHS[y.start] + '–dec ' : '') + y.year + '</button>';
      }).join('') + '</div>' +
      '<div class="seg tabs" role="tablist">' + [['month', 'Månad'], ['card', 'Kreditkort'], ['year', 'Året']].map(function (x) {
        return '<button role="tab" data-act="tab" data-k="' + x[0] + '" aria-selected="' + (tab === x[0]) + '">' + x[1] + '</button>';
      }).join('') + '</div></div>' +
      (showM ? '<div class="months" id="months">' + active().map(function (i) {
        return '<button data-act="month" data-k="' + i + '" aria-pressed="' + (i === month) + '">' + MONTHS[i] + '</button>';
      }).join('') + '</div>' : '') + '</div>';
  }

  function render() {
    var root = $('budget'), body;
    if (!loaded) body = '<div class="empty"><h2>Hämtar budgeten…</h2><p class="note">Låser upp beloppen med valvets nyckel.</p></div>';
    else if (!state && loadErr) body = '<div class="empty"><h2>Budgeten gick inte att hämta</h2><p class="note">' + esc(loadErr) + '</p><button class="btn" data-act="reload">Försök igen</button></div>';
    else if (!state) body = '<div class="empty"><h2>Ingen budget för ' + year + ' ännu</h2>' +
      '<p class="note">Importera budgeten från Claude (filen Hushallsbudget.json) eller börja från färdiga grupper för inkomster, utgifter och sparande.</p>' +
      '<div class="btns"><button class="btn" data-act="import">Importera fil</button><button class="pri" data-act="create">Skapa budget</button></div></div>';
    else {
      if (month < S()) month = S();
      body = tab === 'month' ? monthView() : tab === 'card' ? cardView() : yearView();
      body += '<div class="tools"><button class="btn" data-act="export">Spara en kopia (fil)</button><button class="btn" data-act="import">Importera fil</button>' +
        '<p class="note">Kopian är okrypterad: spara den bara där du vill ha den.</p></div>';
    }
    root.innerHTML = head() + body;
    var strip = $('months');
    if (strip) { var c = strip.children[month - S()]; if (c) strip.scrollLeft = c.offsetLeft - strip.clientWidth / 2 + c.offsetWidth / 2; }
  }

  function kpi(l, b, a, any) {
    return '<div class="kpi"><div class="k">' + l + '</div><div class="v num">' + A(kr(b)) + '</div><div class="u num">' + (any ? 'utfall ' + A(kr(a)) : 'budget') + '</div></div>';
  }
  function summaryHTML(m) {
    var t = totals(m);
    return '<div><div class="lbl">Kvar att fördela i ' + MLONG[m] + '</div>' +
      '<div class="big num' + (t.b.left < 0 ? ' neg' : '') + '">' + A(kr(t.b.left)) + '</div>' +
      '<div class="sub num">' + (t.any ? 'Utfall hittills: <strong class="' + (t.a.left < 0 ? 'neg' : '') + '">' + A(kr(t.a.left)) + '</strong>' : 'Inget utfall ifyllt för månaden än') + '</div></div>' +
      '<div class="kpis">' + kpi('Inkomster', t.b.in, t.a.in, t.any) + kpi('Utgifter', t.b.out, t.a.out, t.any) + kpi('Sparande', t.b.save, t.a.save, t.any) + '</div>' +
      '<p class="note num">Separata räkningar ' + A(kr(t.b.sep)) + ' ingår inte i resultatet.</p>';
  }
  function meterHTML(g, it, m) {
    if (!(g.kind === 'out' || g.kind === 'sep')) return '';
    var b = itemBudget(it, m), a = it.actual[m];
    if (a === null || !(b > 0)) return '';
    return '<div class="meter' + (a > b ? ' over' : '') + '"><i style="width:' + (Math.min(a / b, 1) * 100).toFixed(1) + '%"></i></div>';
  }
  function rowHTML(g, it, m) {
    var b = itemBudget(it, m), a = it.actual[m];
    var bc = it.card
      ? '<button class="bc link num" data-act="gocard" title="Räknas fram från abonnemangen">' + A(kr(b)) + '</button>'
      : '<button class="bc num' + (b === 0 ? ' zero' : '') + '" data-act="edit" aria-label="Ändra budget för ' + esc(it.name) + '">' + A(kr(b)) + '</button>';
    return '<div class="ln" data-g="' + g.id + '" data-i="' + esc(it.id) + '"><div class="nm"><span>' + esc(it.name) + '</span>' + meterHTML(g, it, m) + '</div>' + bc +
      '<input class="ac num" data-act="actual" inputmode="decimal" autocomplete="off" value="' + (a === null ? '' : nf.format(a)) + '" placeholder="–" aria-label="Utfall ' + esc(it.name) + ' ' + MLONG[m] + '"></div>';
  }
  function monthView() {
    var m = month;
    return '<section class="sum" id="summary">' + summaryHTML(m) + '</section>' + state.groups.map(function (g) {
      return '<section class="grp"><div class="gh"><h2>' + esc(g.title) + '</h2><span class="t num" id="gtb-' + g.id + '">' + A(kr(gsum(g, m, 'b'))) + '</span>' +
        '<span class="t a num" id="gta-' + g.id + '">' + (ghasA(g, m) ? A(kr(gsum(g, m, 'a'))) : '–') + '</span></div>' +
        '<div class="cols"><span></span><span>Budget</span><span>Utfall</span></div>' +
        g.items.map(function (it) { return rowHTML(g, it, m); }).join('') +
        '<button class="add" data-act="add" data-g="' + g.id + '">+ Lägg till rad</button>' +
        (g.kind === 'sep' ? '<p class="gnote">Ingår inte i Kvar att fördela. Kreditkortets budget räknas fram från abonnemangen.</p>' : '') +
        (g.id === 'ann' ? '<p class="gnote">Fyll i årskostnader den månad de betalas.</p>' : '') + '</section>';
    }).join('');
  }
  function updateDerived(gid, iid) {
    var s = $('summary'); if (s) s.innerHTML = summaryHTML(month);
    var f = findItem(gid, iid), g = f.g, it = f.it;
    if (!g) return;
    var hb = $('gtb-' + g.id), ha = $('gta-' + g.id);
    if (hb) hb.innerHTML = A(kr(gsum(g, month, 'b')));
    if (ha) ha.innerHTML = ghasA(g, month) ? A(kr(gsum(g, month, 'a'))) : '–';
    var row = document.querySelector('.ln[data-g="' + gid + '"][data-i="' + iid + '"] .nm');
    if (row && it) row.innerHTML = '<span>' + esc(it.name) + '</span>' + meterHTML(g, it, month);
  }

  // Kreditkortet
  function cardCalcHTML(m) {
    var b = cardBudget(m), a = cardItem().actual[m], d = a === null ? null : b - a;
    return '<div><div class="lbl">Abonnemang på kortet i ' + MLONG[m] + '</div><div class="big num">' + A(kr(b)) + '</div>' +
      '<div class="sub num">' + (d === null ? 'Fyll i räkningen när den kommer' : d >= 0 ? 'Räkningen blev <strong class="pos">' + A(kr(d)) + '</strong> lägre än abonnemangen'
        : 'Räkningen blev <strong class="neg">' + A(kr(-d)) + '</strong> högre än abonnemangen') + '</div></div>';
  }
  function cardView() {
    var m = month, a = cardItem().actual[m];
    function opts(sel) { return MONTHS.map(function (x, i) { return '<option value="' + (i + 1) + '"' + (i + 1 === sel ? ' selected' : '') + '>' + x + '</option>'; }).join(''); }
    var rows = state.subs.map(function (s) {
      return '<div class="sr" data-s="' + esc(s.id) + '">' +
        '<input class="f sn" id="sn-' + esc(s.id) + '" data-act="sub" data-k="name" value="' + esc(s.name) + '" placeholder="Namn, t.ex. Netflix" aria-label="Abonnemang">' +
        '<button class="x sd" data-act="delsub" aria-label="Ta bort ' + esc(s.name || 'abonnemang') + '">Ta bort</button>' +
        '<div class="sa"><input class="f num" data-act="sub" data-k="amount" inputmode="decimal" value="' + (s.amount ? nf.format(s.amount) : '') + '" placeholder="0" aria-label="Kronor per månad"><span class="note">kr/mån</span></div>' +
        '<div class="sg"><select class="f" data-act="sub" data-k="from" aria-label="Från månad">' + opts(s.from) + '</select><span class="note">–</span>' +
        '<select class="f" data-act="sub" data-k="to" aria-label="Till månad">' + opts(s.to) + '</select></div></div>';
    }).join('');
    return '<section class="sum"><div id="cardcalc">' + cardCalcHTML(m) + '</div>' +
      '<div class="cardin"><label for="card-actual" class="note">Kortets räkning för ' + MLONG[m] + ' (utfall)</label>' +
      '<input class="ac num" id="card-actual" data-act="cardactual" inputmode="decimal" value="' + (a === null ? '' : nf.format(a)) + '" placeholder="–"></div>' +
      '<p class="note num" id="cardyear">Abonnemangen kostar ' + A(kr(subYear())) + ' för ' + periodLabel() + '. Kortet ingår inte i resultatet.</p></section>' +
      '<section class="grp"><div class="gh" style="grid-template-columns:1fr auto"><h2>Abonnemang på kortet</h2><span class="t num">' + state.subs.length + ' st</span></div>' +
      (rows || '<p class="note" style="margin-top:14px">Inga abonnemang ännu. Lägg till det som dras på kortet varje månad, med belopp och vilka månader det gäller.</p>') +
      '<button class="add" data-act="addsub">+ Lägg till abonnemang</button></section>';
  }

  // Året
  function niceTicks(min, max) {
    var span = (max - min) || 1, raw = span / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    var step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p, lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, t = [];
    for (var v = lo; v <= hi + step / 2; v += step) t.push(Math.round(v));
    return {lo: lo, hi: hi, t: t};
  }
  function chartSVG(per) {
    var W = 360, H = 200, x0 = 46, x1 = 352, y0 = 14, y1 = 168, vals = [0];
    per.forEach(function (p) { vals.push(p.b.left, p.any ? p.a.left : 0); });
    var nt = niceTicks(Math.min.apply(null, vals), Math.max.apply(null, vals));
    function y(v) { return y1 - (v - nt.lo) / (nt.hi - nt.lo || 1) * (y1 - y0); }
    var slot = (x1 - x0) / 12, bw = slot * 0.56, off = (x1 - x0 - slot * per.length) / 2;
    function tk(v) { return Math.abs(v) >= 1000 ? nf.format(v / 1000) + ' tkr' : nf.format(v); }
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Kvar att fördela per månad, budget och utfall">';
    nt.t.forEach(function (v) {
      s += '<line x1="' + x0 + '" x2="' + x1 + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="' + (v === 0 ? 'rgba(196,228,242,.55)' : 'rgba(72,124,156,.32)') + '" stroke-width="1"/>' +
        '<text class="amt" x="' + (x0 - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end" font-size="10" fill="rgba(196,228,242,.62)">' + tk(v) + '</text>';
    });
    per.forEach(function (p, i) {
      var cx = x0 + off + slot * i + slot / 2, v = p.b.left, top = Math.min(y(v), y(0)), h = Math.max(1, Math.abs(y(v) - y(0)));
      s += '<rect x="' + (cx - bw / 2) + '" y="' + top + '" width="' + bw + '" height="' + h + '" rx="2" fill="' + (v < 0 ? '#E5614F' : '#487C9C') + '" opacity="' + (p.m === month ? 1 : .8) + '"><title>' + MONTHS[p.m] + ': budget ' + kr(v) + '</title></rect>';
      if (p.any) s += '<circle cx="' + cx + '" cy="' + y(p.a.left) + '" r="4.2" fill="#02060D" stroke="#D9A441" stroke-width="2"><title>' + MONTHS[p.m] + ': utfall ' + kr(p.a.left) + '</title></circle>';
      s += '<text x="' + cx + '" y="' + (H - 14) + '" text-anchor="middle" font-size="10" fill="rgba(196,228,242,.62)">' + MONTHS[p.m] + '</text>';
    });
    return s + '</svg>';
  }
  function yearView() {
    var ms = active(), per = ms.map(function (m) { var t = totals(m); t.m = m; return t; });
    function sum(k, w) { return per.reduce(function (s, p) { return s + p[w][k]; }, 0); }
    var anyA = per.some(function (p) { return p.any; });
    var yb = {in: sum('in', 'b'), out: sum('out', 'b'), save: sum('save', 'b'), left: sum('left', 'b'), sep: sum('sep', 'b')};
    var ya = {in: sum('in', 'a'), out: sum('out', 'a'), save: sum('save', 'a'), left: sum('left', 'a')};
    var rate = yb.in ? yb.save / yb.in * 100 : 0;
    function cls(v) { return v < 0 ? 'neg' : ''; }
    var rows = per.map(function (p) {
      return '<tr><td>' + MONTHS[p.m] + '</td><td>' + A(kr(p.b.in)) + '</td><td>' + A(kr(p.b.out)) + '</td><td>' + A(kr(p.b.save)) + '</td>' +
        '<td class="' + cls(p.b.left) + '">' + A(kr(p.b.left)) + '</td><td class="' + (p.any ? cls(p.a.left) : '') + '">' + (p.any ? A(kr(p.a.left)) : '–') + '</td></tr>';
    }).join('');
    var cats = state.groups.map(function (g) {
      var items = g.items.map(function (it) {
        var b = ms.reduce(function (s, m) { return s + itemBudget(it, m); }, 0);
        var has = ms.some(function (m) { return it.actual[m] !== null; });
        var a = ms.reduce(function (s, m) { return s + (it.actual[m] == null ? 0 : it.actual[m]); }, 0);
        return '<div class="ln"><div class="nm"><span>' + esc(it.name) + '</span></div><span class="num" style="text-align:right">' + A(kr(b)) + '</span>' +
          '<span class="num dim" style="text-align:right">' + (has ? A(kr(a)) : '–') + '</span></div>';
      }).join('');
      var gb = ms.reduce(function (s, m) { return s + gsum(g, m, 'b'); }, 0);
      return '<section class="grp"><div class="gh"><h2>' + esc(g.title) + '</h2><span class="t num">' + A(kr(gb)) + '</span><span></span></div>' +
        '<div class="cols"><span></span><span>Budget år</span><span>Utfall år</span></div>' + items + '</section>';
    }).join('');
    return '<section class="sum"><div><div class="lbl">Kvar att fördela, ' + periodLabel() + '</div>' +
      '<div class="big num ' + cls(yb.left) + '">' + A(kr(yb.left)) + '</div>' +
      '<div class="sub num">' + (anyA ? 'Utfall hittills: <strong class="' + cls(ya.left) + '">' + A(kr(ya.left)) + '</strong>. ' : '') + 'Sparkvot ' + A(rate.toFixed(1).replace('.', ',') + ' %') + '</div></div>' +
      '<div class="kpis">' + kpi('Inkomster', yb.in, ya.in, anyA) + kpi('Utgifter', yb.out, ya.out, anyA) + kpi('Sparande', yb.save, ya.save, anyA) + '</div>' +
      '<p class="note num">Separata räkningar ' + A(kr(yb.sep)) + ' under perioden, utanför resultatet.</p></section>' +
      '<section class="chart"><div class="legend"><span><i style="background:#487C9C"></i>Budget, kvar per månad</span>' +
      '<span><i style="background:#02060D;border:2px solid #D9A441;border-radius:50%"></i>Utfall</span></div>' + chartSVG(per) + '</section>' +
      '<h3>Månad för månad</h3><div class="tw"><table class="num"><thead><tr><th>Månad</th><th>Inkomster</th><th>Utgifter</th><th>Sparande</th><th>Kvar budget</th><th>Kvar utfall</th></tr></thead>' +
      '<tbody>' + rows + '</tbody><tfoot><tr><td>Totalt</td><td>' + A(kr(yb.in)) + '</td><td>' + A(kr(yb.out)) + '</td><td>' + A(kr(yb.save)) + '</td>' +
      '<td class="' + cls(yb.left) + '">' + A(kr(yb.left)) + '</td><td>' + (anyA ? A(kr(ya.left)) : '–') + '</td></tr></tfoot></table></div>' +
      '<h3>Per kategori</h3>' + cats;
  }

  // MARK: - Arket (ny rad / ändra budget)

  function openSheet(gid, iid) {
    var f = findItem(gid, iid), g = f.g, it = f.it;
    if (!g) return;
    var scope;
    if (it) scope = active().every(function (m) { return it.budget[m] === it.budget[S()]; }) ? 'all' : 'one';
    else scope = g.id === 'ann' ? 'one' : 'all';
    sheet = {gid: gid, iid: it ? it.id : null, scope: scope, confirm: false, err: ''};
    renderSheet(true);
  }
  function closeSheet() { sheet = null; $('sheet-root').innerHTML = ''; if (deferred) { deferred = false; render(); } }
  function renderSheet(focus) {
    var root = $('sheet-root');
    if (!sheet) { root.innerHTML = ''; return; }
    var f = findItem(sheet.gid, sheet.iid), g = f.g, it = f.it, m = month;
    var pn = $('sh-name'), pa = $('sh-amt');
    var name = pn ? pn.value : (it ? it.name : ''), amt = pa ? pa.value : (it && it.budget[m] ? nf.format(it.budget[m]) : '');
    var yt = it ? active().reduce(function (s, i) { return s + it.budget[i]; }, 0) : 0;
    function radio(v, l) { return '<label class="radio"><input type="radio" name="sh-scope" value="' + v + '"' + (sheet.scope === v ? ' checked' : '') + '> ' + l + '</label>'; }
    root.innerHTML = '<div class="backdrop" data-sh="backdrop"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh-title">' +
      '<h2 id="sh-title">' + (it ? 'Ändra ' + esc(it.name) : 'Ny rad i ' + esc(g.title.toLowerCase())) + '</h2>' +
      '<label>Namn<input class="f" id="sh-name" value="' + esc(name) + '" autocomplete="off"></label>' +
      '<label>Belopp per månad (kr)<input class="f num" id="sh-amt" inputmode="decimal" value="' + esc(amt) + '" placeholder="0" autocomplete="off"></label>' +
      '<fieldset><legend>Gäller</legend>' + radio('all', 'Alla månader') + radio('one', 'Bara ' + MLONG[m]) +
      (m < 11 ? radio('fwd', MLONG[m].charAt(0).toUpperCase() + MLONG[m].slice(1) + ' – december') : '') + '</fieldset>' +
      (it ? '<p class="note num">För ' + periodLabel() + ' just nu: ' + A(kr(yt)) + '</p>' : '') +
      '<p class="err-msg" role="alert">' + esc(sheet.err) + '</p><div class="acts">' +
      (it ? (sheet.confirm ? '<div class="r"><button class="btn dangerfill" data-sh="del-yes">Ta bort raden</button><button class="btn" data-sh="del-no">Behåll</button></div>'
        : '<button class="btn danger" data-sh="del">Ta bort</button>') : '<span></span>') +
      '<div class="r"><button class="btn" data-sh="cancel">Avbryt</button><button class="pri" data-sh="save">Spara</button></div></div></div></div>';
    if (focus) setTimeout(function () { var e = $(it ? 'sh-amt' : 'sh-name'); if (e) e.focus(); }, 30);
  }
  function sheetSave() {
    var f = findItem(sheet.gid, sheet.iid), g = f.g, it = f.it;
    var name = $('sh-name').value.trim(), amt = parseAmt($('sh-amt').value);
    var sel = document.querySelector('input[name="sh-scope"]:checked'), scope = sel ? sel.value : 'all';
    sheet.scope = scope;
    if (!name) { sheet.err = 'Ge raden ett namn.'; renderSheet(); return; }
    if (isNaN(amt)) { sheet.err = 'Skriv beloppet som en siffra, t.ex. 1 250.'; renderSheet(); return; }
    var v = amt == null ? 0 : amt, item = it || {id: uid(), name: name, card: false, budget: z(), actual: nl()}, i;
    item.name = name;
    if (scope === 'all') for (i = 0; i < 12; i++) item.budget[i] = i >= S() ? v : 0;
    else if (scope === 'one') item.budget[month] = v;
    else for (i = month; i < 12; i++) item.budget[i] = v;
    if (!it) g.items.push(item);
    sheet = null; $('sheet-root').innerHTML = ''; deferred = false; save(); render();
  }

  // MARK: - Kopia och import (okrypterad fil, bara när Yuri ber om den)

  function exportAll() {
    if (dirty) flush();
    Promise.all(YEARS.map(function (y) {
      return y.year === year && state ? Promise.resolve({data: state}) : store(y.year).load();
    })).then(function (rs) {
      var out = {hushallsbudget: 1, exporterad: new Date().toISOString(), years: {}};
      rs.forEach(function (r, i) { if (r.data) out.years[YEARS[i].year] = r.data; });
      var url = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], {type: 'application/json'}));
      var a = document.createElement('a');
      a.href = url; a.download = 'Hushallsbudget.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    }, function (e) { toast('Kopian gick inte att göra: ' + e.message); });
  }
  /** Läser filen från Claude-artifacten eller en egen kopia: {years: {"2026": {...}}} (eller {y2026, main} som i artifactens databas). */
  function importFile(file) {
    var rd = new FileReader();
    rd.onload = function () {
      var j;
      try { j = JSON.parse(rd.result); } catch (e) { toast('Filen är inte en budget (JSON).'); return; }
      var ys = (j && j.years) || {};
      if (j && j.y2026 && !ys[2026]) ys[2026] = j.y2026;
      if (j && j.main && !ys[2027]) ys[2027] = j.main;
      var found = YEARS.filter(function (y) { var d = ys[y.year]; return d && Array.isArray(d.groups); });
      if (!found.length) { toast('Hittade ingen budget för ' + YEARS.map(function (y) { return y.year; }).join(' eller ') + ' i filen.'); return; }
      if (!confirm('Importera ' + found.map(function (y) { return y.year; }).join(' och ') + '? Det som redan ligger i valvet för de åren ersätts.')) return;
      setStatus('Importerar…');
      var chain = Promise.resolve();
      found.forEach(function (y) {
        chain = chain.then(function () {
          var st = ys[y.year]; st.year = y.year;
          if (!(st.startMonth >= 0)) st.startMonth = y.start;
          var s = store(y.year);
          return s.load().then(function (cur) { return s.save(normalize(st), cur.rev); });
        });
      });
      chain.then(function () {
        toast('Importerat: ' + found.map(function (y) { return y.year; }).join(' och ') + '. Ligger nu krypterat i valvet.');
        gen++; state = null; loaded = false; lastSaved = ''; rev = undefined; dirty = false; saving = false;
        render(); load();
      }, function (e) { setStatus('Importen sparades inte: ' + e.message, true); });
    };
    rd.readAsText(file);
  }

  // MARK: - Händelser

  var root = $('budget');
  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]'); if (!t) return;
    var act = t.getAttribute('data-act');
    if (act === 'tab') { tab = t.getAttribute('data-k'); remember(); render(); window.scrollTo(0, 0); }
    else if (act === 'year') switchYear(+t.getAttribute('data-k'));
    else if (act === 'month') { month = +t.getAttribute('data-k'); remember(); render(); }
    else if (act === 'create') { state = emptyBudget(); save(); render(); }
    else if (act === 'reload') { loaded = false; render(); load(); }
    else if (act === 'edit') { var r = t.closest('.ln'); openSheet(r.getAttribute('data-g'), r.getAttribute('data-i')); }
    else if (act === 'add') openSheet(t.getAttribute('data-g'), null);
    else if (act === 'gocard') { tab = 'card'; remember(); render(); window.scrollTo(0, 0); }
    else if (act === 'addsub') {
      var s = {id: uid(), name: '', amount: 0, from: 1, to: 12};
      state.subs.push(s); save(); render();
      setTimeout(function () { var x = $('sn-' + s.id); if (x) x.focus(); }, 0);
    } else if (act === 'delsub') {
      var id = t.closest('.sr').getAttribute('data-s');
      state.subs = state.subs.filter(function (x) { return x.id !== id; }); save(); render();
    } else if (act === 'export') exportAll();
    else if (act === 'import') $('imp-file').click();
  });
  $('imp-file').addEventListener('change', function () { var f = this.files && this.files[0]; this.value = ''; if (f) importFile(f); });

  function setNum(t, apply) {
    var v = parseAmt(t.value);
    if (isNaN(v)) { t.setCustomValidity('Skriv en siffra'); t.reportValidity(); return false; }
    t.setCustomValidity(''); apply(v); return true;
  }
  root.addEventListener('change', function (e) {
    var t = e.target, act = t.getAttribute('data-act'); if (!act || !state) return;
    if (act === 'actual') {
      var r = t.closest('.ln'), it = findItem(r.getAttribute('data-g'), r.getAttribute('data-i')).it; if (!it) return;
      if (!setNum(t, function (v) { it.actual[month] = v; t.value = v === null ? '' : nf.format(v); })) return;
      save(); updateDerived(r.getAttribute('data-g'), r.getAttribute('data-i'));
    } else if (act === 'cardactual') {
      var card = cardItem();
      if (!setNum(t, function (v) { card.actual[month] = v; t.value = v === null ? '' : nf.format(v); })) return;
      save(); $('cardcalc').innerHTML = cardCalcHTML(month);
    } else if (act === 'sub') {
      var sid = t.closest('.sr').getAttribute('data-s'), s = state.subs.filter(function (x) { return x.id === sid; })[0]; if (!s) return;
      var k = t.getAttribute('data-k');
      if (k === 'name') s.name = t.value.trim();
      else if (k === 'amount') { if (!setNum(t, function (v) { s.amount = v == null ? 0 : v; t.value = s.amount ? nf.format(s.amount) : ''; })) return; }
      else { s[k] = +t.value; if (s.from > s.to) { if (k === 'from') s.to = s.from; else s.from = s.to; render(); } }
      save();
      var c = $('cardcalc'); if (c) c.innerHTML = cardCalcHTML(month);
      var y = $('cardyear'); if (y) y.innerHTML = 'Abonnemangen kostar ' + A(kr(subYear())) + ' för ' + periodLabel() + '. Kortet ingår inte i resultatet.';
    }
  });
  root.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.matches('input')) e.target.blur(); });
  document.addEventListener('focusout', function () { setTimeout(function () { if (deferred && !isEditing()) { deferred = false; render(); } }, 0); });

  var sr = $('sheet-root');
  sr.addEventListener('click', function (e) {
    if (!sheet) return;
    var t = e.target.closest('[data-sh]'); if (!t) return;
    var a = t.getAttribute('data-sh');
    if (a === 'backdrop' && e.target === t) closeSheet();
    else if (a === 'cancel') closeSheet();
    else if (a === 'save') sheetSave();
    else if (a === 'del') { sheet.confirm = true; renderSheet(); }
    else if (a === 'del-no') { sheet.confirm = false; renderSheet(); }
    else if (a === 'del-yes') {
      var g = findItem(sheet.gid, sheet.iid).g, iid = sheet.iid;
      g.items = g.items.filter(function (i) { return i.id !== iid; });
      sheet = null; sr.innerHTML = ''; deferred = false; save(); render();
    }
  });
  sr.addEventListener('change', function (e) { if (sheet && e.target.name === 'sh-scope') sheet.scope = e.target.value; });
  sr.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.matches('input.f')) { e.preventDefault(); sheetSave(); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sheet) closeSheet(); });

  // Dölj beloppen (någon tittar): suddas ut tills knappen trycks igen. Bara valet sparas i webbläsaren.
  function setHidden(on) {
    document.body.classList.toggle('hidden-amounts', on);
    $('hide').setAttribute('aria-pressed', on ? 'true' : 'false');
    $('hide').textContent = on ? 'Visa' : 'Dölj';
    try { localStorage.setItem('webb.budget.dolj', on ? '1' : ''); } catch (e) {}
  }
  $('hide').onclick = function () { setHidden(!document.body.classList.contains('hidden-amounts')); };
  try { setHidden(localStorage.getItem('webb.budget.dolj') === '1'); } catch (e) {}

  // MARK: - Start

  function start() {
    var on = window.Valv && Valv.on();
    $('login').hidden = !!on;
    $('budget').hidden = !on;
    $('hide').hidden = !on;
    if (!on) { setStatus('Låst · logga in med huvudfrasen'); return; }
    render();
    load();
  }

  $('lf').addEventListener('submit', function (e) { e.preventDefault(); });
  $('lgo').addEventListener('click', function (e) {
    e.preventDefault();
    var m = $('lmsg');
    m.className = 'msg'; m.textContent = 'Låser upp…';
    $('lgo').disabled = true;
    Valv.login($('lp').value, '', false).then(function (r) {
      $('lgo').disabled = false;
      if (r.nytt) { m.className = 'msg err'; m.textContent = 'Inget valv med den frasen. Stämmer den? Valvet skapas i My TV → Mer → O.R.T.I.-valvet.'; return; }
      if (!r.ok) { m.className = 'msg err'; m.textContent = 'Valvet: ' + (r.error || 'fel'); return; }
      m.textContent = ''; $('lp').value = '';
      start();
    }, function (er) { $('lgo').disabled = false; m.className = 'msg err'; m.textContent = er.message; });
  });

  // Tillbaka till sidan: hämta det senaste (en annan enhet kan ha ändrat), om inget håller på att ändras här.
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (dirty) { clearTimeout(saveTimer); flush(); } return; }
    if (window.Valv && Valv.on() && loaded && !dirty && !saving) load(true);
  });
  window.addEventListener('pagehide', function () { if (dirty) flush(); });
  // Mobilvyn (mobil.html) säger till när budgeten visas igen.
  window.addEventListener('message', function (e) {
    if (e.origin === location.origin && e.data === 'budget:visas' && window.Valv && Valv.on() && loaded && !dirty && !saving) load(true);
  });

  start();
})();
