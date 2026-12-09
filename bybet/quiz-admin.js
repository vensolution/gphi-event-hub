/* ByBet Admin > Quiz Tournament. Loaded by admin.html. Uses the admin passcode (PW) and the quiz Apps Script (QUIZ_API).
   Nothing here is trusted by the server: every action is checked again in quiz-tournament.gs. */
(function () {
  'use strict';
  var $ = function (i) { return document.getElementById(i); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var host, st = { list: [], code: '', d: null, tab: 'over', poll: 0, busy: false, qf: 'all', pf: 'all', pq: '', editQ: null, editR: null, showRF: false, audit: [] };
  var BASEURL = location.origin + location.pathname.replace(/[^\/]*$/, '');
  var urlPlayer = function (c) { return BASEURL + 'quiz.html?e=' + encodeURIComponent(c); };
  var urlStart = function (c) { return BASEURL + 'quiz-start.html?e=' + encodeURIComponent(c); };
  var urlStation = function (c) { return BASEURL + 'quiz-station.html?e=' + encodeURIComponent(c); };
  var urlBoard = function (c) { return BASEURL + 'quiz-leaderboard.html?e=' + encodeURIComponent(c); };
  var urlHost = function (c) { return BASEURL + 'quiz-host.html?e=' + encodeURIComponent(c); };
  var fmtT = function (ms) { return ms ? new Date(ms).toLocaleString('en-PH', { hour12: true }) : ''; };
  var secs = function (ms) { return (ms / 1000).toFixed(1); };

  function css() {
    if ($('qa-css')) return;
    var s = document.createElement('style'); s.id = 'qa-css';
    s.textContent = [
      '.qa-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 12px}.qa-bar .sp{flex:1}',
      '.qa-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 14px}.qa-tabs button{background:#9aa3b533;color:inherit;font-size:13px;padding:9px 13px}.qa-tabs button.on{background:var(--a);color:#fff}',
      '.qa-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}.qa-g label{margin-top:6px}.qa-g .w2{grid-column:1/-1}',
      '.qa-k{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px}.qa-k div{background:#9aa3b51f;border-radius:12px;padding:8px 14px;min-width:110px}.qa-k b{display:block;font-size:22px}.qa-k span{font-size:12px;color:var(--m)}',
      '.qa-lk{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:10px 0;border-bottom:1px solid var(--ln)}.qa-lk:last-child{border:0}.qa-lk .u{flex:1;min-width:200px;font-size:13px;word-break:break-all;color:var(--a)}',
      '.qa-b{display:inline-block;font-size:11px;font-weight:700;padding:2px 9px;border-radius:99px;vertical-align:middle;margin-left:6px}',
      '.qa-open{background:#dcfce7;color:#166534}.qa-run{background:#fef3c7;color:#92400e}.qa-end{background:#e5e7eb;color:#4b5563}.qa-dq{background:#fee2e2;color:#991b1b}.qa-fin{background:#ede9fe;color:#5b21b6}',
      '.qa-t td,.qa-t th{white-space:nowrap}.qa-t td button{padding:6px 9px;font-size:12px;margin:1px}.qa-r1 td{background:#fef9c3}.qa-r2 td{background:#f1f5f9}.qa-r3 td{background:#ffedd5}',
      '[data-theme=dark] .qa-r1 td{background:#4a3f0a}[data-theme=dark] .qa-r2 td{background:#2b3142}[data-theme=dark] .qa-r3 td{background:#4a2f17}',
      '.qa-q{border:1px solid var(--ln);border-radius:12px;padding:10px 12px;margin-bottom:8px}.qa-q .o{font-size:13px;color:var(--m)}.qa-q .o b{color:var(--ok)}',
      '.qa-rc{border:1px solid var(--ln);border-radius:14px;padding:14px;margin-bottom:12px}.qa-rc h4{margin:0 0 4px;font-size:17px}',
      '.qa-live{background:#9aa3b51a;border-radius:12px;padding:10px 12px;margin-top:10px}.qa-live .big{font-size:20px;font-weight:700}',
      '.qa-qr{display:flex;gap:16px;flex-wrap:wrap;align-items:center}.qa-qr svg{width:180px;height:180px;background:#fff;padding:8px;border-radius:12px}',
      '.qa-mo{position:fixed;inset:0;background:#000a;z-index:80;display:flex;align-items:center;justify-content:center;padding:14px}.qa-mo>div{background:var(--c);color:var(--t);border-radius:16px;padding:20px;max-width:460px;width:100%;max-height:92vh;overflow:auto}',
      '.qa-mo h3{margin:0 0 8px}.qa-mo .bt{display:flex;gap:8px;justify-content:flex-end;margin-top:14px;flex-wrap:wrap}.qa-mo .er{color:var(--er);font-size:13px;min-height:18px}',
      '.qa-full{position:fixed;inset:0;background:#fff;z-index:90;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;color:#111;text-align:center;padding:20px}.qa-full svg{width:min(80vmin,640px);height:min(80vmin,640px)}',
      'button.dg{background:var(--er)}.qa-chk{display:flex;align-items:center;gap:8px;margin-top:8px}.qa-chk input{width:auto}'
    ].join('');
    document.head.appendChild(s);
  }

  /* ---------- server ---------- */
  function call(a, d) {
    if (!window.QUIZ_API) return Promise.resolve({ ok: false, error: 'The Quiz Apps Script link is not set. Paste it in bybet/quiz-config.js.' });
    return fetch(window.QUIZ_API, { method: 'POST', body: JSON.stringify(Object.assign({ a: a, pass: PW }, d || {})) }).then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, error: 'Could not reach the Quiz server. Check the internet and the link in quiz-config.js.' }; });
  }
  function banner(t, ok) { var b = $('qa-note'); if (!b) return; b.textContent = t || ''; b.className = 'bn ' + (ok ? 'ok' : 'er'); b.hidden = !t; if (t && ok) setTimeout(function () { if (b.textContent === t) b.hidden = true; }, 7000); if (t) b.scrollIntoView({ block: 'nearest' }); }

  /* ---------- dialogs ---------- */
  function ask(o) {   // o: {title, body(html), reason, fields:[{id,label,type,value}], ok, danger, typed}
    return new Promise(function (res) {
      var m = document.createElement('div'); m.className = 'qa-mo';
      var f = (o.fields || []).map(function (x) { return '<label>' + esc(x.label) + '</label><input id="qa-f-' + x.id + '" type="' + (x.type || 'text') + '" value="' + esc(x.value || '') + '" ' + (x.ph ? 'placeholder="' + esc(x.ph) + '"' : '') + '>'; }).join('');
      m.innerHTML = '<div role="dialog" aria-modal="true"><h3>' + esc(o.title) + '</h3><div>' + (o.body || '') + '</div>' + f +
        (o.reason ? '<label>Reason (saved in the audit log)</label><input id="qa-f-reason" placeholder="e.g. Used a second phone">' : '') +
        (o.typed ? '<label>Type <b>' + esc(o.typed) + '</b> to confirm</label><input id="qa-f-typed" autocomplete="off">' : '') +
        '<div class="er" id="qa-er"></div><div class="bt"><button class="g" id="qa-no">Cancel</button><button id="qa-yes" class="' + (o.danger ? 'dg' : 'gr') + '">' + esc(o.ok || 'Confirm') + '</button></div></div>';
      document.body.appendChild(m);
      var first = m.querySelector('input'); if (first) first.focus(); else $('qa-yes').focus();
      var close = function (v) { m.remove(); res(v); };
      $('qa-no').onclick = function () { close(null); };
      m.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(null); });
      $('qa-yes').onclick = function () {
        var v = {}; (o.fields || []).forEach(function (x) { v[x.id] = $('qa-f-' + x.id).value; });
        if (o.reason) { v.reason = $('qa-f-reason').value.trim(); if (v.reason.length < 3) { $('qa-er').textContent = 'Please type a reason (at least 3 characters).'; return; } }
        if (o.typed && $('qa-f-typed').value.trim().toUpperCase() !== o.typed.toUpperCase()) { $('qa-er').textContent = 'Please type ' + o.typed + ' exactly.'; return; }
        close(v);
      };
    });
  }
  function copy(t, b) { var done = function () { var o = b.textContent; b.textContent = 'Copied ✓'; setTimeout(function () { b.textContent = o; }, 1400); }; navigator.clipboard ? navigator.clipboard.writeText(t).then(done, function () { prompt('Copy this:', t); }) : prompt('Copy this:', t); }

  /* ---------- QR ---------- */
  function qrSvg(url, cell) { var q = qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: cell || 6, margin: 2, scalable: true }); }
  function qrPng(url, name) {
    var q = qrcode(0, 'M'); q.addData(url); q.make(); var n = q.getModuleCount(), px = 12, m = 3, c = document.createElement('canvas'); c.width = c.height = (n + m * 2) * px;
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
    for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect((k + m) * px, (r + m) * px, px, px);
    var a = document.createElement('a'); a.download = name + '.png'; a.href = c.toDataURL('image/png'); document.body.appendChild(a); a.click(); a.remove();
  }
  function fullQr(url, title) {
    var d = document.createElement('div'); d.className = 'qa-full'; d.innerHTML = '<h1 style="margin:0;font-size:clamp(22px,5vmin,56px)">' + esc(title) + '</h1>' + qrSvg(url, 8) + '<div style="font-size:clamp(13px,2.4vmin,24px);word-break:break-all">' + esc(url) + '</div><button class="g">Close (Esc)</button>';
    var x = function () { d.remove(); document.removeEventListener('keydown', k); }, k = function (e) { if (e.key === 'Escape') x(); };
    d.querySelector('button').onclick = x; document.addEventListener('keydown', k); document.body.appendChild(d);
  }

  /* ---------- CSV ---------- */
  function csv(rows, name) {
    var cell = function (v) { v = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    var txt = '\ufeff' + rows.map(function (r) { return r.map(cell).join(','); }).join('\r\n');
    var a = document.createElement('a'); a.download = name + '.csv'; a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); document.body.appendChild(a); a.click(); a.remove();
  }
  function exportBoard() {
    var d = st.d, pm = {}; d.players.forEach(function (p) { pm[p.pid] = p; });
    var rows = [['Rank', 'Participant ID', 'Full name', 'ByBet username', 'Contact', 'Total points', 'Score adjustments', 'Correct answers', 'Cumulative time (s)', 'Rounds played', 'Status']];
    d.board.forEach(function (r) { var p = pm[r.pid] || {}; rows.push([r.rank, r.pid, r.fullname, r.username, p.contact || '', r.points, r.adjust || 0, r.correct, secs(r.timeMs), r.rounds, d.t.status === 'finalized' ? 'FINAL' : 'LIVE']); });
    csv(rows, (d.t.code + (d.t.status === 'finalized' ? '_FINAL_RESULTS' : '_LEADERBOARD')));
  }
  function exportPlayers() {
    var rows = [['Participant ID', 'Full name', 'ByBet username', 'Contact', 'Registered', 'Qualified', 'Status', 'Disqualified reason', 'Registered by', 'Qualified by']];
    st.d.players.forEach(function (p) { rows.push([p.pid, p.fullname, p.username, p.contact, fmtT(p.registeredAt), p.qualified ? 'YES' : 'NO', p.status === 'dq' ? 'DISQUALIFIED' : 'ACTIVE', p.dqReason, p.registeredBy, p.qualifiedBy]); });
    csv(rows, st.d.t.code + '_PARTICIPANTS');
  }

  /* ---------- entry ---------- */
  function enter() {
    css(); host = $('v-quiz');
    if (!host.dataset.init) { host.dataset.init = '1'; host.addEventListener('click', onClick); host.addEventListener('input', onInput); host.addEventListener('change', onInput); }
    if (st.code) { loadTour(); } else { loadList(); }
    clearInterval(st.poll); st.poll = setInterval(tick, 3000);
  }
  function leave() { clearInterval(st.poll); st.poll = 0; }
  function tick() { if (!st.code || st.busy || document.hidden || !$('v-quiz') || $('v-quiz').hidden) return; if (document.querySelector('.qa-mo')) return; if (st.tab === 'rounds' || st.tab === 'board' || st.tab === 'over') refreshLive(); }

  function loadList() {
    host.innerHTML = '<div id="qa-note" class="bn" hidden></div><div class="m">Loading tournaments…</div>';
    call('t_list').then(function (r) { if (!r.ok) { host.innerHTML = '<div id="qa-note" class="bn er">' + esc(r.error) + '</div>'; return; } st.list = r.tournaments; st.code = ''; drawList(); });
  }
  function drawList(showForm) {
    var h = '<div id="qa-note" class="bn" hidden></div><div class="hd"><div><h2>Quiz Tournaments</h2><div class="m">Players finish Station 1 (staff mark them DONE and stamp the passport), scan the QR on the TV, type their name and compete in rounds of 3 or more players.</div></div><button class="gr" data-a="new">+ New tournament</button></div>';
    h += '<div class="card" id="qa-nf" ' + (showForm ? '' : 'hidden') + '>' + tourForm(null) + '</div>';
    h += '<div class="card">' + (st.list.length ? st.list.map(function (t) {
      return '<div class="it"><div><b>' + esc(t.name) + '</b>' + (t.status === 'finalized' ? '<span class="qa-b qa-fin">Finalized</span>' : '<span class="qa-b qa-open">Open</span>') + '<div class="m">' + esc(t.location) + ' · code <b>' + esc(t.code) + '</b></div><div class="m">' + t.registered + ' registered · ' + t.qualifiedCount + ' qualified · ' + t.rounds + ' rounds</div></div><div class="bt"><button data-a="open" data-c="' + esc(t.code) + '">Open</button></div></div>';
    }).join('') : '<div class="m">No tournament yet. Click “+ New tournament”.</div>') + '</div>';
    host.innerHTML = h;
    if (!window.QUIZ_API) banner('Set the Quiz Apps Script link in bybet/quiz-config.js first (see docs/QUIZ-TOURNAMENT.md).');
  }
  function numIn(id, label, v, min, max) { return '<div><label>' + label + '</label><input id="' + id + '" type="number" min="' + min + '" max="' + max + '" value="' + v + '"></div>'; }
  function selIn(id, label, v, opts) { return '<div><label>' + label + '</label><select id="' + id + '">' + opts.map(function (o) { return '<option' + (o === v ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select></div>'; }
  function chk(id, label, on) { return '<label class="qa-chk"><input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + '>' + label + '</label>'; }
  function tourForm(t) {
    var c = t ? st.d.cfg : { title: 'Quiz Tournament', qualGame: 'Station 1', showUsername: true, maskNames: false, tabDq: true, maxRoundsPerPlayer: 1, d: { questions: 10, timeSec: 20, gapSec: 5, prepSec: 5, basePoints: 100, speedBonus: true, speedBonusMax: 50, difficulty: 'mixed', shuffleQuestions: true, shuffleOptions: true, perPlayerOrder: true, minPlayers: 3, maxPlayers: 50 } };
    var x = t || { name: '', location: '', startAt: '', endAt: '' }, d = c.d;
    return '<h3>' + (t ? 'Tournament settings' : 'New tournament') + '</h3><div class="qa-g">' +
      '<div><label>Event name</label><input id="tf-name" value="' + esc(x.name) + '"></div><div><label>Event location</label><input id="tf-loc" value="' + esc(x.location) + '"></div>' +
      '<div><label>Tournament title (shown on screens)</label><input id="tf-title" value="' + esc(c.title) + '"></div>' +
      '<div><label>Schedule start (display only)</label><input id="tf-st" type="datetime-local" value="' + esc(x.startAt) + '"></div><div><label>Schedule end (display only)</label><input id="tf-en" type="datetime-local" value="' + esc(x.endAt) + '"></div>' +
      (t ? '' : '<div><label>Event code (auto if empty)</label><input id="tf-code" placeholder="e.g. BYBET-DEC"></div><div><label>Station PIN (6+ characters)</label><input id="tf-pin" type="text" autocomplete="off"></div>') +
      '<div class="w2"><label>Station 1 game (shown to staff)</label><input id="tf-game" value="' + esc(c.qualGame) + '" placeholder="e.g. Spin the Wheel or Physical Game Tracker"></div>' +
      '<div class="w2"><label>Station 1 event name(s) in your Spin the Wheel / Game Tracker sheet</label><input id="tf-s1" value="' + esc(c.s1Keys || '') + '" placeholder="e.g. brgy-73-caloocan-city-street-party (comma for more; empty = any event)"><button type="button" class="bb g" data-a="s1find" style="margin-top:6px">Find event names in the sheet</button><div id="tf-s1l" style="margin-top:6px"></div></div>' +
      numIn('tf-mr', 'Max rounds per player', c.maxRoundsPerPlayer, 1, 20) + '<div>' + chk('tf-su', 'Show ByBet username on the leaderboard', c.showUsername) + chk('tf-mn', 'Shorten names (Juan D.) on the leaderboard', c.maskNames) + chk('tf-td', 'Disqualify players who leave the quiz page (switch tab or app)', c.tabDq !== false) + '</div></div>' +
      '<h3 style="margin-top:16px">Default settings for new rounds</h3>' + roundFields('tf', d) +
      '<div style="margin-top:14px"><button class="gr" data-a="' + (t ? 'tsave' : 'tcreate') + '">' + (t ? 'Save settings' : 'Create tournament') + '</button> <button class="g" data-a="' + (t ? 'tcancel' : 'ncancel') + '">Cancel</button></div>';
  }
  function roundFields(p, d) {
    return '<div class="qa-g">' + numIn(p + '-q', 'Questions per round', d.questions, 1, 30) + numIn(p + '-t', 'Seconds per question', d.timeSec, 5, 120) + numIn(p + '-gap', 'Seconds between questions', d.gapSec, 3, 20) + numIn(p + '-prep', 'Get-ready countdown (s)', d.prepSec, 3, 30) +
      numIn(p + '-bp', 'Points per correct answer', d.basePoints, 1, 1000) + numIn(p + '-bm', 'Max speed bonus', d.speedBonusMax, 0, 1000) + selIn(p + '-df', 'Difficulty', d.difficulty, ['mixed', 'easy', 'medium', 'hard']) +
      numIn(p + '-min', 'Minimum players (never below 3)', d.minPlayers, 3, 200) + numIn(p + '-max', 'Maximum players', d.maxPlayers, 3, 200) +
      '<div>' + chk(p + '-sb', 'Speed bonus', d.speedBonus) + chk(p + '-sq', 'Randomize which questions are picked', d.shuffleQuestions) + chk(p + '-pp', 'Different question ORDER for every player (anti-copy)', d.perPlayerOrder !== false) + chk(p + '-so', 'Randomize answer options', d.shuffleOptions) + '</div></div>';
  }
  function readRound(p) {
    var n = function (i) { return Number($(p + '-' + i).value); }, c = function (i) { return $(p + '-' + i).checked; };
    return { questions: n('q'), timeSec: n('t'), gapSec: n('gap'), prepSec: n('prep'), basePoints: n('bp'), speedBonusMax: n('bm'), difficulty: $(p + '-df').value, minPlayers: n('min'), maxPlayers: n('max'), speedBonus: c('sb'), shuffleQuestions: c('sq'), shuffleOptions: c('so'), perPlayerOrder: c('pp') };
  }
  function readTour() {
    return { name: $('tf-name').value.trim(), location: $('tf-loc').value.trim(), startAt: $('tf-st').value, endAt: $('tf-en').value,
      cfg: { title: $('tf-title').value.trim(), qualGame: $('tf-game').value.trim(), s1Keys: $('tf-s1').value.trim(), showUsername: $('tf-su').checked, maskNames: $('tf-mn').checked, tabDq: $('tf-td').checked, maxRoundsPerPlayer: Number($('tf-mr').value), d: readRound('tf') } };
  }

  /* ---------- tournament detail ---------- */
  function loadTour(keepTab) {
    st.busy = true;
    return call('t_get', { e: st.code }).then(function (r) {
      st.busy = false;
      if (!r.ok) { banner(r.error); if (r.code === 'NOT_FOUND') { st.code = ''; loadList(); } return; }
      st.d = r; drawTour();
    });
  }
  function refreshLive() {
    if (document.querySelector('.qa-mo') || (st.tab === 'rounds' && st.showRF) || st.editQ) return;
    call('monitor', { e: st.code }).then(function (r) {
      if (!r.ok || !st.code || document.querySelector('.qa-mo')) return;
      var old = st.d; st.d.rounds = r.rounds; st.d.board = r.board; st.d.counts = r.counts; st.d.t = r.t; st.d.now = r.now;
      if (old && old.players) { var rk = {}; r.board.forEach(function (x) { rk[x.pid] = x; }); old.players.forEach(function (p) { var s = rk[p.pid]; p.rank = s ? s.rank : null; p.points = s ? s.points : 0; p.correct = s ? s.correct : 0; p.adjust = s ? s.adjust : 0; }); }
      if (st.tab === 'rounds') { var el = $('qa-rounds'); if (el) el.innerHTML = roundsHtml(); }
      if (st.tab === 'board') { var b = $('qa-board'); if (b) b.innerHTML = boardHtml(); }
      if (st.tab === 'over') { var k = $('qa-kpi'); if (k) k.innerHTML = kpiHtml(); }
    });
  }
  function kpiHtml() { var c = st.d.counts, run = st.d.rounds.filter(function (r) { return r.status === 'running'; }).length; return '<div><b>' + c.registered + '</b><span>registered</span></div><div><b>' + c.qualified + '</b><span>qualified</span></div><div><b>' + (c.registered - c.qualified) + '</b><span>not qualified yet</span></div><div><b>' + st.d.rounds.length + '</b><span>rounds</span></div><div><b>' + run + '</b><span>running now</span></div><div><b>' + c.ranked + '</b><span>ranked</span></div>'; }
  function drawTour() {
    var d = st.d, fin = d.t.status === 'finalized';
    var tabs = [['over', 'Overview'], ['people', 'Participants'], ['qs', 'Questions'], ['rounds', 'Rounds'], ['board', 'Leaderboard'], ['audit', 'Audit log']];
    host.innerHTML = '<div id="qa-note" class="bn" hidden></div><div class="qa-bar"><button class="g" data-a="back">← All tournaments</button><b style="font-size:18px">' + esc(d.t.name) + '</b>' + (fin ? '<span class="qa-b qa-fin">Finalized · locked</span>' : '<span class="qa-b qa-open">Open</span>') + '<span class="sp"></span><button class="g" data-a="reload">↻ Refresh</button></div>' +
      '<div class="qa-tabs">' + tabs.map(function (t) { return '<button data-a="tab" data-t="' + t[0] + '" class="' + (st.tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div><div id="qa-body"></div>';
    drawTab();
  }
  function drawTab() {
    var b = $('qa-body'), d = st.d, h = '';
    if (st.tab === 'over') h = overHtml();
    else if (st.tab === 'people') h = peopleHtml();
    else if (st.tab === 'qs') h = qsHtml();
    else if (st.tab === 'rounds') h = '<div id="qa-rounds">' + roundsHtml() + '</div>';
    else if (st.tab === 'board') h = '<div id="qa-board">' + boardHtml() + '</div>';
    else if (st.tab === 'audit') { h = '<div class="card"><div class="m">Loading…</div></div>'; call('audit', { e: st.code, limit: 300 }).then(function (r) { if (st.tab !== 'audit') return; st.audit = r.rows || []; $('qa-body').innerHTML = auditHtml(); }); }
    b.innerHTML = h;
  }

  function linkRow(label, url, extra) { return '<div class="qa-lk"><b style="min-width:150px">' + label + '</b><span class="u">' + esc(url) + '</span><button data-copy="' + esc(url) + '">Copy link</button><a class="bb g" href="' + esc(url) + '" target="_blank" rel="noopener">Open</a>' + (extra || '') + '</div>'; }
  function overHtml() {
    var d = st.d, c = d.t.code, fin = d.t.status === 'finalized', pu = urlPlayer(c), h = '';
    h += '<div class="qa-k" id="qa-kpi">' + kpiHtml() + '</div>';
    h += '<div class="card"><h3>Player QR code</h3><div class="qa-qr"><div>' + qrSvg(pu, 5) + '</div><div style="flex:1;min-width:220px"><div class="m">Show this QR on the TV (the TV / LED screen link does it for you). Players scan it and type their name or ByBet username. The server lets them in only if Station 1 marked them DONE; otherwise it sends them back to Station 1.</div><div style="margin:10px 0" class="bt"><button data-a="qrpng">Download QR (PNG)</button><button class="g" data-a="qrfull">Show full screen</button><button class="g" data-copy="' + esc(pu) + '">Copy link</button></div><div class="lk">' + esc(pu) + '</div></div></div></div>';
    h += '<div class="card"><h3>Links</h3>' + linkRow('TV / LED screen (QR + live quiz)', urlHost(c), '<a class="bb g" href="' + esc(urlHost(c)) + '&kiosk=1" target="_blank" rel="noopener">Kiosk</a>') + linkRow('Leaderboard only (LED wall)', urlBoard(c), '<a class="bb g" href="' + esc(urlBoard(c)) + '&kiosk=1" target="_blank" rel="noopener">Kiosk</a>') + linkRow('Station 2 staff: START the quiz (PIN)', urlStart(c)) + linkRow('Station 1 manual override (PIN)', urlStation(c)) + linkRow('Player page', pu) + '<div class="m" style="margin-top:8px">Station staff sign in with the event code and the Station PIN. They cannot open this admin page.</div></div>';
    h += '<div class="card"><h3>Tournament</h3><div class="m">' + esc(d.t.location) + ' · event code <b>' + esc(c) + '</b>' + (d.t.startAt ? ' · ' + esc(d.t.startAt.replace('T', ' ')) + ' → ' + esc((d.t.endAt || '').replace('T', ' ')) : '') + '</div><div class="bt" style="margin-top:10px"><button class="g" data-a="edit" ' + (fin ? 'disabled' : '') + '>Edit settings</button><button class="g" data-a="pin" ' + (fin ? 'disabled' : '') + '>Reset Station PIN</button><button class="g" data-a="expb">Export results (CSV)</button><button class="g" data-a="expp">Export participants (CSV)</button></div><div id="qa-ef" hidden style="margin-top:14px"></div></div>';
    h += '<div class="card"><h3>' + (fin ? 'Final results' : 'Finalize tournament') + '</h3>' + (fin
      ? '<div class="m">Finalized ' + fmtT(d.t.finalizedAt) + '. Results are locked. Open the public leaderboard to show the Champion, 2nd and 3rd place.</div><div class="bt" style="margin-top:10px"><a class="bb gr" style="background:var(--ok)" target="_blank" rel="noopener" href="' + esc(urlBoard(c)) + '">Show final results screen</a><button class="g dg" data-a="reopen">Reopen (needs a reason)</button></div>'
      : '<div class="m">Stops new registrations and joins, closes running and waiting rounds, applies the tie-break rules and locks the final ranking.</div><div style="margin-top:10px"><button class="dg" data-a="finalize">Finalize tournament…</button></div>') + '</div>';
    return h;
  }

  function peopleHtml() {
    var d = st.d, fin = d.t.status === 'finalized', q = st.pq.toLowerCase();
    var L = d.players.filter(function (p) {
      if (st.pf === 'qual' && !(p.qualified && p.status === 'active')) return false; if (st.pf === 'unq' && (p.qualified || p.status === 'dq')) return false; if (st.pf === 'dq' && p.status !== 'dq') return false;
      return !q || (p.fullname + ' ' + p.username + ' ' + p.pid + ' ' + p.contact).toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) { return b.registeredAt - a.registeredAt; });
    var f = function (k, t) { return '<button data-a="pf" data-f="' + k + '" class="' + (st.pf === k ? '' : 'g') + '">' + t + '</button>'; };
    var h = '<div class="card"><div class="qa-bar">' + f('all', 'All (' + d.players.length + ')') + f('qual', 'Qualified') + f('unq', 'Not qualified') + f('dq', 'Disqualified') + '<input id="qa-pq" type="search" placeholder="🔍 Search…" value="' + esc(st.pq) + '" style="max-width:260px"></div><div class="sc"><table class="qa-t"><tr><th>Rank</th><th>Name</th><th>Username</th><th>ID</th><th>Contact</th><th>Status</th><th>Rounds</th><th>Points</th><th></th></tr>' +
      (L.map(function (p) {
        var s = p.status === 'dq' ? '<span class="qa-b qa-dq" title="' + esc(p.dqReason) + '">Disqualified</span>' : p.qualified ? '<span class="qa-b qa-open">Qualified</span>' : '<span class="qa-b qa-run">Not qualified</span>';
        return '<tr><td>' + (p.rank || '–') + '</td><td>' + esc(p.fullname) + '</td><td>@' + esc(p.username) + '</td><td>' + esc(p.pid) + '</td><td>' + esc(p.contact) + '</td><td>' + s + '</td><td>' + p.roundsJoined + '</td><td><b>' + p.points + '</b>' + (p.adjust ? ' <span class="m">(' + (p.adjust > 0 ? '+' : '') + p.adjust + ' adj)</span>' : '') + '</td><td>' +
          '<button class="g" data-a="pdet" data-p="' + esc(p.pid) + '">Scores</button>' + (fin ? '' :
            (p.status === 'dq' ? '<button class="g" data-a="reinst" data-p="' + esc(p.pid) + '">Reinstate</button>' : '<button class="g" data-a="pq" data-p="' + esc(p.pid) + '">' + (p.qualified ? 'Unqualify' : 'Qualify') + '</button><button class="g" data-a="padj" data-p="' + esc(p.pid) + '">Adjust score</button><button class="g" data-a="pdq" data-p="' + esc(p.pid) + '">Disqualify</button>')) + '</td></tr>';
      }).join('') || '<tr><td colspan="9" class="m">No participants match.</td></tr>') + '</table></div></div>';
    return h;
  }

  function qsHtml() {
    var d = st.d, fin = d.t.status === 'finalized', L = d.questions.filter(function (q) { return st.qf === 'all' || q.difficulty === st.qf; });
    var f = function (k, t) { return '<button data-a="qf" data-f="' + k + '" class="' + (st.qf === k ? '' : 'g') + '">' + t + '</button>'; };
    var h = '<div class="qa-bar">' + f('all', 'All (' + d.questions.length + ')') + f('easy', 'Easy') + f('medium', 'Medium') + f('hard', 'Hard') + '<span class="sp"></span>' + (fin ? '' : '<button class="gr" data-a="qnew">+ Add question</button><button class="g" data-a="qimp">Import</button><button class="g" data-a="qsamp">Add sample questions</button>') + '</div>';
    h += '<div class="card" id="qa-qf" hidden></div><div class="card">' + (L.map(function (q) {
      return '<div class="qa-q"><div><b>' + esc(q.text) + '</b><span class="qa-b ' + (q.difficulty === 'easy' ? 'qa-open' : q.difficulty === 'hard' ? 'qa-dq' : 'qa-run') + '">' + q.difficulty + '</span>' + (q.active ? '' : '<span class="qa-b qa-end">Off</span>') + '</div><div class="o">' +
        q.options.map(function (o, i) { return (i === q.correct ? '<b>✔ ' : '') + 'ABCD'[i] + '. ' + esc(o) + (i === q.correct ? '</b>' : '') + (i < q.options.length - 1 ? ' &nbsp; ' : ''); }).join('') + '</div>' + (fin ? '' : '<div style="margin-top:6px"><button class="g" data-a="qedit" data-q="' + esc(q.qid) + '">Edit</button> <button class="g" data-a="qdel" data-q="' + esc(q.qid) + '">Delete</button></div>') + '</div>';
    }).join('') || '<div class="m">No questions yet. Add some, import a list, or add the sample questions to test.</div>') + '</div>';
    return h;
  }
  function qForm(q) {
    q = q || { text: '', options: ['', '', '', ''], correct: 0, difficulty: 'medium', active: true };
    var h = '<h3>' + (q.qid ? 'Edit question' : 'New question') + '</h3><label>Question</label><input id="qq-t" value="' + esc(q.text) + '" maxlength="300">';
    for (var i = 0; i < 4; i++) h += '<div style="display:flex;gap:8px;align-items:center;margin-top:6px"><input type="radio" name="qq-c" value="' + i + '" ' + (q.correct === i ? 'checked' : '') + ' style="width:auto" title="Correct answer"><input id="qq-o' + i + '" placeholder="Option ' + 'ABCD'[i] + (i > 1 ? ' (optional)' : '') + '" value="' + esc(q.options[i] || '') + '" maxlength="100"></div>';
    h += '<div class="m" style="margin-top:4px">Select the circle next to the correct answer.</div><div class="qa-g">' + selIn('qq-d', 'Difficulty', q.difficulty, ['easy', 'medium', 'hard']) + '<div>' + chk('qq-a', 'Active (can be drawn for rounds)', q.active) + '</div></div>' +
      '<div style="margin-top:10px"><button class="gr" data-a="qsave" data-q="' + esc(q.qid || '') + '">Save question</button> <button class="g" data-a="qcancel">Cancel</button></div>';
    return h;
  }
  var SAMPLES = [
    ['What is the capital of the Philippines?', ['Manila', 'Cebu City', 'Davao City', 'Quezon City'], 0, 'easy'], ['Which planet is the largest in our solar system?', ['Mars', 'Jupiter', 'Saturn', 'Earth'], 1, 'easy'],
    ['How many days are in a leap year?', ['365', '366', '364', '367'], 1, 'easy'], ['What is the chemical symbol for gold?', ['Ag', 'Gd', 'Au', 'Go'], 2, 'medium'],
    ['Who painted the Mona Lisa?', ['Michelangelo', 'Leonardo da Vinci', 'Raphael', 'Van Gogh'], 1, 'easy'], ['Which is the largest ocean?', ['Atlantic', 'Indian', 'Arctic', 'Pacific'], 3, 'easy'],
    ['What is the square root of 144?', ['10', '11', '12', '14'], 2, 'medium'], ['What is the tallest mountain in the Philippines?', ['Mount Pulag', 'Mount Apo', 'Mount Mayon', 'Mount Kanlaon'], 1, 'hard'],
    ['What is the currency of Japan?', ['Won', 'Yuan', 'Yen', 'Baht'], 2, 'easy'], ['How many players of one team are on the court in basketball?', ['4', '5', '6', '7'], 1, 'easy'],
    ['Which animal is the fastest on land?', ['Lion', 'Horse', 'Cheetah', 'Greyhound'], 2, 'medium'], ['Who wrote the novel Noli Me Tangere?', ['Andres Bonifacio', 'Emilio Aguinaldo', 'Jose Rizal', 'Apolinario Mabini'], 2, 'medium']
  ];

  function roundsHtml() {
    var d = st.d, fin = d.t.status === 'finalized', now = d.now + 0;
    var lab = { open: ['Waiting lobby', 'qa-open'], running: ['Running', 'qa-run'], ended: ['Ended', 'qa-end'] };
    var h = '<div class="qa-bar"><b style="font-size:18px">Rounds</b><span class="sp"></span>' + (fin ? '' : '<button class="gr" data-a="rnew">+ New round</button>') + '</div><div class="card" id="qa-rf" ' + (st.showRF ? '' : 'hidden') + '>' + (st.showRF ? rForm(st.editR) : '') + '</div>';
    if (!d.rounds.length) return h + '<div class="card m">No rounds yet. Create a round, then let players scan the QR code and join it.</div>';
    h += d.rounds.slice().reverse().map(function (r) {
      var l = lab[r.status] || lab.ended, need = Math.max(3, r.cfg.minPlayers), valid = r.players.filter(function (p) { return p.qualified && !p.dq; }).length, c = r.cfg;
      var h2 = '<div class="qa-rc"><h4>' + esc(r.name) + '<span class="qa-b ' + l[1] + '">' + l[0] + '</span></h4><div class="m">' + r.n + ' questions · ' + c.timeSec + 's each · ' + c.basePoints + ' pts' + (c.speedBonus ? ' + up to ' + c.speedBonusMax + ' speed bonus' : '') + ' · ' + c.difficulty + (c.perPlayerOrder !== false ? ' · own question order per player' : '') + (c.shuffleOptions ? ' · shuffled options' : '') + '</div>';
      h2 += '<div style="margin-top:6px"><b>' + r.joined + '</b> player' + (r.joined === 1 ? '' : 's') + ' joined' + (r.status === 'open' ? (valid < need ? ' — <span style="color:var(--er)">needs ' + (need - valid) + ' more to start (minimum ' + need + ')</span>' : ' — <span style="color:var(--ok)">ready to start</span>') : '') + '</div>';
      if (r.players.length) h2 += '<div class="stk">' + r.players.map(function (p) { return '<span' + (p.dq ? ' class="low"' : '') + '>' + esc(p.name) + (r.status !== 'open' ? ' · ' + p.points : '') + '</span>'; }).join('') + '</div>';
      if (r.status === 'running') {
        var live = r.goAt > now ? 'Starting in ' + Math.ceil((r.goAt - now) / 1000) + 's' : (r.qi >= 0 ? 'Question ' + (r.qi + 1) + ' of ' + r.n + (r.inQuestion ? ' · ' + r.answered + '/' + r.joined + ' answered' : ' · showing results') : 'Finishing…');
        h2 += '<div class="qa-live"><div class="big">' + esc(live) + '</div><div class="m">Ends automatically at ' + fmtT(r.endAt) + '</div></div>';
      }
      if (r.status === 'ended') h2 += '<div class="m" style="margin-top:6px">Ended ' + fmtT(r.endedAt) + (r.endedBy && r.endedBy !== 'auto' ? ' · closed early by ' + esc(r.endedBy) : '') + '</div>';
      if (!fin) {
        h2 += '<div class="bt" style="margin-top:10px">';
        if (r.status === 'open') h2 += '<button class="gr" data-a="rstart" data-r="' + esc(r.rid) + '" ' + (valid < need ? 'disabled title="Needs at least ' + need + ' qualified players"' : '') + '>▶ Start round</button><button class="g" data-a="redit" data-r="' + esc(r.rid) + '">Edit</button><button class="g" data-a="rcancel" data-r="' + esc(r.rid) + '">Remove</button>';
        if (r.status === 'running') h2 += '<button class="dg" data-a="rend" data-r="' + esc(r.rid) + '">■ End round now</button>';
        h2 += '</div>';
      }
      return h2 + '</div>';
    }).join('');
    return h;
  }
  function rForm(r) {
    var d = r ? r.cfg : st.d.cfg.d;
    return '<h3>' + (r ? 'Edit round' : 'New round') + '</h3><div class="qa-g"><div class="w2"><label>Round name</label><input id="rf-name" value="' + esc(r ? r.name : 'Round ' + (st.d.rounds.length + 1)) + '"></div></div>' + roundFields('rf', d) +
      '<div style="margin-top:12px"><button class="gr" data-a="rsave" data-r="' + esc(r ? r.rid : '') + '">' + (r ? 'Save round' : 'Create round') + '</button> <button class="g" data-a="rcancelf">Cancel</button></div>';
  }

  function boardHtml() {
    var d = st.d, fin = d.t.status === 'finalized';
    var h = '<div class="qa-bar"><b style="font-size:18px">' + (fin ? 'Final ranking' : 'Live ranking') + '</b><span class="sp"></span><a class="bb g" href="' + esc(urlBoard(d.t.code)) + '" target="_blank" rel="noopener">Open public screen</a><button class="g" data-a="expb">Export CSV</button></div>';
    h += '<div class="m" style="margin-bottom:8px">Ranking order: 1) total points 2) correct answers 3) fastest cumulative time 4) earliest completion 5) Participant ID. No two players ever share a rank.</div><div class="card sc"><table class="qa-t"><tr><th>Rank</th><th>Name</th><th>Username</th><th>Points</th><th>Correct</th><th>Time (s)</th><th>Rounds</th></tr>' +
      (d.board.map(function (r) { return '<tr class="' + (r.rank <= 3 ? 'qa-r' + r.rank : '') + '"><td><b>' + r.rank + '</b></td><td>' + esc(r.fullname) + '</td><td>@' + esc(r.username) + '</td><td><b>' + r.points + '</b>' + (r.adjust ? ' <span class="m">(' + (r.adjust > 0 ? '+' : '') + r.adjust + ' adj)</span>' : '') + '</td><td>' + r.correct + '</td><td>' + secs(r.timeMs) + '</td><td>' + r.rounds + '</td></tr>'; }).join('') || '<tr><td colspan="7" class="m">Nobody is ranked yet. Rankings start when a round runs.</td></tr>') + '</table></div>';
    return h;
  }
  function auditHtml() {
    return '<div class="card sc"><table class="qa-t"><tr><th>Time (PH)</th><th>By</th><th>Action</th><th>Target</th><th>Details</th></tr>' + (st.audit.map(function (a) { return '<tr><td>' + esc(String(a.at).replace('T', ' ')) + '</td><td>' + esc(a.actor) + '</td><td>' + esc(a.action) + '</td><td>' + esc(a.target) + '</td><td style="white-space:normal;max-width:380px">' + esc(a.detail) + '</td></tr>'; }).join('') || '<tr><td colspan="5" class="m">Nothing logged yet.</td></tr>') + '</table></div>';
  }

  /* ---------- events ---------- */
  function onInput(e) { if (e.target.id === 'qa-pq') { st.pq = e.target.value; var c = e.target.selectionStart; $('qa-body').innerHTML = peopleHtml(); var n = $('qa-pq'); n.focus(); try { n.setSelectionRange(c, c); } catch (x) {} } }
  function act(p) { st.busy = true; return p.then(function (r) { st.busy = false; return r; }); }
  function done(r, msg, reload) { if (!r.ok) { banner(r.error); return false; } if (reload !== false) loadTour().then(function () { banner(msg, 1); }); else banner(msg, 1); return true; }
  function onClick(e) {
    var cp = e.target.closest('[data-copy]'); if (cp) { copy(cp.dataset.copy, cp); return; }
    var b = e.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a, d = st.d;
    var P = function (id) { return d.players.filter(function (p) { return p.pid === id; })[0]; };
    if (a === 'new') { $('qa-nf').hidden = false; $('qa-nf').innerHTML = tourForm(null); $('qa-nf').scrollIntoView({ behavior: 'smooth' }); }
    else if (a === 'ncancel') { $('qa-nf').hidden = true; }
    else if (a === 'tcreate') { var t = readTour(); t.pin = $('tf-pin').value; t.code = $('tf-code').value; call('t_create', t).then(function (r) { if (!r.ok) return banner(r.error); st.code = r.code; st.tab = 'over'; loadTour().then(function () { banner('✔ Tournament created. Event code: ' + r.code + '. Remember the Station PIN you set.', 1); }); }); }
    else if (a === 'open') { st.code = b.dataset.c; st.tab = 'over'; loadTour(); }
    else if (a === 'back') { st.code = ''; st.d = null; loadList(); }
    else if (a === 'reload') loadTour();
    else if (a === 'tab') { st.tab = b.dataset.t; st.editQ = null; st.showRF = false; drawTour(); }
    else if (a === 's1find') { var box = $('tf-s1l'); box.textContent = 'Reading the sheet…'; call('s1_events', { e: (st.d && st.d.t && st.d.t.code) || '' }).then(function (r) { if (!r.ok) { box.textContent = r.error; return; } box.innerHTML = r.events.length ? r.events.map(function (x) { return '<button type="button" class="bb g" data-a="s1pick" data-k="' + esc(x.key) + '" style="margin:2px 4px 2px 0">' + esc(x.key) + ' (' + x.count + ')</button>'; }).join('') : 'No event names found.'; }); }
    else if (a === 's1pick') { var inp = $('tf-s1'), k2 = b.dataset.k, cur = inp.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean); if (cur.indexOf(k2) < 0) cur.push(k2); inp.value = cur.join(', '); }
    else if (a === 'qrpng') qrPng(urlPlayer(d.t.code), d.t.code + '_QUIZ_QR');
    else if (a === 'qrfull') fullQr(urlPlayer(d.t.code), 'Scan to join the Quiz Tournament');
    else if (a === 'edit') { var f = $('qa-ef'); f.hidden = false; f.innerHTML = tourForm(d.t); }
    else if (a === 'tcancel') $('qa-ef').hidden = true;
    else if (a === 'tsave') { call('t_update', Object.assign({ e: d.t.code }, readTour())).then(function (r) { done(r, '✔ Settings saved.'); }); }
    else if (a === 'pin') ask({ title: 'Reset Station PIN', body: '<div class="m">Staff at Station 1 need the new PIN to sign in again.</div>', fields: [{ id: 'pin', label: 'New Station PIN (6+ characters)' }], ok: 'Reset PIN' }).then(function (v) { if (v) call('t_setpin', { e: d.t.code, pin: v.pin }).then(function (r) { done(r, '✔ Station PIN changed.', false); }); });
    else if (a === 'expb') exportBoard(); else if (a === 'expp') exportPlayers();
    else if (a === 'finalize') ask({ title: 'Finalize the tournament?', body: '<div class="m">This will:<br>• stop new registrations and joins<br>• close running and waiting rounds<br>• calculate the final ranking with the tie-break rules<br>• lock the results.</div>', ok: 'Finalize and lock', danger: true, typed: 'FINALIZE' }).then(function (v) { if (v) call('finalize', { e: d.t.code, confirm: true }).then(function (r) { done(r, '✔ Tournament finalized. ' + (r.ranked || 0) + ' participants ranked.'); }); });
    else if (a === 'reopen') ask({ title: 'Reopen a finalized tournament?', body: '<div class="m">Only do this to fix a mistake. The final snapshot is replaced when you finalize again.</div>', reason: true, ok: 'Reopen', danger: true }).then(function (v) { if (v) call('reopen', { e: d.t.code, reason: v.reason }).then(function (r) { done(r, '✔ Tournament reopened.'); }); });
    else if (a === 'pf') { st.pf = b.dataset.f; $('qa-body').innerHTML = peopleHtml(); }
    else if (a === 'pq') { var p = P(b.dataset.p), on = !p.qualified; ask({ title: (on ? 'Qualify ' : 'Remove qualification of ') + p.fullname + '?', body: '<div class="m">Normally Station 1 staff do this. An admin override is recorded in the audit log.</div>', reason: true, ok: on ? 'Qualify' : 'Unqualify', danger: !on }).then(function (v) { if (v) call('p_qualify', { e: d.t.code, pid: p.pid, qualified: on, reason: v.reason }).then(function (r) { done(r, '✔ Updated.'); }); }); }
    else if (a === 'pdq') { var q = P(b.dataset.p); ask({ title: 'Disqualify ' + q.fullname + '?', body: '<div class="m">They are removed from the ranking and cannot answer. You can reinstate them later.</div>', reason: true, ok: 'Disqualify', danger: true }).then(function (v) { if (v) call('p_dq', { e: d.t.code, pid: q.pid, reason: v.reason }).then(function (r) { done(r, '✔ Participant disqualified.'); }); }); }
    else if (a === 'reinst') { var r0 = P(b.dataset.p); ask({ title: 'Reinstate ' + r0.fullname + '?', reason: true, ok: 'Reinstate' }).then(function (v) { if (v) call('p_reinstate', { e: d.t.code, pid: r0.pid, reason: v.reason }).then(function (r) { done(r, '✔ Participant reinstated.'); }); }); }
    else if (a === 'padj') { var s = P(b.dataset.p); ask({ title: 'Correct the score of ' + s.fullname, body: '<div class="m">Current total: <b>' + s.points + '</b>. Enter the change to ADD (use a minus sign to subtract).</div>', fields: [{ id: 'delta', label: 'Score change (e.g. 50 or -30)', type: 'number' }], reason: true, ok: 'Apply correction' }).then(function (v) { if (v) call('p_adjust', { e: d.t.code, pid: s.pid, delta: Number(v.delta), reason: v.reason }).then(function (r) { done(r, '✔ Score corrected.'); }); }); }
    else if (a === 'pdet') call('p_detail', { e: d.t.code, pid: b.dataset.p }).then(function (r) {
      if (!r.ok) return banner(r.error);
      var h = r.rounds.map(function (x) { return '<b>' + esc(x.name) + '</b><div class="sc"><table class="qa-t"><tr><th>#</th><th>Question</th><th>Result</th><th>Points</th><th>Time (s)</th></tr>' + x.answers.map(function (a2) { return '<tr><td>' + a2.qi + '</td><td style="white-space:normal">' + esc(a2.text) + '</td><td>' + a2.status + '</td><td>' + a2.points + '</td><td>' + (a2.speedMs == null ? '–' : secs(a2.speedMs)) + '</td></tr>'; }).join('') + '</table></div>'; }).join('') || '<div class="m">This participant has not played a round yet.</div>';
      if (r.adjustments.length) h += '<div style="margin-top:10px"><b>Score corrections</b>' + r.adjustments.map(function (a3) { return '<div class="m">' + (a3.delta > 0 ? '+' : '') + a3.delta + ' · ' + esc(a3.reason) + ' · ' + esc(a3.by) + '</div>'; }).join('') + '</div>';
      ask({ title: r.player.fullname + ' (@' + r.player.username + ')', body: h, ok: 'Close' });
      var no = $('qa-no'); if (no) no.hidden = true;
    });
    else if (a === 'qf') { st.qf = b.dataset.f; drawTab(); }
    else if (a === 'qnew') { st.editQ = {}; $('qa-qf').hidden = false; $('qa-qf').innerHTML = qForm(null); $('qa-qf').scrollIntoView({ block: 'nearest' }); }
    else if (a === 'qedit') { var q2 = d.questions.filter(function (x) { return x.qid === b.dataset.q; })[0]; st.editQ = q2; $('qa-qf').hidden = false; $('qa-qf').innerHTML = qForm(q2); $('qa-qf').scrollIntoView({ block: 'nearest' }); }
    else if (a === 'qcancel') { st.editQ = null; $('qa-qf').hidden = true; }
    else if (a === 'qsave') {
      var opts = [0, 1, 2, 3].map(function (i) { return $('qq-o' + i).value; }), cr = document.querySelector('input[name=qq-c]:checked');
      call('q_save', { e: d.t.code, q: { qid: b.dataset.q || undefined, text: $('qq-t').value, options: opts, correct: cr ? Number(cr.value) : 0, difficulty: $('qq-d').value, active: $('qq-a').checked } }).then(function (r) { st.editQ = null; done(r, '✔ Question saved.'); });
    }
    else if (a === 'qdel') ask({ title: 'Delete this question?', body: '<div class="m">Rounds that already started keep their own copy.</div>', ok: 'Delete', danger: true }).then(function (v) { if (v) call('q_delete', { e: d.t.code, qid: b.dataset.q }).then(function (r) { done(r, '✔ Question deleted.'); }); });
    else if (a === 'qsamp') ask({ title: 'Add 12 sample questions?', body: '<div class="m">General knowledge questions, handy for testing. You can delete them later.</div>', ok: 'Add' }).then(function (v) { if (v) call('q_import', { e: d.t.code, items: SAMPLES.map(function (s2) { return { text: s2[0], options: s2[1], correct: s2[2], difficulty: s2[3] }; }) }).then(function (r) { done(r, '✔ ' + (r.added || 0) + ' questions added.'); }); });
    else if (a === 'qimp') {
      var m = document.createElement('div'); m.className = 'qa-mo'; m.innerHTML = '<div><h3>Import questions</h3><div class="m">One question per line, separated by <b>|</b>:<br><code>Question | Option A | Option B | Option C | Option D | Correct letter (A-D) | easy/medium/hard</code><br>Option C, D and difficulty are optional.</div><textarea id="qi-t" rows="9" style="width:100%;margin-top:8px;padding:8px;border-radius:9px;border:1px solid #9aa3b566;background:transparent;color:inherit" placeholder="What is 2+2? | 3 | 4 | 5 | 6 | B | easy"></textarea><div class="er" id="qi-e"></div><div class="bt"><button class="g" id="qi-no">Cancel</button><button class="gr" id="qi-ok">Import</button></div></div>';
      document.body.appendChild(m); $('qi-no').onclick = function () { m.remove(); };
      $('qi-ok').onclick = function () {
        var items = [], bad = [];
        $('qi-t').value.split(/\r?\n/).forEach(function (ln, i) {
          if (!ln.trim()) return; var p2 = ln.split('|').map(function (x) { return x.trim(); }); if (p2.length < 4) { bad.push(i + 1); return; }
          var diff = ['easy', 'medium', 'hard'].indexOf((p2[p2.length - 1] || '').toLowerCase()) >= 0 ? p2.pop().toLowerCase() : 'medium', L = (p2[p2.length - 1] || '').toUpperCase(), ci = 'ABCD'.indexOf(L);
          if (L.length !== 1 || ci < 0) { bad.push(i + 1); return; } p2.pop(); items.push({ text: p2[0], options: p2.slice(1, 5), correct: ci, difficulty: diff });
        });
        if (bad.length) { $('qi-e').textContent = 'Check line(s): ' + bad.slice(0, 8).join(', '); return; } if (!items.length) { $('qi-e').textContent = 'Nothing to import.'; return; }
        call('q_import', { e: d.t.code, items: items }).then(function (r) { if (!r.ok) { $('qi-e').textContent = r.error; return; } m.remove(); done(r, '✔ ' + r.added + ' questions imported.'); });
      };
    }
    else if (a === 'rnew') { st.showRF = true; st.editR = null; $('qa-rf').hidden = false; $('qa-rf').innerHTML = rForm(null); $('qa-rf').scrollIntoView({ block: 'nearest' }); }
    else if (a === 'redit') { st.showRF = true; st.editR = d.rounds.filter(function (x) { return x.rid === b.dataset.r; })[0]; $('qa-rf').hidden = false; $('qa-rf').innerHTML = rForm(st.editR); $('qa-rf').scrollIntoView({ block: 'nearest' }); }
    else if (a === 'rcancelf') { st.showRF = false; st.editR = null; $('qa-rf').hidden = true; }
    else if (a === 'rsave') { var id = b.dataset.r, body = { e: d.t.code, name: $('rf-name').value, cfg: readRound('rf') }; if (id) body.rid = id; call(id ? 'r_update' : 'r_create', body).then(function (r) { st.showRF = false; st.editR = null; done(r, '✔ Round saved.'); }); }
    else if (a === 'rcancel') { var rc = d.rounds.filter(function (x) { return x.rid === b.dataset.r; })[0]; ask({ title: 'Remove "' + rc.name + '"?', body: '<div class="m">Players who joined this lobby will have to join another round.</div>', ok: 'Remove round', danger: true }).then(function (v) { if (v) call('r_delete', { e: d.t.code, rid: rc.rid }).then(function (r) { done(r, '✔ Round removed.'); }); }); }
    else if (a === 'rstart') { var rs = d.rounds.filter(function (x) { return x.rid === b.dataset.r; })[0]; ask({ title: 'Start "' + rs.name + '"?', body: '<div class="m"><b>' + rs.joined + '</b> players are in the lobby. Nobody else can join after the start. Players get a ' + rs.cfg.prepSec + '-second countdown, then ' + rs.n + ' questions.</div>', ok: '▶ Start now' }).then(function (v) { if (v) call('r_start', { e: d.t.code, rid: rs.rid }).then(function (r) { done(r, '✔ Round started with ' + (r.players || '') + ' players.'); }); }); }
    else if (a === 'rend') { var re = d.rounds.filter(function (x) { return x.rid === b.dataset.r; })[0]; ask({ title: 'End "' + re.name + '" now?', body: '<div class="m">Remaining questions are not played. Answers already given are kept and scored.</div>', ok: 'End round', danger: true }).then(function (v) { if (v) call('r_end', { e: d.t.code, rid: re.rid }).then(function (r) { done(r, '✔ Round ended.'); }); }); }
  }

  window.QZA = { enter: enter, leave: leave };
})();
