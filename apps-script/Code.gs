/**
 * Bliss Tours & Travels daybook – stores the app's entries in this Google Sheet,
 * so everyone using the app sees and edits the same records.
 *
 * Setup (once) – see README.md, "Sharing entries through a Google Sheet":
 *  1. Create a Google Sheet (keep its sharing Restricted), then Extensions → Apps Script.
 *     Replace the code with this file and Save.
 *  2. Project Settings (gear) → Script Properties → add
 *       STAFF_PINS   one entry per person, "Name:PIN" separated by commas,
 *                    e.g.  Jijesh:482913, Anu:775120
 *     The name is written in the "Entered by" column. Remove someone by deleting their entry.
 *  3. Deploy → New deployment → type "Web app". Execute as: Me. Who has access: Anyone.
 *     Authorise it, copy the Web app URL (ends in /exec) and paste it in the app:
 *     Settings → Google Sheet.
 *
 * The data is only sent to someone who gives a valid PIN. The PINs are never in the app's code.
 * Tabs "Entries" and "Lists" are created on first use. Rows can also be typed or corrected
 * by hand in the sheet: the app picks them up on its next refresh.
 */

const TAB = 'Entries';
const LIST_TAB = 'Lists';
const MAX_BAD_PINS = 10;   // wrong PINs allowed per 10 minutes, for everyone together

// field, heading, kind (text | date | amount | int | margin)
const COLS = [
  ['id', 'ID', 'text'],
  ['date', 'Date', 'date'],
  ['service', 'Service', 'text'],
  ['pnr', 'PNR', 'text'],
  ['pax', 'Pax name', 'text'],
  ['paxCount', 'No. pax', 'int'],
  ['sector', 'Sector', 'text'],
  ['travelDate', 'Date of travel', 'date'],
  ['ticketNo', 'Ticket number', 'text'],
  ['airline', 'Airline', 'text'],
  ['netToPay', 'Net to pay', 'amount'],
  ['supplier', 'Net to pay supplier', 'text'],
  ['netFromCustomer', 'Net from customer', 'amount'],
  ['margin', 'Margin', 'margin'],
  ['receiptDate', 'Date of receipt', 'date'],
  ['receiptMode', 'Mode of receipt', 'text'],
  ['reference', 'Reference', 'text'],
  ['payAmount', 'Payment amount', 'amount'],
  ['payTo', 'To whom the payment was made', 'text'],
  ['payMode', 'Mode of payment', 'text'],
  ['payDetails', 'Details of payment', 'text'],
  ['by', 'Entered by', 'text'],
  ['updated', 'Updated at', 'text']
];
const LIST_COLS = [['suppliers', 'Suppliers'], ['expenses', 'Expense heads'], ['services', 'Services']];
const DEFAULT_LISTS = { suppliers: ['Supplier 1', 'Supplier 2', 'Supplier 3'], expenses: ['Electricity', 'Internet'], services: ['Airline ticket', 'Rail'] };

function ss() { return SpreadsheetApp.getActiveSpreadsheet(); }
function tz() { return ss().getSpreadsheetTimeZone(); }
function clean(v) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, 300); }
function key(h) { return String(h).toLowerCase().replace(/[^a-z0-9]/g, ''); }
function colLetter(n) { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }

// ---- who is asking ----
function whoIs(pin) {
  pin = String(pin || '').trim();
  if (!pin) return null;
  const list = String(PropertiesService.getScriptProperties().getProperty('STAFF_PINS') || '').split(/[,;\n]/);
  for (let i = 0; i < list.length; i++) {
    const a = list[i], k = a.lastIndexOf(':');
    if (k < 1) continue;
    const p = a.slice(k + 1).trim();
    if (p && p === pin) return { name: clean(a.slice(0, k)) || 'Staff' };
  }
  return null;
}
function pinsSet() { return String(PropertiesService.getScriptProperties().getProperty('STAFF_PINS') || '').indexOf(':') > 0; }

// ---- the Entries tab ----
function entriesSheet() {
  let sh = ss().getSheetByName(TAB);
  if (!sh) {
    sh = ss().insertSheet(TAB, 0);
    sh.getRange(1, 1, 1, COLS.length).setValues([COLS.map(c => c[1])]).setFontWeight('bold').setBackground('#eef2ff');
    sh.setFrozenRows(1);
    COLS.forEach((c, i) => {
      const r = sh.getRange(2, i + 1, sh.getMaxRows() - 1, 1);
      if (c[2] === 'date') r.setNumberFormat('dd-mm-yyyy');
      else if (c[2] === 'amount' || c[2] === 'margin') r.setNumberFormat('#,##0.##');
      else if (c[2] === 'int') r.setNumberFormat('0');
      else r.setNumberFormat('@');   // keeps PNRs and ticket numbers such as 098… exactly as typed
    });
    sh.hideColumns(1);
  }
  return sh;
}

// Column number (1-based) of each field, found by heading, adding any missing heading at the end.
function columns(sh) {
  const width = Math.max(1, sh.getLastColumn());
  const head = sh.getRange(1, 1, 1, width).getValues()[0].map(key);
  const at = {};
  let next = width + 1;
  COLS.forEach(c => {
    let i = head.indexOf(key(c[1]));
    if (i < 0) { sh.getRange(1, next).setValue(c[1]).setFontWeight('bold'); i = next - 1; next++; }
    at[c[0]] = i + 1;
  });
  at.width = next - 1;
  return at;
}

function isDate(v) { return Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime()); }

function ymd(v) {
  if (isDate(v)) return Utilities.formatDate(v, tz(), 'yyyy-MM-dd');
  const s = String(v || '').trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  m = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/.exec(s);   // dd-mm-yyyy typed by hand
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  return '';
}

function rowToEntry(row, at) {
  const e = {};
  COLS.forEach(c => {
    const v = row[at[c[0]] - 1];
    if (c[2] === 'date') e[c[0]] = ymd(v);
    else if (c[2] === 'amount' || c[2] === 'int' || c[2] === 'margin') e[c[0]] = (v === '' || v == null || isNaN(Number(v))) ? '' : String(Number(v));
    else e[c[0]] = isDate(v) ? Utilities.formatDate(v, tz(), 'yyyy-MM-dd') : clean(v);
  });
  return e;
}

// Writes one entry into row r (1-based), keeping any extra columns people added by hand.
function writeRow(sh, at, r, e, who, stamp) {
  const cur = sh.getRange(r, 1, 1, at.width).getValues()[0];
  COLS.forEach(c => {
    const i = at[c[0]] - 1;
    if (c[0] === 'margin') return;
    if (c[0] === 'by') { cur[i] = who; return; }
    if (c[0] === 'updated') { cur[i] = stamp; return; }
    const v = clean(e[c[0]]);
    if (c[2] === 'date') cur[i] = /^\d{4}-\d\d-\d\d$/.test(v) ? Utilities.parseDate(v, tz(), 'yyyy-MM-dd') : '';
    else if (c[2] === 'amount' || c[2] === 'int') cur[i] = v === '' || isNaN(Number(v)) ? '' : Number(v);
    else cur[i] = v;
  });
  const K = colLetter(at.netToPay) + r, M = colLetter(at.netFromCustomer) + r;
  cur[at.margin - 1] = '=IF(AND(' + K + '="",' + M + '=""),"",N(' + M + ')-N(' + K + '))';
  const range = sh.getRange(r, 1, 1, at.width);
  const fmt = range.getNumberFormats()[0];
  COLS.forEach(c => {
    fmt[at[c[0]] - 1] = c[2] === 'date' ? 'dd-mm-yyyy' : c[2] === 'amount' || c[2] === 'margin' ? '#,##0.##' : c[2] === 'int' ? '0' : '@';
  });
  range.setNumberFormats([fmt]).setValues([cur]);
}

function newId() { return 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

// All entries; rows typed by hand without an ID are given one.
function readAll(sh, at) {
  const last = sh.getLastRow();
  if (last < 2) return [];
  const rows = sh.getRange(2, 1, last - 1, at.width).getValues();
  const out = [];
  rows.forEach((row, i) => {
    const e = rowToEntry(row, at);
    const used = COLS.some(c => c[0] !== 'id' && c[0] !== 'margin' && e[c[0]] !== '');
    if (!used) return;
    if (!e.id) { e.id = newId(); sh.getRange(i + 2, at.id).setValue(e.id); }
    e.row = i + 2;
    out.push(e);
  });
  return out;
}

// ---- the Lists tab ----
function readLists() {
  const sh = ss().getSheetByName(LIST_TAB);
  if (!sh || sh.getLastRow() < 2) return DEFAULT_LISTS;
  const vals = sh.getRange(1, 1, sh.getLastRow(), LIST_COLS.length).getValues();
  const out = {};
  LIST_COLS.forEach((c, j) => {
    out[c[0]] = vals.slice(1).map(r => clean(r[j])).filter(v => v && v !== 'Others');
    if (!out[c[0]].length) out[c[0]] = DEFAULT_LISTS[c[0]];
  });
  return out;
}
function writeLists(lists) {
  let sh = ss().getSheetByName(LIST_TAB);
  if (!sh) sh = ss().insertSheet(LIST_TAB);
  sh.clearContents();
  const cols = LIST_COLS.map(c => (Array.isArray(lists[c[0]]) ? lists[c[0]] : []).map(clean).filter(v => v && v !== 'Others').slice(0, 200));
  const h = Math.max.apply(null, cols.map(c => c.length));
  const grid = [LIST_COLS.map(c => c[1])];
  for (let r = 0; r < h; r++) grid.push(cols.map(c => c[r] || ''));
  sh.getRange(1, 1, grid.length, LIST_COLS.length).setNumberFormat('@').setValues(grid);
  sh.getRange(1, 1, 1, LIST_COLS.length).setFontWeight('bold');
}

function snapshot(sh, at) {
  return { entries: readAll(sh, at).map(e => { delete e.row; return e; }), lists: readLists() };
}

// ---- web app ----
function doGet() {
  return out({ ok: true, app: 'bliss-daybook', pins: pinsSet() ? 'set' : 'missing: add STAFF_PINS in Script Properties' });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false, error: 'bad_request' }); }
  if (!pinsSet()) return out({ ok: false, error: 'no_pins' });
  const cache = CacheService.getScriptCache();
  const bad = Number(cache.get('badPins') || 0);
  if (bad >= MAX_BAD_PINS) return out({ ok: false, error: 'locked' });
  const who = whoIs(req.pin);
  if (!who) { cache.put('badPins', String(bad + 1), 600); return out({ ok: false, error: 'bad_pin' }); }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return out({ ok: false, error: 'busy' });
  try {
    const sh = entriesSheet(), at = columns(sh);
    const stamp = new Date().toISOString();
    const res = { ok: true, who: who.name };
    switch (req.action) {
      case 'list':
        break;
      case 'save': {
        const en = req.entry || {};
        if (!/^\d{4}-\d\d-\d\d$/.test(String(en.date || ''))) return out({ ok: false, error: 'bad_entry' });
        const all = readAll(sh, at);
        const found = en.id ? all.find(x => x.id === en.id) : null;
        if (found) {
          if (req.base && found.updated && req.base !== found.updated) return out({ ok: false, error: 'changed' });
          writeRow(sh, at, found.row, en, who.name, stamp);
        } else {
          en.id = clean(en.id) || newId();
          const r = Math.max(sh.getLastRow(), 1) + 1;
          writeRow(sh, at, r, en, who.name, stamp);
          sh.getRange(r, at.id).setValue(en.id);
        }
        res.id = en.id;
        break;
      }
      case 'delete': {
        const found = readAll(sh, at).find(x => x.id === req.id);
        if (found) {
          if (req.base && found.updated && req.base !== found.updated) return out({ ok: false, error: 'changed' });
          sh.deleteRow(found.row);
        }
        break;
      }
      case 'import': {
        const have = {};
        readAll(sh, at).forEach(x => have[x.id] = true);
        let added = 0;
        (Array.isArray(req.entries) ? req.entries : []).slice(0, 5000).forEach(en => {
          if (!en || !/^\d{4}-\d\d-\d\d$/.test(String(en.date || ''))) return;
          en.id = clean(en.id) || newId();
          if (have[en.id]) return;
          const r = Math.max(sh.getLastRow(), 1) + 1;
          writeRow(sh, at, r, en, who.name, stamp);
          sh.getRange(r, at.id).setValue(en.id);
          have[en.id] = true; added++;
        });
        res.added = added;
        break;
      }
      case 'lists':
        writeLists(req.lists || {});
        break;
      default:
        return out({ ok: false, error: 'bad_request' });
    }
    SpreadsheetApp.flush();
    const snap = snapshot(sh, at);
    res.entries = snap.entries;
    res.lists = snap.lists;
    return out(res);
  } finally {
    lock.releaseLock();
  }
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
