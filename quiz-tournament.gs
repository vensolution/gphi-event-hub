/**
 * BYBET QUIZ TOURNAMENT - trusted backend (Google Apps Script web app)
 * ---------------------------------------------------------------------------
 * Own project, own /exec link. It does not touch your wheel / tracker / Post Event Report script.
 *
 * SETUP (details in docs/QUIZ-TOURNAMENT.md)
 *  1. script.google.com > New project > paste this whole file into Code.gs
 *  2. Project Settings > Script properties > add   ADMIN_PASSCODE = (same passcode you use for ByBet Admin)
 *  3. Run  qzSetup  once from the editor and approve the permissions. It creates the "BYBET QUIZ TOURNAMENT DB" Google Sheet.
 *  4. Deploy > New deployment > Web app > Execute as: Me, Who has access: Anyone > copy the /exec link
 *  5. Paste the link in bybet/quiz-config.js
 *
 * WHY HERE: scores, speed, correct answers, ranking and the 3-player minimum are computed ONLY in this script.
 * The browser never receives a correct answer before the round has ended, and never sends a score.
 *
 * V16: players join with their NAME or ByBet username (no Participant ID) once Station 1 staff marked them done; every player gets the
 *      questions in their own order; leaving the quiz tab/app during a round disqualifies automatically; answers are written without
 *      a global lock and phones run the timeline themselves, so a round with a full crowd stays smooth.
 *
 * Everything is ES5-style and every global starts with "qz" so it can also be merged into an existing project.
 */

var QZ_TZ = 'Asia/Manila';
var QZ_MIN_PLAYERS = 3;            // hard floor: a round can never start with fewer than 3 players
var QZ_GRACE_MS = 2000;            // an answer may arrive up to 2 s after the question closed (network delay + auto-submit)
var QZ_TOKEN_TTL = 6 * 3600 * 1000;
var QZ_WHEEL_SHEET_ID = '16RTZaXqRJPM_RjaXXNClABPVBKCEGg6PTw702EaJBKs';   // SPIN THE WHEEL / GAME TRACKER BACK END (override with Script property WHEEL_SHEET_ID)
var QZ_PREFETCH_MS = 2000;          // the NEXT question may be downloaded this long before it opens (shown only at the open time) so phones never wait for the network
var QZ_BOARD_TTL = 3;              // seconds the public leaderboard is cached (protects Apps Script from many screens/phones)

/* text columns are stored as plain text (keeps 09171234567 and 007 exactly as typed); num columns are numbers */
var QZ_SCHEMA = {
  QZ_TOURNAMENTS: { cols: ['code', 'name', 'location', 'title', 'startAt', 'endAt', 'status', 'cfg', 'pinSalt', 'pinHash', 'createdAt', 'createdBy', 'finalizedAt', 'finalizedBy'], num: ['finalizedAt'] },
  QZ_PLAYERS:     { cols: ['pid', 'tcode', 'fullname', 'username', 'usernameLc', 'contact', 'qualified', 'qualifiedAt', 'qualifiedBy', 'registeredAt', 'registeredBy', 'status', 'dqReason', 'dqAt', 'dqBy'], num: ['qualified', 'qualifiedAt', 'registeredAt', 'dqAt'] },
  QZ_QUESTIONS:   { cols: ['qid', 'tcode', 'text', 'options', 'correct', 'difficulty', 'active', 'createdAt', 'updatedAt'], num: ['correct', 'active', 'createdAt', 'updatedAt'] },
  QZ_ROUNDS:      { cols: ['rid', 'tcode', 'name', 'seq', 'status', 'cfg', 'snapshot', 'createdAt', 'startedAt', 'goAt', 'endAt', 'endedAt', 'endedBy'], num: ['seq', 'createdAt', 'startedAt', 'goAt', 'endAt', 'endedAt'] },
  QZ_ROUNDPLAYERS:{ cols: ['key', 'rid', 'tcode', 'pid', 'joinedAt'], num: ['joinedAt'] },
  QZ_ANSWERS:     { cols: ['key', 'rid', 'tcode', 'pid', 'qi', 'qid', 'pos', 'orig', 'correct', 'points', 'speedMs', 'serverAt'], num: ['qi', 'pos', 'orig', 'correct', 'points', 'speedMs', 'serverAt'] },
  QZ_ADJUST:      { cols: ['id', 'tcode', 'pid', 'delta', 'reason', 'by', 'at'], num: ['delta', 'at'] },
  QZ_FINAL:       { cols: ['tcode', 'finalizedAt', 'rank', 'pid', 'fullname', 'username', 'points', 'correct', 'timeMs', 'completedAt', 'rounds'], num: ['finalizedAt', 'rank', 'points', 'correct', 'timeMs', 'completedAt', 'rounds'] },
  QZ_AUDIT:       { cols: ['at', 'actor', 'action', 'tcode', 'target', 'detail'], num: [] }
};

/* ============================== router ============================== */

function doGet(e) { return qzHandle_((e && e.parameter) || {}, 'GET'); }

function doPost(e) {
  var d;
  try { d = JSON.parse(e.postData.contents); } catch (x) { return qzOut_({ ok: false, error: 'Bad request.' }); }
  return qzHandle_(d || {}, 'POST');
}

function qzOut_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function qzFail_(code, msg) { var e = new Error(msg); e.qz = true; e.code = code; throw e; }

function qzHandle_(d, method) {
  try {
    var a = String(d.a || '');
    var out;
    if (method === 'GET') {
      if (a === 'ping') out = { ok: true, now: Date.now() };
      else if (a === 'info') out = qzInfo_(d);
      else if (a === 'rounds') out = qzRoundsPublic_(d);
      else if (a === 'board') out = qzBoardPublic_(d);
      else if (a === 'host') out = qzHostPublic_(d);
      else qzFail_('BAD_ACTION', 'Unknown action.');
    } else {
      var r = QZ_POST[a];
      if (!r) qzFail_('BAD_ACTION', 'Unknown action.');
      var ctx = {};
      if (r.k === 'adm') ctx.actor = qzAdminAuth_(d);
      else if (r.k === 'stn') ctx = qzStationAuth_(d);
      out = r.f(d, ctx);
    }
    return qzOut_(out);
  } catch (err) {
    if (err && err.qz) { var eo = { ok: false, error: err.message, code: err.code }; if (err.existing) eo.existing = err.existing; return qzOut_(eo); }
    try { console.error(String(err && err.stack || err)); } catch (x) {}
    return qzOut_({ ok: false, error: 'Server error. Please try again.', code: 'SERVER' });
  }
}

var QZ_POST = {
  /* players (token protected) */
  verify:    { k: 'pub', f: qzVerify_ },
  joinround: { k: 'pub', f: qzJoinRound_ },
  leaveround:{ k: 'pub', f: qzLeaveRound_ },
  play:      { k: 'pub', f: qzPlay_ },
  answer:    { k: 'pub', f: qzAnswer_ },
  violation: { k: 'pub', f: qzViolation_ },
  /* Station 1 staff (station PIN or admin passcode) */
  st_check:    { k: 'stn', f: qzStCheck_ },
  st_register: { k: 'stn', f: qzStRegister_ },
  st_qualify:  { k: 'stn', f: qzStQualify_ },
  st_list:     { k: 'stn', f: qzStList_ },
  st_s1:       { k: 'stn', f: qzStS1_ },
  st_rounds:   { k: 'stn', f: qzStRounds_ },
  st_start:    { k: 'stn', f: qzRStart_ },
  st_end:      { k: 'stn', f: qzREnd_ },
  /* admin (passcode) */
  t_list:    { k: 'adm', f: qzTList_ },
  t_create:  { k: 'adm', f: qzTCreate_ },
  t_get:     { k: 'adm', f: qzTGet_ },
  t_update:  { k: 'adm', f: qzTUpdate_ },
  t_setpin:  { k: 'adm', f: qzTSetPin_ },
  q_save:    { k: 'adm', f: qzQSave_ },
  q_delete:  { k: 'adm', f: qzQDelete_ },
  q_import:  { k: 'adm', f: qzQImport_ },
  r_create:  { k: 'adm', f: qzRCreate_ },
  r_update:  { k: 'adm', f: qzRUpdate_ },
  r_delete:  { k: 'adm', f: qzRDelete_ },
  r_start:   { k: 'adm', f: qzRStart_ },
  r_end:     { k: 'adm', f: qzREnd_ },
  monitor:   { k: 'adm', f: qzMonitor_ },
  p_qualify: { k: 'adm', f: qzPQualify_ },
  p_dq:      { k: 'adm', f: qzPDq_ },
  p_reinstate:{ k: 'adm', f: qzPReinstate_ },
  p_adjust:  { k: 'adm', f: qzPAdjust_ },
  p_detail:  { k: 'adm', f: qzPDetail_ },
  finalize:  { k: 'adm', f: qzFinalize_ },
  reopen:    { k: 'adm', f: qzReopen_ },
  audit:     { k: 'adm', f: qzAuditList_ },
  s1_events: { k: 'adm', f: qzS1Events_ },
  s1_status: { k: 'adm', f: qzStS1_ }
};

/* ============================== auth ============================== */

var qzSecretMem_ = null;
function qzSecret_() {
  if (qzSecretMem_) return qzSecretMem_;
  var p = PropertiesService.getScriptProperties(), s = p.getProperty('QUIZ_SECRET');
  if (!s) {
    var lock = LockService.getScriptLock(); lock.waitLock(15000);
    try {
      s = p.getProperty('QUIZ_SECRET');
      if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('QUIZ_SECRET', s); }
    } finally { lock.releaseLock(); }
  }
  qzSecretMem_ = s;
  return s;
}

function qzEq_(a, b) {                                   // constant-time string compare
  a = String(a); b = String(b);
  var r = a.length ^ b.length, n = Math.max(a.length, b.length);
  for (var i = 0; i < n; i++) r |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return r === 0;
}

function qzAdminAuth_(d) {
  var pw = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSCODE');
  if (!pw) qzFail_('SETUP', 'ADMIN_PASSCODE is not set in this script\'s Script properties.');
  if (!qzEq_(String(d.pass || ''), pw)) { Utilities.sleep(500); qzFail_('AUTH', 'Wrong passcode'); }
  return 'admin';
}

function qzHex_(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) { var b = (bytes[i] + 256) % 256; s += (b < 16 ? '0' : '') + b.toString(16); } return s; }
function qzSha_(s) { return qzHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s)); }
function qzSig_(msg) { return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(msg, qzSecret_())).replace(/=+$/, '').slice(0, 27); }

function qzStationAuth_(d) {
  var t = qzTour_(d.e);
  var c = CacheService.getScriptCache(), fk = 'pinfail:' + t.code;
  var adminOk = false;
  if (d.pass) { adminOk = qzEq_(String(d.pass), PropertiesService.getScriptProperties().getProperty('ADMIN_PASSCODE') || '\u0000'); }
  if (!adminOk) {
    if (Number(c.get(fk) || 0) >= 15) qzFail_('LOCKED', 'Too many wrong PIN attempts. Wait 10 minutes, or ask the admin.');
    var pin = String(d.pin || '');
    if (!pin || !qzEq_(qzSha_(t.pinSalt + pin), t.pinHash)) {
      c.put(fk, String(Number(c.get(fk) || 0) + 1), 600);
      Utilities.sleep(700);
      qzFail_('AUTH', 'Wrong station PIN.');
    }
  }
  var who = String(d.staff || '').replace(/[^\w .\-]/g, '').slice(0, 30) || 'staff';
  return { actor: (adminOk ? 'admin/' : 'station/') + who, t: t };
}

/* player tokens: stateless HMAC, cannot be forged or edited in the browser */
function qzPtok_(code, pid, exp) { return qzSig_('P|' + code + '|' + pid + '|' + exp); }
function qzRtok_(rid, pid) { return qzSig_('R|' + rid + '|' + pid); }
function qzCheckPtok_(d, code) {
  var exp = Number(d.exp);
  if (!d.pid || !d.ptok || !(exp > Date.now())) qzFail_('SESSION', 'Your session expired. Please enter your name or username again.');
  if (!qzEq_(qzPtok_(code, String(d.pid), exp), String(d.ptok))) qzFail_('SESSION', 'Your session is not valid. Please enter your name or username again.');
}
function qzCheckRtok_(d) {
  if (!d.rid || !d.pid || !d.rtok || !qzEq_(qzRtok_(String(d.rid), String(d.pid)), String(d.rtok))) qzFail_('SESSION', 'Your session is not valid. Please rejoin the round.');
}

/* ============================== storage ============================== */

var qzSsMem_ = null;
function qzSS_() {
  if (qzSsMem_) return qzSsMem_;
  var p = PropertiesService.getScriptProperties(), id = p.getProperty('QUIZ_SHEET_ID'), ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) { try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (e2) { ss = null; } }
  if (!ss) ss = SpreadsheetApp.create('BYBET QUIZ TOURNAMENT DB');
  if (ss.getId() !== id) p.setProperty('QUIZ_SHEET_ID', ss.getId());
  qzSsMem_ = ss;
  return ss;
}

function qzFormats_(name) {
  var s = QZ_SCHEMA[name], out = [];
  for (var i = 0; i < s.cols.length; i++) out.push(s.num.indexOf(s.cols[i]) >= 0 ? '0' : '@');
  return out;
}

var qzShMem_ = {};
function qzSheet_(name) {
  if (qzShMem_[name]) return qzShMem_[name];
  var ss = qzSS_(), sh = ss.getSheetByName(name), s = QZ_SCHEMA[name];
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, s.cols.length).setValues([s.cols]).setFontWeight('bold');
    sh.setFrozenRows(1);
    var f = qzFormats_(name), rows = Math.max(sh.getMaxRows() - 1, 1), arr = [];
    for (var i = 0; i < rows; i++) arr.push(f);
    sh.getRange(2, 1, rows, s.cols.length).setNumberFormats(arr);
  }
  qzShMem_[name] = sh;
  return sh;
}

/* versioned cache: a writer bumps the version, so a reader that started earlier can never leave stale data behind */
function qzVer_(name) {
  var c = CacheService.getScriptCache(), v = c.get('v:' + name);
  if (!v) { v = Date.now() + '.' + Math.floor(Math.random() * 1e6); c.put('v:' + name, v, 21600); }
  return v;
}
function qzBust_(name) { CacheService.getScriptCache().put('v:' + name, Date.now() + '.' + Math.floor(Math.random() * 1e6), 21600); }

function qzCacheGet_(key) {
  var c = CacheService.getScriptCache(), n = c.get(key + '#n');
  if (!n) return null;
  var keys = [], i;
  for (i = 0; i < Number(n); i++) keys.push(key + '#' + i);
  var got = c.getAll(keys), s = '';
  for (i = 0; i < keys.length; i++) { if (got[keys[i]] == null) return null; s += got[keys[i]]; }
  return s;
}
function qzCachePut_(key, s, ttl) {
  var CH = 30000, n = Math.max(1, Math.ceil(s.length / CH)), o = {};
  for (var i = 0; i < n; i++) o[key + '#' + i] = s.substr(i * CH, CH);
  o[key + '#n'] = String(n);
  CacheService.getScriptCache().putAll(o, ttl);
}

function qzRead_(name, fresh) {
  var key = 't:' + name + ':' + qzVer_(name);              // version is read BEFORE the sheet
  if (!fresh) { var hit = qzCacheGet_(key); if (hit) return JSON.parse(hit); }
  var sh = qzSheet_(name), cols = QZ_SCHEMA[name].cols, last = sh.getLastRow(), out = [];
  if (last >= 2) {
    var vals = sh.getRange(2, 1, last - 1, cols.length).getValues();
    for (var i = 0; i < vals.length; i++) {
      if (vals[i][0] === '' && vals[i][1] === '') continue;
      var o = { _row: i + 2 };
      for (var j = 0; j < cols.length; j++) o[cols[j]] = vals[i][j];
      out.push(o);
    }
  }
  if (!fresh) { try { qzCachePut_(key, JSON.stringify(out), 120); } catch (e) {} }
  return out;
}

function qzReadTail_(name, nRows) {                       // only the last rows of a big append-only sheet (answers of the current round)
  var sh = qzSheet_(name), cols = QZ_SCHEMA[name].cols, last = sh.getLastRow(), out = [];
  if (last < 2) return out;
  var start = Math.max(2, last - nRows + 1), vals = sh.getRange(start, 1, last - start + 1, cols.length).getValues();
  for (var i = 0; i < vals.length; i++) {
    if (vals[i][0] === '' && vals[i][1] === '') continue;
    var o = { _row: start + i };
    for (var j = 0; j < cols.length; j++) o[cols[j]] = vals[i][j];
    out.push(o);
  }
  return out;
}

function qzAppendFast_(name, o) {                          // appendRow is atomic on the Sheets side: no global lock, so answers never queue behind each other
  var sh = qzSheet_(name);
  if (typeof sh.appendRow === 'function') sh.appendRow(qzRowArr_(name, o));
  else qzLock_(function () { qzAppend_(name, o); });
}

function qzRowArr_(name, o) {
  var s = QZ_SCHEMA[name], arr = [];
  for (var i = 0; i < s.cols.length; i++) {
    var v = o[s.cols[i]];
    if (v == null) v = (s.num.indexOf(s.cols[i]) >= 0 ? '' : '');
    arr.push(v);
  }
  return arr;
}

function qzAppend_(name, objs) {                          // append one object or an array of objects
  if (Object.prototype.toString.call(objs) !== '[object Array]') objs = [objs];
  if (!objs.length) return;
  var sh = qzSheet_(name), s = QZ_SCHEMA[name], row = sh.getLastRow() + 1, n = objs.length;
  if (row + n - 1 > sh.getMaxRows()) {
    var add = Math.max(300, n), start = sh.getMaxRows() + 1, f = qzFormats_(name), fa = [];
    sh.insertRowsAfter(sh.getMaxRows(), add);
    for (var k = 0; k < add; k++) fa.push(f);
    sh.getRange(start, 1, add, s.cols.length).setNumberFormats(fa);
  }
  var vals = [];
  for (var i = 0; i < n; i++) vals.push(qzRowArr_(name, objs[i]));
  sh.getRange(row, 1, n, s.cols.length).setValues(vals);
}

function qzSave_(name, o) {                               // overwrite an existing row (o._row)
  var sh = qzSheet_(name), s = QZ_SCHEMA[name];
  sh.getRange(o._row, 1, 1, s.cols.length).setValues([qzRowArr_(name, o)]);
}

function qzLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ============================== small helpers ============================== */

function qzNow_() { return Date.now(); }
function qzIso_(ms) { return Utilities.formatDate(new Date(ms || Date.now()), QZ_TZ, "yyyy-MM-dd'T'HH:mm:ss"); }
function qzParse_(s, def) { try { var v = JSON.parse(s); return v == null ? def : v; } catch (e) { return def; } }
function qzStr_(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max || 200); }
function qzInt_(v, def, lo, hi) { var n = Math.floor(Number(v)); if (!isFinite(n)) n = def; return Math.max(lo, Math.min(hi, n)); }
function qzCode_(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9\-]/g, '').slice(0, 24); }

function qzRand_(n) {                                    // unambiguous characters, from a random UUID
  var cs = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', hex = '', out = '';
  while (hex.length < n * 2) hex += Utilities.getUuid().replace(/-/g, '');
  for (var i = 0; i < n; i++) out += cs.charAt(parseInt(hex.substr(i * 2, 2), 16) % 32);
  return out;
}
function qzUniqueId_(prefix, len, taken) { for (var i = 0; i < 30; i++) { var id = prefix + qzRand_(len); if (!taken[id]) return id; } qzFail_('SERVER', 'Could not create an ID. Try again.'); }

function qzShuffle_(arr) { var a = arr.slice(), i, j, t; for (i = a.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

function qzAudit_(actor, action, tcode, target, detail) {
  try { qzAppend_('QZ_AUDIT', { at: qzIso_(), actor: actor, action: action, tcode: tcode || '', target: target || '', detail: typeof detail === 'string' ? detail : JSON.stringify(detail || '') }); } catch (e) {}
}

var QZ_DEFAULTS = { title: 'Quiz Tournament', qualGame: 'Station 1', showUsername: true, maskNames: true, maxRoundsPerPlayer: 1, tabDq: true, s1Keys: '',
  d: { questions: 10, timeSec: 20, gapSec: 5, prepSec: 5, basePoints: 100, speedBonus: true, speedBonusMax: 50, difficulty: 'mixed', shuffleQuestions: true, shuffleOptions: true, perPlayerOrder: true, minPlayers: 3, maxPlayers: 50 } };

function qzRoundCfg_(c, base) {                           // validate and clamp every setting
  c = c || {}; base = base || QZ_DEFAULTS.d;
  var diff = String(c.difficulty != null ? c.difficulty : base.difficulty);
  if (['easy', 'medium', 'hard', 'mixed'].indexOf(diff) < 0) diff = 'mixed';
  var bool = function (k) { return c[k] != null ? (c[k] === true || c[k] === 'true' || c[k] === 1 || c[k] === '1') : !!base[k]; };
  var minP = Math.max(QZ_MIN_PLAYERS, qzInt_(c.minPlayers != null ? c.minPlayers : base.minPlayers, 3, 1, 200));
  return {
    questions: qzInt_(c.questions != null ? c.questions : base.questions, 10, 1, 30),
    timeSec: qzInt_(c.timeSec != null ? c.timeSec : base.timeSec, 20, 5, 120),
    gapSec: qzInt_(c.gapSec != null ? c.gapSec : base.gapSec, 5, 3, 20),
    prepSec: qzInt_(c.prepSec != null ? c.prepSec : base.prepSec, 5, 3, 30),
    basePoints: qzInt_(c.basePoints != null ? c.basePoints : base.basePoints, 100, 1, 1000),
    speedBonus: bool('speedBonus'),
    speedBonusMax: qzInt_(c.speedBonusMax != null ? c.speedBonusMax : base.speedBonusMax, 50, 0, 1000),
    difficulty: diff,
    shuffleQuestions: bool('shuffleQuestions'),
    shuffleOptions: bool('shuffleOptions'),
    perPlayerOrder: bool('perPlayerOrder'),
    minPlayers: minP,
    maxPlayers: Math.max(minP, qzInt_(c.maxPlayers != null ? c.maxPlayers : base.maxPlayers, 50, 3, 200))
  };
}

/* ============================== tournaments ============================== */

function qzTourLoad_(row) {
  var t = {}, k;
  for (k in row) t[k] = row[k];
  var c = qzParse_(row.cfg, {});
  t.c = {
    title: qzStr_(c.title != null ? c.title : QZ_DEFAULTS.title, 80),
    qualGame: qzStr_(c.qualGame != null ? c.qualGame : QZ_DEFAULTS.qualGame, 80),
    showUsername: c.showUsername != null ? !!c.showUsername : QZ_DEFAULTS.showUsername,
    maskNames: !!c.maskNames,
    tabDq: c.tabDq != null ? !!c.tabDq : true,
    s1Keys: qzStr_(c.s1Keys != null ? c.s1Keys : '', 400),
    maxRoundsPerPlayer: qzInt_(c.maxRoundsPerPlayer != null ? c.maxRoundsPerPlayer : 1, 1, 1, 20),
    d: qzRoundCfg_(c.d, QZ_DEFAULTS.d)
  };
  return t;
}

function qzTour_(code, fresh) {
  code = qzCode_(code);
  if (!code) qzFail_('NOT_FOUND', 'Tournament not found. Please check the QR code or link.');
  var rows = qzRead_('QZ_TOURNAMENTS', fresh);
  for (var i = 0; i < rows.length; i++) if (rows[i].code === code) return qzTourLoad_(rows[i]);
  qzFail_('NOT_FOUND', 'Tournament not found. Please check the QR code or link.');
}

function qzTourCfgOut_(t) { return { title: t.c.title, qualGame: t.c.qualGame, showUsername: t.c.showUsername, maskNames: t.c.maskNames, tabDq: t.c.tabDq, s1Keys: t.c.s1Keys, maxRoundsPerPlayer: t.c.maxRoundsPerPlayer, d: t.c.d }; }

function qzTourPub_(t) {
  return { code: t.code, name: t.name, title: t.c.title, location: t.location, startAt: t.startAt, endAt: t.endAt,
           status: t.status, qualGame: t.c.qualGame, finalizedAt: t.finalizedAt || 0 };
}

function qzTourIn_(d, base) {                              // shared validation for create / update
  var o = {};
  o.name = qzStr_(d.name, 80); if (!o.name) qzFail_('INVALID', 'Please enter the event name.');
  o.location = qzStr_(d.location, 120);
  o.startAt = qzStr_(d.startAt, 20); o.endAt = qzStr_(d.endAt, 20);
  var c = d.cfg || {}, b = base || { c: QZ_DEFAULTS };
  o.cfg = JSON.stringify({
    title: qzStr_(c.title != null ? c.title : b.c.title, 80) || 'Quiz Tournament',
    qualGame: qzStr_(c.qualGame != null ? c.qualGame : b.c.qualGame, 80),
    showUsername: c.showUsername != null ? !!c.showUsername : b.c.showUsername,
    maskNames: c.maskNames != null ? !!c.maskNames : b.c.maskNames,
    tabDq: c.tabDq != null ? !!c.tabDq : b.c.tabDq !== false,
    s1Keys: qzStr_(c.s1Keys != null ? c.s1Keys : (b.c.s1Keys || ''), 400),
    maxRoundsPerPlayer: qzInt_(c.maxRoundsPerPlayer != null ? c.maxRoundsPerPlayer : b.c.maxRoundsPerPlayer, 1, 1, 20),
    d: qzRoundCfg_(c.d, b.c.d)
  });
  return o;
}

function qzTCreate_(d, ctx) {
  var pin = String(d.pin || '');
  if (pin.length < 6 || pin.length > 20) qzFail_('INVALID', 'The Station PIN must be 6 to 20 characters.');
  var o = qzTourIn_(d, null);
  return qzLock_(function () {
    var rows = qzRead_('QZ_TOURNAMENTS', true), taken = {}, i;
    for (i = 0; i < rows.length; i++) taken[rows[i].code] = 1;
    var code = qzCode_(d.code);
    if (code) { if (code.length < 4) qzFail_('INVALID', 'The event code must have at least 4 letters or numbers.'); if (taken[code]) qzFail_('DUP', 'That event code is already used.'); }
    else {
      var slug = o.name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'QUIZ';
      for (i = 0; i < 30; i++) { code = slug + '-' + qzRand_(4); if (!taken[code]) break; }
      if (taken[code]) qzFail_('SERVER', 'Could not create a code. Try again.');
    }
    var salt = Utilities.getUuid();
    qzAppend_('QZ_TOURNAMENTS', { code: code, name: o.name, location: o.location, title: '', startAt: o.startAt, endAt: o.endAt, status: 'open', cfg: o.cfg,
      pinSalt: salt, pinHash: qzSha_(salt + pin), createdAt: qzIso_(), createdBy: ctx.actor, finalizedAt: '', finalizedBy: '' });
    qzBust_('QZ_TOURNAMENTS');
    qzAudit_(ctx.actor, 'tournament.create', code, code, { name: o.name });
    return { ok: true, code: code };
  });
}

function qzTList_(d, ctx) {
  var ts = qzRead_('QZ_TOURNAMENTS', true), ps = qzRead_('QZ_PLAYERS', true), rs = qzRead_('QZ_ROUNDS', true), out = [];
  for (var i = ts.length - 1; i >= 0; i--) {
    var t = qzTourLoad_(ts[i]), reg = 0, q = 0, nr = 0, j;
    for (j = 0; j < ps.length; j++) if (ps[j].tcode === t.code) { reg++; if (ps[j].qualified == 1) q++; }
    for (j = 0; j < rs.length; j++) if (rs[j].tcode === t.code && rs[j].status !== 'cancelled') nr++;
    var pub = qzTourPub_(t); pub.registered = reg; pub.qualifiedCount = q; pub.rounds = nr;
    out.push(pub);
  }
  return { ok: true, tournaments: out };
}

function qzTUpdate_(d, ctx) {
  return qzLock_(function () {
    var t = qzTour_(d.e, true);
    if (t.status === 'finalized') qzFail_('LOCKED', 'This tournament is finalized and locked.');
    var o = qzTourIn_(d, t);
    t.name = o.name; t.location = o.location; t.startAt = o.startAt; t.endAt = o.endAt; t.cfg = o.cfg;
    qzSave_('QZ_TOURNAMENTS', t); qzBust_('QZ_TOURNAMENTS'); qzBustCmp_(t.code);
    qzAudit_(ctx.actor, 'tournament.update', t.code, t.code, { name: o.name });
    return { ok: true };
  });
}

function qzTSetPin_(d, ctx) {
  var pin = String(d.pin || '');
  if (pin.length < 6 || pin.length > 20) qzFail_('INVALID', 'The Station PIN must be 6 to 20 characters.');
  return qzLock_(function () {
    var t = qzTour_(d.e, true), salt = Utilities.getUuid();
    t.pinSalt = salt; t.pinHash = qzSha_(salt + pin);
    qzSave_('QZ_TOURNAMENTS', t); qzBust_('QZ_TOURNAMENTS');
    qzAudit_(ctx.actor, 'tournament.pin_reset', t.code, t.code, '');
    return { ok: true };
  });
}

function qzNotFinal_(t) { if (t.status === 'finalized') qzFail_('LOCKED', 'This tournament is finalized and locked.'); }

/* ============================== Station 1: registration + qualification ============================== */

function qzNameOk_(s) { return /^[^=+\-@\s]/.test(s); }

function qzStRegister_(d, ctx) {
  var t = ctx.t; qzNotFinal_(t);
  var name = qzStr_(d.fullname, 60).replace(/\s+/g, ' '), user = qzStr_(d.username, 40).replace(/^@+/, '').replace(/\s+/g, ''), contact = String(d.contact || '').replace(/\D/g, '');
  var done = d.done === true || d.done === 'true' || d.done === 1;      // one tap: register AND mark Station 1 as done
  if (name.length < 2 || !qzNameOk_(name)) qzFail_('INVALID', 'Please enter the full name (it cannot start with = + - or @).');
  if (user.length < 2 || !qzNameOk_(user)) qzFail_('INVALID', 'Please enter the ByBet username.');
  if (contact && (contact.length < 10 || contact.length > 11)) qzFail_('INVALID', 'Contact number must be 10 to 11 digits (or leave it empty).');
  return qzLock_(function () {
    var ps = qzRead_('QZ_PLAYERS', true), taken = {}, i;
    for (i = 0; i < ps.length; i++) {
      taken[ps[i].pid] = 1;
      if (ps[i].tcode === t.code && (ps[i].usernameLc === user.toLowerCase() || (contact && String(ps[i].contact) === contact))) {
        var f = ps[i].usernameLc === user.toLowerCase() ? 'username' : 'contact';
        var e = new Error('Already registered (' + (f === 'username' ? 'this ByBet username' : 'this contact number') + ' is already in this tournament).');
        e.qz = true; e.code = 'DUP'; e.existing = { pid: ps[i].pid, fullname: ps[i].fullname, qualified: ps[i].qualified == 1 };
        throw e;
      }
    }
    var pid = qzUniqueId_('BB-', 6, taken), now = qzNow_();
    qzAppend_('QZ_PLAYERS', { pid: pid, tcode: t.code, fullname: name, username: user, usernameLc: user.toLowerCase(), contact: contact, qualified: done ? 1 : 0, qualifiedAt: done ? now : '', qualifiedBy: done ? ctx.actor : '',
      registeredAt: now, registeredBy: ctx.actor, status: 'active', dqReason: '', dqAt: '', dqBy: '' });
    qzBust_('QZ_PLAYERS');
    qzAudit_(ctx.actor, done ? 'player.register_done' : 'player.register', t.code, pid, { name: name, username: user });
    return { ok: true, player: { pid: pid, fullname: name, username: user, qualified: !!done } };
  });
}

function qzStQualify_(d, ctx) {
  var t = ctx.t; qzNotFinal_(t);
  return qzLock_(function () {
    var ps = qzRead_('QZ_PLAYERS', true), p = null;
    for (var i = 0; i < ps.length; i++) if (ps[i].tcode === t.code && ps[i].pid === String(d.pid)) p = ps[i];
    if (!p) qzFail_('NOT_FOUND', 'Participant not found.');
    if (p.status === 'dq') qzFail_('DQ', 'This participant is disqualified.');
    if (p.qualified != 1) {
      p.qualified = 1; p.qualifiedAt = qzNow_(); p.qualifiedBy = ctx.actor;
      qzSave_('QZ_PLAYERS', p); qzBust_('QZ_PLAYERS');
      qzAudit_(ctx.actor, 'player.qualify', t.code, p.pid, { name: p.fullname });
    }
    return { ok: true, player: { pid: p.pid, fullname: p.fullname, username: p.username, qualified: true } };
  });
}

function qzMask_(c) { c = String(c || ''); return c.length > 4 ? c.slice(0, 2) + new Array(c.length - 5).join('\u2022') + c.slice(-3) : c; }

function qzStList_(d, ctx) {
  var t = ctx.t, ps = qzRead_('QZ_PLAYERS', true).filter(function (p) { return p.tcode === t.code; }), out = [], q = 0;
  ps.sort(function (a, b) { return b.registeredAt - a.registeredAt; });
  ps.forEach(function (p) {
    if (p.qualified == 1) q++;
    out.push({ pid: p.pid, fullname: p.fullname, username: p.username, contact: qzMask_(p.contact), qualified: p.qualified == 1, status: p.status, registeredAt: p.registeredAt });
  });
  return { ok: true, t: qzTourPub_(t), registered: ps.length, qualified: q, players: out };
}

function qzStCheck_(d, ctx) {                              // login test + tournament info for the station screen
  return { ok: true, t: qzTourPub_(ctx.t), actor: ctx.actor };
}

/* ============================== Station 1 = your SPIN THE WHEEL / GAME TRACKER sheet (read only) ============================== */

var QZ_S1_TABS = [['wheel', 'SPIN THE WHEEL - DATA'], ['tracker', 'PHYSICAL GAME TRACKER - DATA']];

function qzS1Id_() { return PropertiesService.getScriptProperties().getProperty('WHEEL_SHEET_ID') || QZ_WHEEL_SHEET_ID; }
function qzS1Keys_(t) { return String(t.c.s1Keys || '').toLowerCase().split(',').map(function (x) { return x.trim(); }).filter(function (x) { return x; }); }

function qzS1Tab_(ss, want) {
  var up = want.toUpperCase().trim(), sh = null;
  ss.getSheets().forEach(function (x) { if (!sh && String(x.getName()).toUpperCase().trim() === up) sh = x; });
  if (!sh) { var kw = up.indexOf('WHEEL') >= 0 ? 'WHEEL' : 'TRACKER'; ss.getSheets().forEach(function (x) { var n = String(x.getName()).toUpperCase(); if (!sh && n.indexOf(kw) >= 0 && n.indexOf('DATA') >= 0) sh = x; }); }
  return sh;
}

function qzS1Cols_(head) {                                 // columns are found by their header words, so a moved column still works
  var c = { user: -1, name: -1, ev: -1, note: -1 }, i, h;
  for (i = 0; i < head.length; i++) { h = String(head[i]).toLowerCase().trim(); if (c.user < 0 && /user/.test(h)) c.user = i; }
  for (i = 0; i < head.length; i++) { h = String(head[i]).toLowerCase().trim(); if (c.name < 0 && i !== c.user && (/full ?name/.test(h) || h === 'name')) c.name = i; }
  for (i = 0; i < head.length; i++) { h = String(head[i]).toLowerCase().trim(); if (c.ev < 0 && /^(event|game)/.test(h)) c.ev = i; }
  for (i = 0; i < head.length; i++) { h = String(head[i]).toLowerCase().trim(); if (c.note < 0 && /^note/.test(h)) c.note = i; }
  return c;
}

/* only username + full name + which tab are kept. Contact numbers are never read into the quiz. */
function qzS1Read_(t) {
  var out = { at: qzNow_(), err: '', wheel: 0, tracker: 0, lines: [] }, keys = qzS1Keys_(t), ss;
  try { ss = SpreadsheetApp.openById(qzS1Id_()); } catch (e) { out.err = 'The quiz script cannot open the Station 1 sheet. Open it with the same Google account that owns this script, or set WHEEL_SHEET_ID.'; return out; }
  var seen = {};
  QZ_S1_TABS.forEach(function (tab) {
    var sh = qzS1Tab_(ss, tab[1]); if (!sh) return;
    var vals = sh.getDataRange().getValues(); if (vals.length < 2) return;
    var c = qzS1Cols_(vals[0]); if (c.user < 0 && c.name < 0) return;
    for (var i = 1; i < vals.length; i++) {
      var r = vals[i], u = c.user >= 0 ? String(r[c.user]).replace(/^@+/, '').replace(/\s+/g, '').toLowerCase() : '', n = c.name >= 0 ? String(r[c.name]).replace(/\s+/g, ' ').trim() : '';
      if (!u && !n) continue;
      if (c.note >= 0 && /^void/i.test(String(r[c.note]))) continue;               // a voided tracker entry is not a finished game
      if (keys.length && c.ev >= 0) {
        var ev = String(r[c.ev]).toLowerCase().trim(), hit = false;
        for (var k = 0; k < keys.length; k++) if (ev === keys[k] || ev.indexOf(keys[k]) >= 0) hit = true;
        if (!hit) continue;
      }
      var key = tab[0] + '|' + u + '|' + n; if (seen[key]) continue; seen[key] = 1;
      out[tab[0]]++; out.lines.push(u + '\t' + n.replace(/\t/g, ' ') + '\t' + (c.user >= 0 ? String(r[c.user]).replace(/^@+/, '').replace(/\s+/g, '') : ''));
    }
  });
  return out;
}

function qzS1Get_(t, force) {
  var ck = 's1:' + t.code, hit = qzCacheGet_(ck), now = qzNow_();
  if (hit) { var o = JSON.parse(hit); if (!(force && now - o.at > 5000)) return o; }   // a miss may be somebody who finished Station 1 seconds ago: re-read, at most every 5 s
  var r = qzS1Read_(t);
  try { qzCachePut_(ck, JSON.stringify(r), r.err ? 20 : 60); } catch (e) {}
  return r;
}

function qzS1Find_(s, uname, nname) {
  var byU = null, names = {}, nn = 0, i;
  for (i = 0; i < s.lines.length; i++) {
    var p = s.lines[i].split('\t'), u = p[0], n = p[1] || '', ou = p[2] || u;
    if (u && u === uname) byU = { u: ou, n: n };
    if (nname && qzNormName_(n) === nname) { var k = u || ('~' + n); if (!names[k]) { names[k] = { u: ou, n: n }; nn++; } }
  }
  if (byU) return { found: true, row: byU };
  if (nn === 1) { for (var k2 in names) return { found: true, row: names[k2] }; }
  return { found: false, ambiguous: nn > 1 };
}

function qzS1Lookup_(t, uname, nname) {
  var s = qzS1Get_(t, false), r = qzS1Find_(s, uname, nname);
  if (!r.found && !s.err) { s = qzS1Get_(t, true); r = qzS1Find_(s, uname, nname); }
  r.err = s.err; return r;
}

/* the person finished Station 1 in the sheet: make (or upgrade) their quiz record, once */
function qzS1Adopt_(t, row, existing) {
  return qzLock_(function () {
    var ps = qzRead_('QZ_PLAYERS', true), p = null, taken = {}, i, ulc = String(row.u || '').toLowerCase();
    for (i = 0; i < ps.length; i++) { taken[ps[i].pid] = 1; if (ps[i].tcode === t.code && ((ulc && ps[i].usernameLc === ulc) || (existing && ps[i].pid === existing.pid))) p = ps[i]; }
    var now = qzNow_();
    if (p) {
      if (p.status === 'dq') return p;
      if (p.qualified != 1) { p.qualified = 1; p.qualifiedAt = now; p.qualifiedBy = 'sheet'; qzSave_('QZ_PLAYERS', p); qzBust_('QZ_PLAYERS'); qzAudit_('system/sheet', 'player.sheet_done', t.code, p.pid, { name: p.fullname }); }
      return p;
    }
    var name = row.n || row.u, user = row.u || name.replace(/\s+/g, '').toLowerCase();
    p = { pid: qzUniqueId_('BB-', 6, taken), tcode: t.code, fullname: name, username: user, usernameLc: user.toLowerCase(), contact: '', qualified: 1, qualifiedAt: now, qualifiedBy: 'sheet',
          registeredAt: now, registeredBy: 'sheet', status: 'active', dqReason: '', dqAt: '', dqBy: '' };
    qzAppend_('QZ_PLAYERS', p); qzBust_('QZ_PLAYERS');
    qzAudit_('system/sheet', 'player.sheet_done', t.code, p.pid, { name: name, username: user });
    return p;
  });
}

function qzStS1_(d, ctx) {                                   // staff / admin: how many people the sheet says finished Station 1
  var t = ctx.t || qzTour_(d.e), s = qzS1Get_(t, d.fresh === true);
  return { ok: true, total: s.lines.length, wheel: s.wheel, tracker: s.tracker, err: s.err, keys: qzS1Keys_(t), at: s.at };
}

function qzS1Events_(d, ctx) {                               // admin: which event names exist in the sheet (to pick from)
  var ss; try { ss = SpreadsheetApp.openById(qzS1Id_()); } catch (e) { qzFail_('S1_SHEET', 'The quiz script cannot open the Station 1 sheet. Open it with the same Google account that owns this script, or set WHEEL_SHEET_ID.'); }
  var cnt = {};
  QZ_S1_TABS.forEach(function (tab) {
    var sh = qzS1Tab_(ss, tab[1]); if (!sh) return;
    var vals = sh.getDataRange().getValues(); if (vals.length < 2) return;
    var c = qzS1Cols_(vals[0]); if (c.ev < 0) return;
    for (var i = 1; i < vals.length; i++) { var e = String(vals[i][c.ev]).trim(); if (e) cnt[e] = (cnt[e] || 0) + 1; }
  });
  var out = Object.keys(cnt).map(function (k) { return { key: k, count: cnt[k] }; });
  out.sort(function (a, b) { return b.count - a.count; });
  return { ok: true, events: out.slice(0, 60) };
}

function qzStRounds_(d, ctx) {                               // staff start page: rounds and live state (no personal data)
  var t = ctx.t; qzSettle_(t.code);
  var a = qzAdminData_(t, false), rs = a.rounds.map(function (r) {
    return { rid: r.rid, name: r.name, status: r.status, joined: r.joined, n: r.n, timeSec: r.cfg.timeSec, min: r.cfg.minPlayers, goAt: r.goAt, endAt: r.endAt, qi: r.qi, answered: r.answered, inQuestion: r.inQuestion };
  });
  return { ok: true, now: qzNow_(), t: qzTourPub_(t), cfg: { tabDq: t.c.tabDq, perPlayerOrder: t.c.d.perPlayerOrder, shuffleOptions: t.c.d.shuffleOptions, speedBonus: t.c.d.speedBonus }, rounds: rs };
}

/* ============================== questions ============================== */

function qzQIn_(d) {
  var text = qzStr_(d.text, 300);
  if (text.length < 3) qzFail_('INVALID', 'Please type the question (at least 3 characters).');
  var opts = [], i;
  var raw = d.options || [];
  for (i = 0; i < raw.length && i < 4; i++) { var s = qzStr_(raw[i], 100); if (s) opts.push(s); }
  if (opts.length < 2) qzFail_('INVALID', 'Please give at least 2 answer options.');
  var corr = Math.floor(Number(d.correct));
  if (!(corr >= 0 && corr < Math.min(raw.length, 4)) || !qzStr_(raw[corr], 100)) qzFail_('INVALID', 'Please mark the correct answer.');
  // the correct index must follow the option after empty ones were removed
  var cleaned = [], ci = -1;
  for (i = 0; i < raw.length && i < 4; i++) { var v = qzStr_(raw[i], 100); if (v) { if (i === corr) ci = cleaned.length; cleaned.push(v); } }
  var diff = String(d.difficulty || 'medium'); if (['easy', 'medium', 'hard'].indexOf(diff) < 0) diff = 'medium';
  return { text: text, options: JSON.stringify(cleaned), correct: ci, difficulty: diff, active: d.active === false || d.active === 0 || d.active === '0' ? 0 : 1 };
}

function qzQOut_(q) { return { qid: q.qid, text: q.text, options: qzParse_(q.options, []), correct: q.correct, difficulty: q.difficulty, active: q.active == 1 }; }

function qzQSave_(d, ctx) {
  var t = qzTour_(d.e); qzNotFinal_(t);
  var o = qzQIn_(d.q || {});
  return qzLock_(function () {
    var qs = qzRead_('QZ_QUESTIONS', true), cur = null, taken = {}, i, now = qzNow_();
    for (i = 0; i < qs.length; i++) { taken[qs[i].qid] = 1; if (qs[i].qid === String((d.q || {}).qid) && qs[i].tcode === t.code) cur = qs[i]; }
    if (cur) { cur.text = o.text; cur.options = o.options; cur.correct = o.correct; cur.difficulty = o.difficulty; cur.active = o.active; cur.updatedAt = now; qzSave_('QZ_QUESTIONS', cur); }
    else { cur = { qid: qzUniqueId_('Q-', 6, taken), tcode: t.code, text: o.text, options: o.options, correct: o.correct, difficulty: o.difficulty, active: o.active, createdAt: now, updatedAt: now }; qzAppend_('QZ_QUESTIONS', cur); }
    qzBust_('QZ_QUESTIONS');
    qzAudit_(ctx.actor, 'question.save', t.code, cur.qid, { text: o.text.slice(0, 60) });
    return { ok: true, qid: cur.qid };
  });
}

function qzQDelete_(d, ctx) {
  var t = qzTour_(d.e); qzNotFinal_(t);
  return qzLock_(function () {
    var qs = qzRead_('QZ_QUESTIONS', true), q = null;
    for (var i = 0; i < qs.length; i++) if (qs[i].tcode === t.code && qs[i].qid === String(d.qid)) q = qs[i];
    if (!q) qzFail_('NOT_FOUND', 'Question not found.');
    qzSheet_('QZ_QUESTIONS').deleteRow(q._row);           // rounds that already started keep their own copy
    qzBust_('QZ_QUESTIONS');
    qzAudit_(ctx.actor, 'question.delete', t.code, q.qid, { text: String(q.text).slice(0, 60) });
    return { ok: true };
  });
}

function qzQImport_(d, ctx) {
  var t = qzTour_(d.e); qzNotFinal_(t);
  var items = d.items || [];
  if (!items.length) qzFail_('INVALID', 'Nothing to import.');
  if (items.length > 300) qzFail_('INVALID', 'Import at most 300 questions at a time.');
  var good = [], errors = [];
  items.forEach(function (it, i) { try { good.push(qzQIn_(it)); } catch (e) { errors.push('Row ' + (i + 1) + ': ' + (e.message || 'invalid')); } });
  if (errors.length) qzFail_('INVALID', errors.slice(0, 5).join(' | '));
  return qzLock_(function () {
    var qs = qzRead_('QZ_QUESTIONS', true), taken = {}, now = qzNow_(), rows = [], i;
    for (i = 0; i < qs.length; i++) taken[qs[i].qid] = 1;
    for (i = 0; i < good.length; i++) { var id = qzUniqueId_('Q-', 6, taken); taken[id] = 1; rows.push({ qid: id, tcode: t.code, text: good[i].text, options: good[i].options, correct: good[i].correct, difficulty: good[i].difficulty, active: good[i].active, createdAt: now, updatedAt: now }); }
    qzAppend_('QZ_QUESTIONS', rows); qzBust_('QZ_QUESTIONS');
    qzAudit_(ctx.actor, 'question.import', t.code, '', { count: rows.length });
    return { ok: true, added: rows.length };
  });
}

/* ============================== rounds ============================== */

function qzRoundLoad_(row) {
  var r = {}, k;
  for (k in row) r[k] = row[k];
  r.c = qzParse_(row.cfg, {});
  r.snap = row.snapshot ? qzParse_(row.snapshot, null) : null;
  return r;
}

function qzRounds_(code, fresh) {
  var out = qzRead_('QZ_ROUNDS', fresh).filter(function (r) { return r.tcode === code; }).map(qzRoundLoad_);
  out.sort(function (a, b) { return a.seq - b.seq; });
  return out;
}

function qzRound_(code, rid, fresh) {
  var rs = qzRounds_(code, fresh);
  for (var i = 0; i < rs.length; i++) if (rs[i].rid === String(rid)) return rs[i];
  return null;
}

function qzEff_(r, now) { return (r.status === 'running' && now >= r.endAt) ? 'ended' : r.status; }

/* schedule: question i opens at goAt + i*(T+gap) and closes T later; the round ends n*(T+gap) after goAt */
function qzClosedCount_(r, tEff) {
  var s = r.snap; if (!s || !r.goAt) return 0;
  var T = s.T * 1000, cy = T + s.gap * 1000, rel = tEff - r.goAt - T - QZ_GRACE_MS;   // settled only after the late-answer grace window
  return rel < 0 ? 0 : Math.min(s.n, Math.floor(rel / cy) + 1);
}
function qzOpenedCount_(r, tEff) {
  var s = r.snap; if (!s || !r.goAt) return 0;
  var cy = s.T * 1000 + s.gap * 1000, rel = tEff - r.goAt;
  return rel < 0 ? 0 : Math.min(s.n, Math.floor(rel / cy) + 1);
}

function qzRCreate_(d, ctx) {
  var t = qzTour_(d.e); qzNotFinal_(t);
  var cfg = qzRoundCfg_(d.cfg, t.c.d), name = qzStr_(d.name, 60);
  return qzLock_(function () {
    var all = qzRead_('QZ_ROUNDS', true), taken = {}, seq = 0, i;
    for (i = 0; i < all.length; i++) { taken[all[i].rid] = 1; if (all[i].tcode === t.code) seq = Math.max(seq, Number(all[i].seq) || 0); }
    seq++;
    var rid = qzUniqueId_('RD-', 6, taken);
    qzAppend_('QZ_ROUNDS', { rid: rid, tcode: t.code, name: name || ('Round ' + seq), seq: seq, status: 'open', cfg: JSON.stringify(cfg), snapshot: '', createdAt: qzNow_() });
    qzBust_('QZ_ROUNDS');
    qzAudit_(ctx.actor, 'round.create', t.code, rid, { name: name || ('Round ' + seq) });
    return { ok: true, rid: rid };
  });
}

function qzRUpdate_(d, ctx) {
  var t = qzTour_(d.e); qzNotFinal_(t);
  return qzLock_(function () {
    var r = qzRound_(t.code, d.rid, true);
    if (!r) qzFail_('NOT_FOUND', 'Round not found.');
    if (r.status !== 'open') qzFail_('ROUND_STATE', 'Only a round that has not started can be edited.');
    var name = qzStr_(d.name, 60);
    if (name) r.name = name;
    r.cfg = JSON.stringify(qzRoundCfg_(d.cfg, t.c.d));
    qzSave_('QZ_ROUNDS', r); qzBust_('QZ_ROUNDS');
    qzAudit_(ctx.actor, 'round.update', t.code, r.rid, { name: r.name });
    return { ok: true };
  });
}

function qzRDelete_(d, ctx) {                              // soft delete: a round that has not started is marked cancelled
  var t = qzTour_(d.e); qzNotFinal_(t);
  return qzLock_(function () {
    var r = qzRound_(t.code, d.rid, true);
    if (!r) qzFail_('NOT_FOUND', 'Round not found.');
    if (r.status !== 'open') qzFail_('ROUND_STATE', 'Only a round that has not started can be removed.');
    r.status = 'cancelled'; r.endedAt = qzNow_(); r.endedBy = ctx.actor;
    qzSave_('QZ_ROUNDS', r); qzBust_('QZ_ROUNDS');
    qzAudit_(ctx.actor, 'round.cancel', t.code, r.rid, { name: r.name });
    return { ok: true };
  });
}

function qzSettle_(code) {                                  // writes "ended" for rounds that ran out of time (reads never need it)
  var now = qzNow_();
  var stale = qzRounds_(code, false).some(function (r) { return r.status === 'running' && now >= r.endAt; });
  if (!stale) return;
  qzLock_(function () {
    var changed = false;
    qzRounds_(code, true).forEach(function (r) {
      if (r.status === 'running' && now >= r.endAt) { r.status = 'ended'; r.endedAt = r.endAt; r.endedBy = 'auto'; qzSave_('QZ_ROUNDS', r); changed = true; }
    });
    if (changed) { qzBust_('QZ_ROUNDS'); qzBustCmp_(code); }
  });
}

function qzPickQuestions_(t, r) {
  var c = r.c, used = {}, all = qzRead_('QZ_QUESTIONS', true).filter(function (q) {
    return q.tcode === t.code && q.active == 1 && (c.difficulty === 'mixed' || q.difficulty === c.difficulty);
  });
  qzRounds_(t.code, true).forEach(function (x) { if (x.snap && x.rid !== r.rid && x.status !== 'cancelled') x.snap.q.forEach(function (q) { used[q.id] = 1; }); });
  if (all.length < c.questions) qzFail_('NOT_ENOUGH_Q', 'This round needs ' + c.questions + ' active ' + (c.difficulty === 'mixed' ? '' : c.difficulty + ' ') + 'questions but only ' + all.length + ' exist. Add more questions or lower the number of questions.');
  var fresh = all.filter(function (q) { return !used[q.qid]; }), stale = all.filter(function (q) { return used[q.qid]; });
  var pick = c.shuffleQuestions ? qzShuffle_(fresh).concat(qzShuffle_(stale)) : fresh.concat(stale);   // unused questions first
  return pick.slice(0, c.questions).map(function (q) { return { id: q.qid, t: q.text, o: qzParse_(q.options, []), c: Number(q.correct) }; });
}

function qzRStart_(d, ctx) {
  var t = qzTour_(d.e); qzNotFinal_(t);
  qzSettle_(t.code);
  return qzLock_(function () {
    var rounds = qzRounds_(t.code, true), r = null, i;
    for (i = 0; i < rounds.length; i++) if (rounds[i].rid === String(d.rid)) r = rounds[i];
    if (!r) qzFail_('NOT_FOUND', 'Round not found.');
    if (r.status !== 'open') qzFail_('ROUND_STATE', 'This round has already started or ended.');
    for (i = 0; i < rounds.length; i++) if (rounds[i].status === 'running') qzFail_('ROUND_STATE', '"' + rounds[i].name + '" is still running. End it first.');
    var ps = qzRead_('QZ_PLAYERS', true), pm = {};
    ps.forEach(function (p) { if (p.tcode === t.code) pm[p.pid] = p; });
    var joined = qzRead_('QZ_ROUNDPLAYERS', true).filter(function (x) { return x.rid === r.rid && pm[x.pid] && pm[x.pid].qualified == 1 && pm[x.pid].status === 'active'; }).length;
    var need = Math.max(QZ_MIN_PLAYERS, Number(r.c.minPlayers) || QZ_MIN_PLAYERS);
    if (joined < need) qzFail_('MIN_PLAYERS', 'At least ' + need + ' qualified players must join before this round can start (now ' + joined + ').');
    var qs = qzPickQuestions_(t, r), cy = (r.c.timeSec + r.c.gapSec) * 1000, now = qzNow_();
    r.snap = { n: qs.length, T: r.c.timeSec, gap: r.c.gapSec, prep: r.c.prepSec, base: r.c.basePoints, bonus: r.c.speedBonus, bonusMax: r.c.speedBonusMax, shuffleOptions: r.c.shuffleOptions, pp: !!r.c.perPlayerOrder, q: qs };
    r.snapshot = JSON.stringify(r.snap);
    r.status = 'running'; r.startedAt = now; r.goAt = now + r.c.prepSec * 1000; r.endAt = r.goAt + qs.length * cy;
    qzSave_('QZ_ROUNDS', r); qzBust_('QZ_ROUNDS'); qzBustCmp_(t.code);
    qzAudit_(ctx.actor, 'round.start', t.code, r.rid, { name: r.name, players: joined, questions: qs.length });
    return { ok: true, goAt: r.goAt, endAt: r.endAt, players: joined };
  });
}

function qzREnd_(d, ctx) {
  var t = qzTour_(d.e); qzNotFinal_(t);
  return qzLock_(function () {
    var r = qzRound_(t.code, d.rid, true);
    if (!r) qzFail_('NOT_FOUND', 'Round not found.');
    if (r.status !== 'running') qzFail_('ROUND_STATE', 'Only a running round can be ended.');
    var now = qzNow_();
    r.status = 'ended'; r.endedAt = Math.min(now, r.endAt); r.endedBy = ctx.actor;
    qzSave_('QZ_ROUNDS', r); qzBust_('QZ_ROUNDS'); qzBustCmp_(t.code);
    qzAudit_(ctx.actor, 'round.end', t.code, r.rid, { name: r.name, early: now < r.endAt });
    return { ok: true };
  });
}

/* ============================== joining ============================== */

function qzFindPlayer_(code, pid, fresh) {
  var ps = qzRead_('QZ_PLAYERS', fresh);
  for (var i = 0; i < ps.length; i++) if (ps[i].tcode === code && ps[i].pid === String(pid)) return ps[i];
  return null;
}

function qzRoundPub_(r, joined, now) {
  var eff = qzEff_(r, now);
  return { rid: r.rid, name: r.name, seq: r.seq, status: eff, joined: joined, min: r.c.minPlayers, max: r.c.maxPlayers,
           n: r.snap ? r.snap.n : r.c.questions, timeSec: r.c.timeSec, basePoints: r.c.basePoints };
}

function qzJoinedCounts_(code, fresh) {
  var m = {};
  qzRead_('QZ_ROUNDPLAYERS', fresh).forEach(function (x) { if (x.tcode === code) m[x.rid] = (m[x.rid] || 0) + 1; });
  return m;
}

function qzInfo_(d) { var t = qzTour_(d.e); return { ok: true, t: qzTourPub_(t), now: qzNow_() }; }

function qzRoundsPublic_(d) {
  var t = qzTour_(d.e), now = qzNow_(), jc = qzJoinedCounts_(t.code, false);
  var rs = qzRounds_(t.code, false).filter(function (r) { return r.status !== 'cancelled'; }).map(function (r) { return qzRoundPub_(r, jc[r.rid] || 0, now); });
  return { ok: true, now: now, status: t.status, rounds: rs };
}

var QZ_MSG_S1 = "You haven't finished Station 1 yet. Please go to Station 1 and complete the game first, then scan again.";

function qzNormName_(s) {
  s = String(s || '').toLowerCase();
  try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) {}
  return s.replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function qzDqMsg_(p) {
  return (p && /^AUTO/.test(String(p.dqReason || '')))
    ? 'You were disqualified because you left the quiz page (switched tab or app) during the round. Please see the staff.'
    : 'You have been disqualified from this tournament. Please see the staff.';
}

/* The player types the ByBet username OR the full name that was recorded at Station 1. No ID needed. */
function qzVerify_(d) {
  var t = qzTour_(d.e);
  var raw = qzStr_(d.username != null ? d.username : d.who, 60);
  var uname = raw.replace(/^@+/, '').replace(/\s+/g, '').toLowerCase(), nname = qzNormName_(raw);
  if (uname.length < 2) qzFail_('INVALID', 'Please type your name or your ByBet username.');
  if (t.status === 'finalized') qzFail_('FINALIZED', 'This tournament has ended. Thank you for playing!');
  var ps = qzRead_('QZ_PLAYERS', false), p = null, byName = [], i;
  for (i = 0; i < ps.length; i++) {
    if (ps[i].tcode !== t.code) continue;
    if (ps[i].usernameLc === uname) p = ps[i];
    else if (nname && qzNormName_(ps[i].fullname) === nname) byName.push(ps[i]);
  }
  if (!p) {
    if (byName.length === 1) p = byName[0];
    else if (byName.length > 1) qzFail_('AMBIGUOUS', 'More than one participant has that name. Please type your ByBet username instead.');
  }
  if (p && p.status === 'dq') qzFail_('DQ', qzDqMsg_(p));
  if (!p || p.qualified != 1) {                                    // not DONE here yet: is the person in the Station 1 sheet (wheel or game tracker)?
    var f = qzS1Lookup_(t, uname, nname);
    if (f.found) p = qzS1Adopt_(t, f.row, p);
    else if (f.ambiguous) qzFail_('AMBIGUOUS', 'More than one participant has that name. Please type your ByBet username instead.');
    else if (f.err && !p) qzFail_('S1_SHEET', 'We could not check Station 1 right now. Please tell the staff.');
  }
  if (!p) qzFail_('NOT_REGISTERED', QZ_MSG_S1);
  if (p.status === 'dq') qzFail_('DQ', qzDqMsg_(p));
  if (p.qualified != 1) qzFail_('NOT_QUALIFIED', QZ_MSG_S1);
  var now = qzNow_(), exp = now + QZ_TOKEN_TTL, jc = qzJoinedCounts_(t.code, false);
  var rounds = qzRounds_(t.code, false).filter(function (r) { return r.status !== 'cancelled'; });
  var mine = [], mineKeys = {};
  qzRead_('QZ_ROUNDPLAYERS', false).forEach(function (x) { if (x.tcode === t.code && x.pid === p.pid) mineKeys[x.rid] = 1; });
  rounds.forEach(function (r) { var e = qzEff_(r, now); if (mineKeys[r.rid] && (e === 'open' || e === 'running')) mine.push({ rid: r.rid, name: r.name, status: e, rtok: qzRtok_(r.rid, p.pid) }); });
  return { ok: true, pid: p.pid, ptok: qzPtok_(t.code, p.pid, exp), exp: exp, player: { name: p.fullname, username: p.username },
           t: qzTourPub_(t), maxRounds: t.c.maxRoundsPerPlayer, tabDq: t.c.tabDq, rounds: rounds.map(function (r) { return qzRoundPub_(r, jc[r.rid] || 0, now); }), mine: mine, now: now };
}

function qzJoinRound_(d) {
  var t = qzTour_(d.e); qzCheckPtok_(d, t.code);
  if (t.status === 'finalized') qzFail_('FINALIZED', 'This tournament has ended.');
  return qzLock_(function () {
    var p = qzFindPlayer_(t.code, d.pid, true);
    if (!p) qzFail_('NOT_REGISTERED', QZ_MSG_S1);
    if (p.status === 'dq') qzFail_('DQ', qzDqMsg_(p));
    if (p.qualified != 1) qzFail_('NOT_QUALIFIED', QZ_MSG_S1);
    var rounds = qzRounds_(t.code, true), r = null, i;
    for (i = 0; i < rounds.length; i++) if (rounds[i].rid === String(d.rid)) r = rounds[i];
    if (!r || r.status === 'cancelled') qzFail_('NOT_FOUND', 'This round is not available any more.');
    var roster = qzRead_('QZ_ROUNDPLAYERS', true), key = r.rid + '|' + p.pid, inThis = false, count = 0, joinedOthers = 0, byRound = {};
    rounds.forEach(function (x) { byRound[x.rid] = x; });
    roster.forEach(function (x) {
      if (x.tcode !== t.code) return;
      if (x.rid === r.rid) { count++; if (x.pid === p.pid) inThis = true; }
      else if (x.pid === p.pid && byRound[x.rid] && byRound[x.rid].status !== 'cancelled') joinedOthers++;
    });
    if (inThis) return { ok: true, rtok: qzRtok_(r.rid, p.pid), rid: r.rid, joined: count, resumed: true };        // same player again: same seat, no extra attempt
    if (r.status !== 'open') qzFail_('ROUND_STARTED', r.status === 'running' ? 'This round has already started. Please join the next round.' : 'This round is closed.');
    if (joinedOthers >= t.c.maxRoundsPerPlayer) qzFail_('MAX_ROUNDS', 'You have already joined the maximum number of rounds (' + t.c.maxRoundsPerPlayer + ') for this tournament.');
    if (count >= r.c.maxPlayers) qzFail_('ROUND_FULL', 'This round is full.');
    qzAppend_('QZ_ROUNDPLAYERS', { key: key, rid: r.rid, tcode: t.code, pid: p.pid, joinedAt: qzNow_() });
    qzBust_('QZ_ROUNDPLAYERS');
    return { ok: true, rtok: qzRtok_(r.rid, p.pid), rid: r.rid, joined: count + 1 };
  });
}

function qzLeaveRound_(d) {
  var t = qzTour_(d.e); qzCheckPtok_(d, t.code); qzCheckRtok_(d);
  return qzLock_(function () {
    var r = qzRound_(t.code, d.rid, true);
    if (!r || r.status !== 'open') qzFail_('ROUND_STARTED', 'The round has already started. You cannot leave it now.');
    var rows = qzRead_('QZ_ROUNDPLAYERS', true), key = r.rid + '|' + String(d.pid);
    for (var i = 0; i < rows.length; i++) if (rows[i].key === key) { qzSheet_('QZ_ROUNDPLAYERS').deleteRow(rows[i]._row); break; }
    qzBust_('QZ_ROUNDPLAYERS');
    return { ok: true };
  });
}

/* ============================== playing ============================== */

function qzPerm_(rid, pid, qi, k, shuffle) {                // each player sees the options in their own order; only the server knows the mapping
  var idx = [], i;
  for (i = 0; i < k; i++) idx.push(i);
  if (!shuffle) return idx;
  var b = Utilities.computeHmacSha256Signature('PERM|' + rid + '|' + pid + '|' + qi, qzSecret_());
  for (i = k - 1; i > 0; i--) { var j = ((b[i] + 256) % 256) % (i + 1), x = idx[i]; idx[i] = idx[j]; idx[j] = x; }
  return idx;
}

/* each player also gets the QUESTIONS in their own order (same timeline, different question in each slot) so nobody can copy a neighbour */
function qzQPerm_(rid, pid, n, on) {
  var idx = [], i;
  for (i = 0; i < n; i++) idx.push(i);
  if (!on) return idx;
  var b = Utilities.computeHmacSha256Signature('QPERM|' + rid + '|' + pid, qzSecret_());
  for (i = n - 1; i > 0; i--) { var j = ((b[i % b.length] + 256) % 256 + 31 * i) % (i + 1), x = idx[i]; idx[i] = idx[j]; idx[j] = x; }
  return idx;
}
function qzQAt_(s, rid, pid, slot) { var qp = qzQPerm_(rid, pid, s.n, !!s.pp); return s.q[qp[slot]]; }

function qzAnsObj_(a) { return { c: Number(a.correct), p: Number(a.points), s: Number(a.speedMs), pos: Number(a.pos), at: Number(a.serverAt) }; }

/* all answers of a round (admin only). If a player's answer was somehow stored twice, the EARLIEST server time wins. */
function qzRoundAnswers_(rid) {
  var m = {};
  qzRead_('QZ_ANSWERS', true).forEach(function (a) {
    if (a.rid !== rid) return;
    var k = a.pid + '|' + a.qi, cur = m[k];
    if (!cur || Number(a.serverAt) < cur.at) m[k] = { c: a.correct, p: a.points, s: a.speedMs, pos: a.pos, at: Number(a.serverAt) };
  });
  return m;
}

/* one player's answers {slot: {...}}: kept in the cache (updated on every answer) so polling phones never re-read the sheet */
function qzPlayerAnswers_(rid, pid, tailRows) {
  var c = CacheService.getScriptCache(), k = 'pa:' + rid + ':' + pid, hit = c.get(k);
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  var rows = tailRows > 0 ? qzReadTail_('QZ_ANSWERS', tailRows) : qzRead_('QZ_ANSWERS', true), m = {};
  rows.forEach(function (a) {
    if (a.rid !== rid || a.pid !== pid) return;
    var cur = m[a.qi];
    if (!cur || Number(a.serverAt) < cur.at) m[a.qi] = qzAnsObj_(a);
  });
  try { c.put(k, JSON.stringify(m), 21600); } catch (e) {}
  return m;
}

function qzInRoster_(rid, pid) {
  var rows = qzRead_('QZ_ROUNDPLAYERS', false), key = rid + '|' + pid;
  for (var i = 0; i < rows.length; i++) if (rows[i].key === key) return true;
  return false;
}

function qzSlotQ_(s, rid, pid, slot, S, cy, T) {
  var q = qzQAt_(s, rid, pid, slot), perm = qzPerm_(rid, pid, slot, q.o.length, s.shuffleOptions);
  return { q: q, perm: perm, qi: slot, text: q.t, options: perm.map(function (x) { return q.o[x]; }), openAt: S + slot * cy, closeAt: S + slot * cy + T };
}

function qzPlay_(d) {
  var now = qzNow_(), t = qzTour_(d.e);
  qzCheckRtok_(d);
  var pid = String(d.pid), r = qzRound_(t.code, d.rid, false);
  if (!r) qzFail_('NOT_FOUND', 'Round not found.');
  if (!qzInRoster_(r.rid, pid)) qzFail_('NOT_IN_ROUND', 'You are not in this round. Please join a round first.');
  var p = qzFindPlayer_(t.code, pid, false);
  if (!p || p.status === 'dq') return { ok: true, phase: 'dq', now: now, message: qzDqMsg_(p) };
  var eff = qzEff_(r, now), base = { ok: true, now: now, tabDq: t.c.tabDq, round: { rid: r.rid, name: r.name, status: eff } };
  if (r.status === 'cancelled') { base.phase = 'cancelled'; return base; }
  if (eff === 'open') {
    var jc = qzJoinedCounts_(t.code, false)[r.rid] || 0;
    base.phase = 'lobby'; base.joined = jc; base.min = r.c.minPlayers; base.n = r.c.questions; base.timeSec = r.c.timeSec;
    return base;
  }
  var s = r.snap, S = r.goAt, T = s.T * 1000, cy = T + s.gap * 1000, n = s.n;
  if (r.status === 'running' && eff === 'ended') qzSettle_(t.code);
  var tail = (r.c.maxPlayers || 50) * n + 60;
  var am = qzPlayerAnswers_(r.rid, pid, eff === 'ended' ? 0 : tail);
  if (eff === 'ended') {
    var cmp = qzCompute_(t, false), mine = null, rr = null, i;
    for (i = 0; i < cmp.rounds.length; i++) if (cmp.rounds[i].rid === r.rid) rr = cmp.rounds[i];
    if (rr) for (i = 0; i < rr.rows.length; i++) if (rr.rows[i].pid === pid) mine = rr.rows[i];
    var overall = null;
    for (i = 0; i < cmp.rows.length; i++) if (cmp.rows[i].pid === pid) overall = cmp.rows[i];
    var review = [];
    for (var qi = 0; qi < n; qi++) {
      var sq = qzSlotQ_(s, r.rid, pid, qi, S, cy, T), a = am[qi];
      review.push({ qi: qi, text: sq.text, options: sq.options, pos: a ? a.pos : -1, correctPos: sq.perm.indexOf(sq.q.c), status: a ? (a.c ? 'correct' : 'wrong') : 'none', points: a ? a.p : 0 });
    }
    base.phase = 'ended';
    base.result = { points: mine ? mine.points : 0, correct: mine ? mine.correct : 0, n: n, timeMs: mine ? mine.timeMs : 0,
                    roundRank: mine ? mine.rank : null, roundSize: rr ? rr.rows.length : 0,
                    overallRank: overall ? overall.rank : null, overallPoints: overall ? overall.points : 0, overallSize: cmp.rows.length, review: review };
    return base;
  }
  base.n = n; base.timeSec = s.T; base.goAt = S;
  base.sched = { goAt: S, T: T, gap: s.gap * 1000, n: n, endAt: r.endAt, grace: QZ_GRACE_MS, prefetch: QZ_PREFETCH_MS };   // lets the phone run the timeline itself, with no polling
  var pre = function (slot) {                               // the next question may be downloaded a little early; the phone shows it only at its open time
    if (slot < 0 || slot >= n) return;
    var o = S + slot * cy;
    if (o - now <= QZ_PREFETCH_MS) { var x = qzSlotQ_(s, r.rid, pid, slot, S, cy, T); base.next = { qi: slot, text: x.text, options: x.options, openAt: x.openAt, closeAt: x.closeAt }; }
  };
  if (now < S) { base.phase = 'countdown'; base.startsIn = S - now; pre(0); return base; }
  var idx = Math.floor((now - S) / cy), within = (now - S) - idx * cy;
  if (idx >= n) { base.phase = 'gap'; base.qi = n - 1; base.last = { status: 'none', points: 0 }; base.total = 0; return base; }
  if (within < T) {
    var cq = qzSlotQ_(s, r.rid, pid, idx, S, cy, T), mineA = am[idx];
    base.phase = 'question'; base.qi = idx; base.text = cq.text; base.options = cq.options;
    base.openAt = cq.openAt; base.closeAt = cq.closeAt; base.locked = !!mineA; base.pos = mineA ? mineA.pos : null;
    return base;
  }
  var a2 = am[idx], total = 0, k2;
  for (k2 = 0; k2 <= idx; k2++) { var x2 = am[k2]; if (x2) total += x2.p; }
  base.phase = 'gap'; base.qi = idx; base.total = total;
  base.last = within < T + QZ_GRACE_MS ? { status: 'pending', points: 0 } : { status: a2 ? (a2.c ? 'correct' : 'wrong') : 'none', points: a2 ? a2.p : 0 };
  base.settleAt = S + idx * cy + T + QZ_GRACE_MS;
  base.nextOpenAt = idx + 1 < n ? S + (idx + 1) * cy : null; base.endAt = r.endAt;
  pre(idx + 1);
  return base;
}

function qzAnswer_(d) {
  var t0 = qzNow_();                                        // trusted server timestamp, taken first
  var t = qzTour_(d.e); qzCheckRtok_(d);
  if (t.status === 'finalized') qzFail_('FINALIZED', 'This tournament has ended.');
  var pid = String(d.pid), qi = Math.floor(Number(d.qi)), pos = Math.floor(Number(d.pos));
  var r = qzRound_(t.code, d.rid, false);
  if (!r) qzFail_('NOT_FOUND', 'Round not found.');
  if (r.status !== 'running' || !r.snap) qzFail_('ROUND_CLOSED', 'This round is not running.');
  if (!qzInRoster_(r.rid, pid)) qzFail_('NOT_IN_ROUND', 'You are not in this round.');
  var p = qzFindPlayer_(t.code, pid, false);
  if (!p || p.status === 'dq' || p.qualified != 1) qzFail_('DQ', 'You cannot answer in this tournament.');
  var s = r.snap, T = s.T * 1000, cy = T + s.gap * 1000;
  if (!(qi >= 0 && qi < s.n)) qzFail_('BAD_Q', 'Invalid question.');
  var open = r.goAt + qi * cy;
  if (t0 < open) qzFail_('NOT_OPEN', 'This question is not open yet.');
  if (t0 > open + T + QZ_GRACE_MS) qzFail_('TOO_LATE', 'Time is up for this question.');
  var q = qzQAt_(s, r.rid, pid, qi);                        // the question THIS player sees in this slot
  if (!(pos >= 0 && pos < q.o.length)) qzFail_('BAD_Q', 'Invalid answer option.');
  var c = CacheService.getScriptCache(), key = r.rid + '|' + pid + '|' + qi, ck = 'ans:' + key;
  if (c.get(ck)) return { ok: true, locked: true, duplicate: true, qi: qi };      // one answer per question, never changed
  c.put(ck, '1', 21600);
  var perm = qzPerm_(r.rid, pid, qi, q.o.length, s.shuffleOptions), orig = perm[pos], correct = orig === q.c ? 1 : 0;
  var speedMs = Math.max(0, Math.min(T, t0 - open)), points = 0;
  if (correct) { points = s.base; if (s.bonus) points += Math.round(s.bonusMax * (1 - speedMs / T)); }
  try {
    qzAppendFast_('QZ_ANSWERS', { key: key, rid: r.rid, tcode: t.code, pid: pid, qi: qi, qid: q.id, pos: pos, orig: orig, correct: correct, points: points, speedMs: speedMs, serverAt: t0 });
  } catch (e) { c.remove(ck); throw e; }
  var pa = qzPlayerAnswers_(r.rid, pid, (r.c.maxPlayers || 50) * s.n + 60);
  pa[qi] = { c: correct, p: points, s: speedMs, pos: pos, at: t0 };
  try { c.put('pa:' + r.rid + ':' + pid, JSON.stringify(pa), 21600); } catch (e2) {}
  try { var cn = 'cnt:' + r.rid + ':' + qi; c.put(cn, String((Number(c.get(cn)) || 0) + 1), 3600); } catch (e3) {}   // live "answered" counter for the TV (display only)
  return { ok: true, locked: true, qi: qi };
}

/* tab / app switch during a running round: automatic disqualification (the phone reports it; the server decides) */
function qzViolation_(d) {
  var t = qzTour_(d.e); qzCheckRtok_(d);
  var pid = String(d.pid), now = qzNow_();
  if (!t.c.tabDq || t.status === 'finalized') return { ok: true, dq: false };
  var r = qzRound_(t.code, d.rid, false);
  if (!r || r.status !== 'running' || !r.snap || now < r.goAt || now > r.endAt + 5000) return { ok: true, dq: false };
  if (!qzInRoster_(r.rid, pid)) return { ok: true, dq: false };
  var p0 = qzFindPlayer_(t.code, pid, false);
  if (!p0) return { ok: true, dq: false };
  if (p0.status === 'dq') return { ok: true, dq: true };
  return qzLock_(function () {
    var p = qzFindPlayer_(t.code, pid, true);
    if (!p || p.status === 'dq') return { ok: true, dq: !!p };
    p.status = 'dq'; p.dqReason = 'AUTO: left the quiz page (tab/app switch) during "' + r.name + '"'; p.dqAt = now; p.dqBy = 'system/auto';
    qzSave_('QZ_PLAYERS', p); qzBust_('QZ_PLAYERS'); qzBustCmp_(t.code);
    qzAudit_('system/auto', 'player.auto_dq', t.code, p.pid, { name: p.fullname, round: r.name, hiddenMs: qzInt_(d.ms, 0, 0, 86400000) });
    return { ok: true, dq: true };
  });
}

/* ============================== scoring + NO-TIE ranking ============================== */

function qzBustCmp_(code) { var c = CacheService.getScriptCache(); c.remove('cmp:' + code + '#n'); c.remove('cmps:' + code + '#n'); c.remove('bd:' + code); c.remove('hs:' + code); }

/* 1 points  2 correct answers  3 cumulative answering time (a missed question counts the full time limit)
   4 earliest server-recorded completion  5 Participant ID.  Rank = position in the sorted list, so two players can never share a rank. */
function qzCmp_(a, b) {
  if (b.points !== a.points) return b.points - a.points;
  if (b.correct !== a.correct) return b.correct - a.correct;
  if (a.timeMs !== b.timeMs) return a.timeMs - b.timeMs;
  if (a.completedAt !== b.completedAt) return a.completedAt - b.completedAt;
  return a.pid < b.pid ? -1 : (a.pid > b.pid ? 1 : 0);
}
function qzRankIt_(rows) { rows.sort(qzCmp_); for (var i = 0; i < rows.length; i++) rows[i].rank = i + 1; return rows; }

function qzCompute_(t, fresh) {
  var ck = 'cmp:' + t.code, cc = CacheService.getScriptCache(), busyK = 'cmpbusy:' + t.code, marked = false;
  if (!fresh) {
    var hit = qzCacheGet_(ck); if (hit) return JSON.parse(hit);
    if (cc.get(busyK)) { var st = qzCacheGet_('cmps:' + t.code); if (st) return JSON.parse(st); }     // someone is already recalculating: serve the previous board instead of stampeding the sheet
    cc.put(busyK, '1', 8); marked = true;
  }
  try { return qzComputeNow_(t, ck); } finally { if (marked) cc.remove(busyK); }
}

function qzComputeNow_(t, ck) {
  var now = qzNow_(), code = t.code, i;
  var pm = {}, adj = {}, amap = {};
  qzRead_('QZ_PLAYERS', true).forEach(function (p) { if (p.tcode === code) pm[p.pid] = p; });
  qzRead_('QZ_ADJUST', true).forEach(function (a) { if (a.tcode === code) adj[a.pid] = (adj[a.pid] || 0) + Number(a.delta); });
  qzRead_('QZ_ANSWERS', true).forEach(function (a) { if (a.tcode !== code) return; var k = a.rid + '|' + a.pid + '|' + a.qi, cur = amap[k]; if (!cur || Number(a.serverAt) < Number(cur.serverAt)) amap[k] = a; });   // earliest answer wins
  var rounds = qzRounds_(code, true), roster = qzRead_('QZ_ROUNDPLAYERS', true).filter(function (x) { return x.tcode === code; });
  var tot = {}, roundsOut = [];
  rounds.forEach(function (r) {
    var eff = qzEff_(r, now);
    if ((eff !== 'running' && eff !== 'ended') || !r.snap) return;
    var s = r.snap, T = s.T * 1000, early = r.status === 'ended' && r.endedAt < r.endAt;
    var tEff = r.status === 'ended' ? r.endedAt : (eff === 'ended' ? r.endAt : now);
    var closed = early ? qzOpenedCount_(r, tEff) : qzClosedCount_(r, tEff), rows = [];
    roster.forEach(function (x) {
      if (x.rid !== r.rid || !pm[x.pid] || pm[x.pid].status === 'dq') return;
      var o = { pid: x.pid, points: 0, correct: 0, timeMs: 0, completedAt: 0 }, qi;
      for (qi = 0; qi < closed; qi++) {
        var a = amap[r.rid + '|' + x.pid + '|' + qi];
        if (a && early && Number(a.serverAt) > Number(r.endedAt)) a = null;       // arrived after the host ended the round
        if (a) { o.points += Number(a.points); o.correct += Number(a.correct); o.timeMs += Number(a.speedMs); if (Number(a.serverAt) > o.completedAt) o.completedAt = Number(a.serverAt); }
        else o.timeMs += T;
      }
      var ref = eff === 'ended' ? tEff : now;
      var g = tot[x.pid] || (tot[x.pid] = { pid: x.pid, points: 0, correct: 0, timeMs: 0, completedAt: 0, ref: 0, rounds: 0 });
      g.points += o.points; g.correct += o.correct; g.timeMs += o.timeMs; g.rounds++;
      if (o.completedAt > g.completedAt) g.completedAt = o.completedAt;
      if (ref > g.ref) g.ref = ref;
      if (!o.completedAt) o.completedAt = ref;
      rows.push(o);
    });
    roundsOut.push({ rid: r.rid, name: r.name, status: eff, rows: qzRankIt_(rows) });
  });
  var rows = [];
  for (var pid in tot) {
    var g = tot[pid], p = pm[pid], a2 = adj[pid] || 0;
    rows.push({ pid: pid, fullname: p.fullname, username: p.username, points: g.points + a2, adjust: a2, correct: g.correct, timeMs: g.timeMs, completedAt: g.completedAt || g.ref, rounds: g.rounds });
  }
  qzRankIt_(rows);
  if (t.status === 'finalized') {                           // a finalized tournament is read from the locked snapshot, never recalculated
    var fr = [];
    qzRead_('QZ_FINAL', true).forEach(function (f) { if (f.tcode === code && Number(f.finalizedAt) === Number(t.finalizedAt)) fr.push({ pid: f.pid, fullname: f.fullname, username: f.username, points: f.points, adjust: 0, correct: f.correct, timeMs: f.timeMs, completedAt: f.completedAt, rounds: f.rounds, rank: f.rank }); });
    fr.sort(function (a, b) { return a.rank - b.rank; });
    rows = fr;
  }
  var out = { now: now, rows: rows, rounds: roundsOut };
  try { var js = JSON.stringify(out); qzCachePut_(ck, js, QZ_BOARD_TTL); qzCachePut_('cmps:' + code, js, 120); } catch (e) {}
  return out;
}

/* ============================== admin: data views ============================== */

function qzRoundView_(r, now, rosterRows, pm, cmpRound) {
  var eff = qzEff_(r, now), n = r.snap ? r.snap.n : r.c.questions, byPid = {};
  if (cmpRound) cmpRound.rows.forEach(function (x) { byPid[x.pid] = x; });
  var v = { rid: r.rid, name: r.name, seq: r.seq, status: eff, cfg: r.c, goAt: r.goAt || 0, endAt: r.endAt || 0, endedAt: r.endedAt || 0, endedBy: r.endedBy || '',
            n: n, joined: rosterRows.length, players: [], qi: -1, inQuestion: false, answered: 0 };
  var am = (r.snap && (eff === 'running' || eff === 'ended')) ? qzRoundAnswers_(r.rid) : {};
  rosterRows.forEach(function (x) {
    var p = pm[x.pid]; if (!p) return;
    var s = byPid[x.pid];
    v.players.push({ pid: p.pid, name: p.fullname, username: p.username, dq: p.status === 'dq', qualified: p.qualified == 1, joinedAt: x.joinedAt,
                     points: s ? s.points : 0, correct: s ? s.correct : 0, rank: s ? s.rank : null });
  });
  if (eff === 'running' && r.snap && now >= r.goAt) {
    var T = r.snap.T * 1000, cy = T + r.snap.gap * 1000, idx = Math.floor((now - r.goAt) / cy);
    if (idx < n) {
      v.qi = idx; v.inQuestion = ((now - r.goAt) - idx * cy) < T;
      v.players.forEach(function (p) { if (am[p.pid + '|' + idx]) v.answered++; });
    }
  }
  return v;
}

function qzAdminData_(t, full) {
  var now = qzNow_(), code = t.code, cmp = qzCompute_(t, true);
  var pm = {}, players = qzRead_('QZ_PLAYERS', true).filter(function (p) { return p.tcode === code; });
  players.forEach(function (p) { pm[p.pid] = p; });
  var roster = qzRead_('QZ_ROUNDPLAYERS', true).filter(function (x) { return x.tcode === code; });
  var cmpBy = {}; cmp.rounds.forEach(function (x) { cmpBy[x.rid] = x; });
  var rounds = qzRounds_(code, true).filter(function (r) { return r.status !== 'cancelled'; }).map(function (r) {
    return qzRoundView_(r, now, roster.filter(function (x) { return x.rid === r.rid; }), pm, cmpBy[r.rid]);
  });
  var q = 0; players.forEach(function (p) { if (p.qualified == 1) q++; });
  var out = { ok: true, now: now, t: qzTourPub_(t), cfg: qzTourCfgOut_(t), rounds: rounds, board: cmp.rows,
             counts: { registered: players.length, qualified: q, ranked: cmp.rows.length } };
  if (full) {
    var rk = {}, joined = {}; cmp.rows.forEach(function (x) { rk[x.pid] = x; });
    roster.forEach(function (x) { joined[x.pid] = (joined[x.pid] || 0) + 1; });
    out.players = players.map(function (p) {
      var s = rk[p.pid];
      return { pid: p.pid, fullname: p.fullname, username: p.username, contact: p.contact, qualified: p.qualified == 1, status: p.status, dqReason: p.dqReason || '',
               registeredAt: p.registeredAt, qualifiedAt: p.qualifiedAt || 0, registeredBy: p.registeredBy, qualifiedBy: p.qualifiedBy || '',
               rank: s ? s.rank : null, points: s ? s.points : 0, adjust: s ? s.adjust : 0, correct: s ? s.correct : 0, roundsJoined: joined[p.pid] || 0 };
    });
    out.questions = qzRead_('QZ_QUESTIONS', true).filter(function (x) { return x.tcode === code; }).map(qzQOut_);
  }
  return out;
}

function qzTGet_(d, ctx) { var t = qzTour_(d.e, true); qzSettle_(t.code); return qzAdminData_(t, true); }
function qzMonitor_(d, ctx) { var t = qzTour_(d.e, true); qzSettle_(t.code); return qzAdminData_(t, false); }

function qzPDetail_(d, ctx) {
  var t = qzTour_(d.e, true), pid = String(d.pid), p = qzFindPlayer_(t.code, pid, true);
  if (!p) qzFail_('NOT_FOUND', 'Participant not found.');
  var amap = {};
  qzRead_('QZ_ANSWERS', true).forEach(function (a) { if (a.tcode === t.code && a.pid === pid) { var k = a.rid + '|' + a.qi, cur = amap[k]; if (!cur || Number(a.serverAt) < Number(cur.serverAt)) amap[k] = a; } });
  var rounds = [];
  qzRounds_(t.code, true).forEach(function (r) {
    if (!r.snap || !qzInRosterFresh_(r.rid, pid)) return;
    var rows = [], qp = qzQPerm_(r.rid, pid, r.snap.n, !!r.snap.pp);
    qp.forEach(function (qIdx, qi) { var q = r.snap.q[qIdx], a = amap[r.rid + '|' + qi]; rows.push({ qi: qi + 1, text: q.t, status: a ? (a.correct == 1 ? 'correct' : 'wrong') : 'none', points: a ? a.points : 0, speedMs: a ? a.speedMs : null }); });
    rounds.push({ rid: r.rid, name: r.name, answers: rows });
  });
  var adj = qzRead_('QZ_ADJUST', true).filter(function (a) { return a.tcode === t.code && a.pid === pid; }).map(function (a) { return { delta: a.delta, reason: a.reason, by: a.by, at: a.at }; });
  return { ok: true, player: { pid: p.pid, fullname: p.fullname, username: p.username }, rounds: rounds, adjustments: adj };
}
function qzInRosterFresh_(rid, pid) {
  var rows = qzRead_('QZ_ROUNDPLAYERS', true), key = rid + '|' + pid;
  for (var i = 0; i < rows.length; i++) if (rows[i].key === key) return true;
  return false;
}

/* ============================== admin: participants ============================== */

function qzReason_(d) { var r = qzStr_(d.reason, 200); if (r.length < 3) qzFail_('REASON', 'Please type the reason (at least 3 characters). It is saved in the audit log.'); return r; }

function qzPlayerAct_(d, ctx, fn) {                         // shared: find the player under the lock, apply, save, audit
  var t = qzTour_(d.e, true); qzNotFinal_(t);
  return qzLock_(function () {
    var p = qzFindPlayer_(t.code, d.pid, true);
    if (!p) qzFail_('NOT_FOUND', 'Participant not found.');
    var res = fn(t, p);
    qzBust_('QZ_PLAYERS'); qzBustCmp_(t.code);
    return res || { ok: true };
  });
}

function qzPQualify_(d, ctx) {
  var reason = qzReason_(d), on = d.qualified === true || d.qualified === 'true';
  return qzPlayerAct_(d, ctx, function (t, p) {
    p.qualified = on ? 1 : 0; p.qualifiedAt = on ? qzNow_() : ''; p.qualifiedBy = on ? ctx.actor : '';
    qzSave_('QZ_PLAYERS', p);
    qzAudit_(ctx.actor, on ? 'player.qualify_override' : 'player.unqualify', t.code, p.pid, { name: p.fullname, reason: reason });
  });
}

function qzPDq_(d, ctx) {
  var reason = qzReason_(d);
  return qzPlayerAct_(d, ctx, function (t, p) {
    p.status = 'dq'; p.dqReason = reason; p.dqAt = qzNow_(); p.dqBy = ctx.actor;
    qzSave_('QZ_PLAYERS', p);
    qzAudit_(ctx.actor, 'player.disqualify', t.code, p.pid, { name: p.fullname, reason: reason });
  });
}

function qzPReinstate_(d, ctx) {
  var reason = qzReason_(d);
  return qzPlayerAct_(d, ctx, function (t, p) {
    p.status = 'active'; p.dqReason = ''; p.dqAt = ''; p.dqBy = '';
    qzSave_('QZ_PLAYERS', p);
    qzAudit_(ctx.actor, 'player.reinstate', t.code, p.pid, { name: p.fullname, reason: reason });
  });
}

function qzPAdjust_(d, ctx) {
  var reason = qzReason_(d), delta = Math.round(Number(d.delta));
  if (!isFinite(delta) || delta === 0 || Math.abs(delta) > 100000) qzFail_('INVALID', 'Enter a score change between -100000 and 100000 (not 0).');
  return qzPlayerAct_(d, ctx, function (t, p) {
    qzAppend_('QZ_ADJUST', { id: 'ADJ-' + qzRand_(6), tcode: t.code, pid: p.pid, delta: delta, reason: reason, by: ctx.actor, at: qzNow_() });
    qzAudit_(ctx.actor, 'score.adjust', t.code, p.pid, { name: p.fullname, delta: delta, reason: reason });
  });
}

/* ============================== finalize / reopen ============================== */

function qzFinalize_(d, ctx) {
  if (d.confirm !== true) qzFail_('CONFIRM', 'Please confirm to finalize.');
  return qzLock_(function () {
    var t = qzTour_(d.e, true); qzNotFinal_(t);
    var now = qzNow_(), changed = false;
    qzRounds_(t.code, true).forEach(function (r) {           // close everything safely
      if (r.status === 'running') { r.status = 'ended'; r.endedAt = Math.min(now, r.endAt); r.endedBy = 'finalize'; qzSave_('QZ_ROUNDS', r); changed = true; }
      else if (r.status === 'open') { r.status = 'cancelled'; r.endedAt = now; r.endedBy = 'finalize'; qzSave_('QZ_ROUNDS', r); changed = true; }
    });
    if (changed) qzBust_('QZ_ROUNDS');
    var cmp = qzCompute_(t, true), rows = [];
    cmp.rows.forEach(function (x) { rows.push({ tcode: t.code, finalizedAt: now, rank: x.rank, pid: x.pid, fullname: x.fullname, username: x.username, points: x.points, correct: x.correct, timeMs: x.timeMs, completedAt: x.completedAt, rounds: x.rounds }); });
    qzAppend_('QZ_FINAL', rows);
    qzBust_('QZ_FINAL');
    t.status = 'finalized'; t.finalizedAt = now; t.finalizedBy = ctx.actor;
    qzSave_('QZ_TOURNAMENTS', t); qzBust_('QZ_TOURNAMENTS'); qzBustCmp_(t.code);
    qzAudit_(ctx.actor, 'tournament.finalize', t.code, t.code, { ranked: rows.length, champion: rows.length ? rows[0].fullname : '' });
    return { ok: true, ranked: rows.length };
  });
}

function qzReopen_(d, ctx) {
  var reason = qzReason_(d);
  return qzLock_(function () {
    var t = qzTour_(d.e, true);
    if (t.status !== 'finalized') qzFail_('ROUND_STATE', 'This tournament is not finalized.');
    t.status = 'open'; t.finalizedAt = ''; t.finalizedBy = '';
    qzSave_('QZ_TOURNAMENTS', t); qzBust_('QZ_TOURNAMENTS'); qzBustCmp_(t.code);
    qzAudit_(ctx.actor, 'tournament.reopen', t.code, t.code, { reason: reason });
    return { ok: true };
  });
}

function qzAuditList_(d, ctx) {
  var code = qzCode_(d.e), lim = qzInt_(d.limit, 200, 1, 1000), out = [];
  qzRead_('QZ_AUDIT', true).forEach(function (a) { if (!code || a.tcode === code) out.push({ at: a.at, actor: a.actor, action: a.action, target: a.target, detail: a.detail }); });
  out.reverse();
  return { ok: true, rows: out.slice(0, lim) };
}

/* ============================== public leaderboard (read only) ============================== */

function qzPubName_(t, p) {
  var n = String(p.fullname || '').trim().replace(/\s+/g, ' ');
  if (t.c.maskNames) { var parts = n.split(' '); if (parts.length > 1) n = parts[0] + ' ' + parts[parts.length - 1].charAt(0).toUpperCase() + '.'; }
  return n;
}

function qzBoardPublic_(d) {
  var t = qzTour_(d.e), c = CacheService.getScriptCache(), ck = 'bd:' + t.code, hit = c.get(ck);
  if (hit) return JSON.parse(hit);
  var now = qzNow_(), cmp = qzCompute_(t, false), i;
  var rows = cmp.rows.map(function (x) {                    // never expose the Participant ID, contact number or any token
    return { k: qzSig_('K|' + x.pid).slice(0, 10), rank: x.rank, name: qzPubName_(t, x), username: t.c.showUsername ? x.username : '', points: x.points, correct: x.correct, rounds: x.rounds };
  });
  var ps = qzRead_('QZ_PLAYERS', false).filter(function (p) { return p.tcode === t.code; }), q = 0;
  ps.forEach(function (p) { if (p.qualified == 1) q++; });
  var live = { state: t.status === 'finalized' ? 'final' : 'idle' };
  if (t.status !== 'finalized') {
    var rs = qzRounds_(t.code, false), jc = qzJoinedCounts_(t.code, false), found = false;
    for (i = 0; i < rs.length && !found; i++) {
      var r = rs[i], eff = qzEff_(r, now);
      if (eff === 'running' && r.snap) {
        var cy = (r.snap.T + r.snap.gap) * 1000, qn = now < r.goAt ? 0 : Math.min(r.snap.n, Math.floor((now - r.goAt) / cy) + 1);
        live = { state: 'running', round: r.name, qn: qn, n: r.snap.n, joined: jc[r.rid] || 0 }; found = true;
      }
    }
    for (i = 0; i < rs.length && !found; i++) if (rs[i].status === 'open' && (jc[rs[i].rid] || 0) > 0) { live = { state: 'lobby', round: rs[i].name, joined: jc[rs[i].rid] }; found = true; }
  }
  var out = { ok: true, now: now, t: { code: t.code, name: t.name, title: t.c.title, location: t.location, startAt: t.startAt, endAt: t.endAt, status: t.status, finalizedAt: t.finalizedAt || 0 },
              rows: rows, live: live, counts: { registered: ps.length, qualified: q, ranked: rows.length } };
  try { c.put(ck, JSON.stringify(out), QZ_BOARD_TTL); } catch (e) {}
  return out;
}

/* ============================== TV host screen feed (read only, cached 2 s) ============================== */

function qzHostPublic_(d) {
  var t = qzTour_(d.e), c = CacheService.getScriptCache(), ck = 'hs:' + t.code, hit = c.get(ck);
  if (hit) return JSON.parse(hit);
  var now = qzNow_(), board = qzBoardPublic_(d), rs = qzRounds_(t.code, false), jc = qzJoinedCounts_(t.code, false);
  var out = { ok: true, now: now, t: board.t, counts: board.counts, top: board.rows.slice(0, 5), state: 'idle', tabDq: t.c.tabDq };
  try { var s1 = qzS1Get_(t, false); if (!s1.err) out.counts = { registered: board.counts.registered, qualified: Math.max(board.counts.qualified, s1.lines.length), ranked: board.counts.ranked }; } catch (e) {}
  var done = function () { try { c.put(ck, JSON.stringify(out), 2); } catch (e) {} return out; };
  if (t.status === 'finalized') { out.state = 'final'; out.podium = board.rows.slice(0, 3); out.top = board.rows.slice(0, 10); return done(); }
  var run = null, open = null, last = null;
  rs.forEach(function (r) {
    if (r.status === 'cancelled') return;
    var eff = qzEff_(r, now);
    if (eff === 'running' && r.snap) run = r;
    else if (eff === 'open') { if (!open || (jc[r.rid] || 0) > (jc[open.rid] || 0)) open = r; }
    else if (eff === 'ended' && r.snap) { if (!last || r.seq > last.seq) last = r; }
  });
  var roundTop = function (r) {
    var cmp = qzCompute_(t, false), rr = null, pm = {}, i;
    for (i = 0; i < cmp.rounds.length; i++) if (cmp.rounds[i].rid === r.rid) rr = cmp.rounds[i];
    qzRead_('QZ_PLAYERS', false).forEach(function (p) { if (p.tcode === t.code) pm[p.pid] = p; });
    return rr ? rr.rows.slice(0, 5).map(function (x) { return { rank: x.rank, name: pm[x.pid] ? qzPubName_(t, pm[x.pid]) : '', points: x.points, correct: x.correct }; }) : [];
  };
  if (run) {
    var s = run.snap, S = run.goAt, T = s.T * 1000, cy = T + s.gap * 1000, n = s.n;
    out.round = { name: run.name, n: n, timeSec: s.T, joined: jc[run.rid] || 0 };
    if (now < S) { out.state = 'countdown'; out.goAt = S; }
    else {
      var idx = Math.floor((now - S) / cy), within = (now - S) - idx * cy;
      if (idx >= n) { out.state = 'gap'; out.qi = n - 1; out.nextOpenAt = null; out.endAt = run.endAt; out.answered = 0; }
      else {
        out.qi = idx; out.answered = Number(c.get('cnt:' + run.rid + ':' + idx)) || 0;
        if (within < T) { out.state = 'question'; out.openAt = S + idx * cy; out.closeAt = out.openAt + T; }
        else { out.state = 'gap'; out.nextOpenAt = idx + 1 < n ? S + (idx + 1) * cy : null; out.endAt = run.endAt; }
      }
    }
    return done();
  }
  if (last && now - (last.endedAt || last.endAt) < 25000) { out.state = 'ended'; out.round = { name: last.name, n: last.snap.n }; out.roundTop = roundTop(last); return done(); }
  if (open) {
    var names = [];
    var pm2 = {}; qzRead_('QZ_PLAYERS', false).forEach(function (p) { if (p.tcode === t.code) pm2[p.pid] = p; });
    var ro = qzRead_('QZ_ROUNDPLAYERS', false).filter(function (x) { return x.rid === open.rid && pm2[x.pid] && pm2[x.pid].status !== 'dq'; });
    ro.sort(function (a, b) { return b.joinedAt - a.joinedAt; });
    ro.slice(0, 24).forEach(function (x) { names.push(qzPubName_(t, pm2[x.pid])); });
    out.state = 'lobby'; out.round = { name: open.name, n: open.c.questions, timeSec: open.c.timeSec, joined: jc[open.rid] || 0, min: open.c.minPlayers }; out.names = names;
    return done();
  }
  if (last) { out.round = { name: last.name, n: last.snap.n }; out.roundTop = roundTop(last); }
  return done();
}

/* ============================== setup helpers (run from the editor) ============================== */

/* Run this ONE time: it creates the Google Sheet that stores everything and asks for permissions. */
function qzSetup() {
  var ss = qzSS_();
  Object.keys(QZ_SCHEMA).forEach(function (n) { qzSheet_(n); });
  var first = ss.getSheetByName('Sheet1'); try { if (first && ss.getSheets().length > 1 && first.getLastRow() === 0) ss.deleteSheet(first); } catch (e) {}
  qzSecret_();
  var has = !!PropertiesService.getScriptProperties().getProperty('ADMIN_PASSCODE');
  Logger.log('Database sheet: ' + ss.getUrl());
  Logger.log(has ? 'ADMIN_PASSCODE is set. Now deploy as a Web app.' : 'NEXT: add ADMIN_PASSCODE in Project Settings > Script properties, then deploy as a Web app.');
}
