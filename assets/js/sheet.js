/* Open Fraud Labs Academy: practice spreadsheet.
   A small spreadsheet that runs in the browser, with its own formula engine (no outside library, nothing to pay for).
   window.OFLSheet.create(host, { data, rows, cols, edits, targets, lock, onChange }) returns { raw(cell), value(cell), reset(), focus() }.
   Supported: + - * / ^ & comparisons, %, cell references (A1, $A$1), ranges (A1:C9) and the functions listed in FN below. */
(function (root) {
    'use strict';

    function Err(code) { this.code = code; }
    function colName(c) { var s = ''; c++; while (c > 0) { var m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = (c - m - 1) / 26; } return s; }
    function parseRef(ref) {
        var m = /^\$?([A-Z]{1,2})\$?(\d{1,3})$/.exec(String(ref).toUpperCase()); if (!m) return null;
        var c = 0; for (var i = 0; i < m[1].length; i++) c = c * 26 + (m[1].charCodeAt(i) - 64);
        return { c: c - 1, r: +m[2] - 1 };
    }
    function fmtNum(v) { if (!isFinite(v)) return '#NUM!'; return Number.isInteger(v) ? String(v) : String(parseFloat(v.toPrecision(10))); }

    // Dates are stored as day numbers, the way Excel and Google Sheets store them.
    var DAY = 86400000, EPOCH = 25569;
    function serial(y, m, d) { return Math.round(Date.UTC(y, m - 1, d) / DAY) + EPOCH; }
    function isoSerial(t) {
        var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t); if (!m) return null;
        var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
        if (d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
        return serial(+m[1], +m[2], +m[3]);
    }
    function toDate(n) { return new Date((n - EPOCH) * DAY); }
    function pad(n, w) { n = String(n); while (n.length < (w || 2)) n = '0' + n; return n; }
    function iso(n) { var d = toDate(Math.floor(n)); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
    var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

    function tokenize(src) {
        var t = [], i = 0, n = src.length, m, rest;
        while (i < n) {
            var ch = src[i];
            if (/\s/.test(ch)) { i++; continue; }
            if (ch === '"') {
                var s = ''; i++;
                for (;;) { if (i >= n) throw new Err('#ERROR!'); if (src[i] === '"') { if (src[i + 1] === '"') { s += '"'; i += 2; continue; } break; } s += src[i++]; }
                i++; t.push({ t: 'str', v: s }); continue;
            }
            rest = src.slice(i);
            m = /^(?:\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+)/.exec(rest); if (m) { t.push({ t: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue; }
            m = /^\$?[A-Za-z]{1,2}\$?\d{1,3}(?![A-Za-z0-9_(])/.exec(rest); if (m) { t.push({ t: 'ref', v: m[0].replace(/\$/g, '').toUpperCase() }); i += m[0].length; continue; }
            m = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(rest); if (m) { t.push({ t: 'name', v: m[0].toUpperCase() }); i += m[0].length; continue; }
            m = /^(<>|<=|>=|[-+*\/^&=<>(),;:%])/.exec(rest); if (m) { t.push({ t: 'op', v: m[0] === ';' ? ',' : m[0] }); i += m[0].length; continue; }
            throw new Err('#ERROR!');
        }
        return t;
    }

    function parse(tk) {
        var p = 0;
        function peek(v) { var k = tk[p]; return !!k && k.t === 'op' && k.v === v; }
        function cmp() { var l = cat(); while (tk[p] && tk[p].t === 'op' && /^(=|<>|<|>|<=|>=)$/.test(tk[p].v)) { var o = tk[p++].v; l = { k: 'bin', o: o, a: l, b: cat() }; } return l; }
        function cat() { var l = add(); while (peek('&')) { p++; l = { k: 'bin', o: '&', a: l, b: add() }; } return l; }
        function add() { var l = mul(); while (peek('+') || peek('-')) { var o = tk[p++].v; l = { k: 'bin', o: o, a: l, b: mul() }; } return l; }
        function mul() { var l = pow(); while (peek('*') || peek('/')) { var o = tk[p++].v; l = { k: 'bin', o: o, a: l, b: pow() }; } return l; }
        function pow() { var l = un(); while (peek('^')) { p++; l = { k: 'bin', o: '^', a: l, b: un() }; } return l; }
        function un() { if (peek('-')) { p++; return { k: 'neg', a: un() }; } if (peek('+')) { p++; return un(); } return post(); }
        function post() { var a = prim(); while (peek('%')) { p++; a = { k: 'pct', a: a }; } return a; }
        function prim() {
            var k = tk[p++]; if (!k) throw new Err('#ERROR!');
            if (k.t === 'num') return { k: 'num', v: k.v };
            if (k.t === 'str') return { k: 'str', v: k.v };
            if (k.t === 'ref') { if (peek(':') && tk[p + 1] && tk[p + 1].t === 'ref') { p++; return { k: 'range', a: k.v, b: tk[p++].v }; } return { k: 'ref', v: k.v }; }
            if (k.t === 'name') {
                if (peek('(')) {
                    p++; var args = [];
                    if (!peek(')')) { for (;;) { args.push(cmp()); if (peek(',')) { p++; continue; } break; } }
                    if (!peek(')')) throw new Err('#ERROR!'); p++;
                    return { k: 'fn', n: k.v, args: args };
                }
                if (k.v === 'TRUE') return { k: 'bool', v: true };
                if (k.v === 'FALSE') return { k: 'bool', v: false };
                throw new Err('#NAME?');
            }
            if (k.t === 'op' && k.v === '(') { var e = cmp(); if (!peek(')')) throw new Err('#ERROR!'); p++; return e; }
            throw new Err('#ERROR!');
        }
        var e = cmp(); if (p < tk.length) throw new Err('#ERROR!'); return e;
    }

    function chk(v) { if (v instanceof Err) throw v; return v; }
    function sc(v) { if (Array.isArray(v)) { if (v.length === 1 && v[0].length === 1) return chk(v[0][0]); throw new Err('#VALUE!'); } return chk(v); }
    function num(v) {
        v = sc(v); if (v === null || v === '') return 0; if (typeof v === 'number') return v; if (typeof v === 'boolean') return v ? 1 : 0;
        var s = String(v).trim(); if (s !== '' && isFinite(+s)) return +s; var d = isoSerial(s); if (d !== null) return d; throw new Err('#VALUE!');
    }
    function str(v) { v = sc(v); if (v === null) return ''; if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'; if (typeof v === 'number') return fmtNum(v); return String(v); }
    function bool(v) { v = sc(v); if (typeof v === 'boolean') return v; if (v === null) return false; if (typeof v === 'number') return v !== 0; if (/^true$/i.test(v)) return true; if (/^false$/i.test(v)) return false; throw new Err('#VALUE!'); }
    function flat(v) { var out = []; if (Array.isArray(v)) v.forEach(function (r) { r.forEach(function (x) { out.push(chk(x)); }); }); else out.push(chk(v)); return out; }
    function rank(v) { return v === null ? 0 : typeof v === 'number' ? 1 : typeof v === 'string' ? 2 : 3; }
    function compare(a, b) {
        if (a === null && typeof b === 'string') a = ''; if (b === null && typeof a === 'string') b = '';
        if (a === null && typeof b === 'number') a = 0; if (b === null && typeof a === 'number') b = 0;
        if (a === null && b === null) return 0;
        var ra = rank(a), rb = rank(b); if (ra !== rb) return ra < rb ? -1 : 1;
        if (typeof a === 'string') { a = a.toLowerCase(); b = b.toLowerCase(); }
        return a < b ? -1 : a > b ? 1 : 0;
    }
    function criterion(c) {
        c = sc(c);
        if (typeof c !== 'string') return function (v) { return v !== null && compare(v, c) === 0; };
        var m = /^(>=|<=|<>|>|<|=)?([\s\S]*)$/.exec(c), op = m[1] || '=', rhs = m[2], n = rhs.trim() !== '' && isFinite(+rhs) ? +rhs : isoSerial(rhs.trim());
        if (op === '=' || op === '<>') {
            var test;
            if (n !== null) test = function (v) { return (typeof v === 'number' && v === n) || (typeof v === 'string' && v.trim() !== '' && +v === n); };
            else { var re = new RegExp('^' + rhs.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i'); test = function (v) { return re.test(v === null ? '' : (typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(v))); }; }
            return op === '=' ? test : function (v) { return !test(v); };
        }
        return function (v) {
            if (n !== null) { if (typeof v !== 'number') return false; return op === '>' ? v > n : op === '<' ? v < n : op === '>=' ? v >= n : v <= n; }
            if (typeof v !== 'string') return false; var a = v.toLowerCase(), b = rhs.toLowerCase();
            return op === '>' ? a > b : op === '<' ? a < b : op === '>=' ? a >= b : a <= b;
        };
    }
    function roundTo(x, d, mode) { var f = Math.pow(10, d), y = x * f; y = mode === 'up' ? (y < 0 ? Math.floor(y - 1e-9) : Math.ceil(y - 1e-9)) : mode === 'down' ? (y < 0 ? Math.ceil(y + 1e-9) : Math.floor(y + 1e-9)) : (y < 0 ? -Math.round(-y + 1e-9) : Math.round(y + 1e-9)); return y / f; }
    function textFmt(v, f) {
        var lf = f.toLowerCase();
        if (/[ymd]/.test(lf) && !/[0#]/.test(lf)) {
            var d = toDate(Math.floor(num(v))), mo = d.getUTCMonth();
            return lf.replace(/yyyy|yy|mmmm|mmm|mm|m|dd|d/g, function (k) {
                return k === 'yyyy' ? d.getUTCFullYear() : k === 'yy' ? pad(d.getUTCFullYear() % 100) : k === 'mmmm' ? MONTHS[mo] : k === 'mmm' ? MONTHS[mo].slice(0, 3) : k === 'mm' ? pad(mo + 1) : k === 'm' ? mo + 1 : k === 'dd' ? pad(d.getUTCDate()) : d.getUTCDate();
            });
        }
        var x = num(v), pct = /%/.test(f); if (pct) x *= 100;
        var dec = (/\.(0+)/.exec(f) || [0, ''])[1].length, s = Math.abs(roundTo(x, dec)).toFixed(dec);
        if (/,/.test(f)) { var parts = s.split('.'); parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','); s = parts.join('.'); }
        return (x < 0 && +s !== 0 ? '-' : '') + s + (pct ? '%' : '');
    }

    var FN = {}, DATEFN = { DATE: 1, DATEVALUE: 1, TODAY: 1, EDATE: 1, EOMONTH: 1 };
    function def(names, min, max, f) { names.split(' ').forEach(function (n) { FN[n] = function (args, ctx) { if (args.length < min || args.length > max) throw new Err('#N/A'); return f(args.map(function (a) { return ev(a, ctx); }), ctx); }; }); }
    function numsOf(vals) { var out = []; vals.forEach(function (v) { if (Array.isArray(v)) flat(v).forEach(function (x) { if (typeof x === 'number') out.push(x); }); else { v = chk(v); if (v !== null) out.push(num(v)); } }); return out; }
    function sum(a) { return a.reduce(function (s, x) { return s + x; }, 0); }
    def('SUM', 1, 99, function (a) { return sum(numsOf(a)); });
    def('AVERAGE', 1, 99, function (a) { var n = numsOf(a); if (!n.length) throw new Err('#DIV/0!'); return sum(n) / n.length; });
    def('MIN', 1, 99, function (a) { var n = numsOf(a); return n.length ? Math.min.apply(null, n) : 0; });
    def('MAX', 1, 99, function (a) { var n = numsOf(a); return n.length ? Math.max.apply(null, n) : 0; });
    def('MEDIAN', 1, 99, function (a) { var n = numsOf(a).sort(function (x, y) { return x - y; }); if (!n.length) throw new Err('#NUM!'); var h = n.length >> 1; return n.length % 2 ? n[h] : (n[h - 1] + n[h]) / 2; });
    def('COUNT', 1, 99, function (a) { var c = 0; a.forEach(function (v) { flat(v).forEach(function (x) { if (typeof x === 'number') c++; }); }); return c; });
    def('COUNTA', 1, 99, function (a) { var c = 0; a.forEach(function (v) { flat(v).forEach(function (x) { if (x !== null && x !== '') c++; }); }); return c; });
    def('COUNTBLANK', 1, 1, function (a) { return flat(a[0]).filter(function (x) { return x === null || x === ''; }).length; });
    def('ROUND', 1, 2, function (a) { return roundTo(num(a[0]), a.length > 1 ? num(a[1]) : 0); });
    def('ROUNDUP', 1, 2, function (a) { return roundTo(num(a[0]), a.length > 1 ? num(a[1]) : 0, 'up'); });
    def('ROUNDDOWN', 1, 2, function (a) { return roundTo(num(a[0]), a.length > 1 ? num(a[1]) : 0, 'down'); });
    def('ABS', 1, 1, function (a) { return Math.abs(num(a[0])); });
    def('INT', 1, 1, function (a) { return Math.floor(num(a[0])); });
    def('MOD', 2, 2, function (a) { var d = num(a[1]); if (!d) throw new Err('#DIV/0!'); var n = num(a[0]); return n - d * Math.floor(n / d); });
    def('SQRT', 1, 1, function (a) { var n = num(a[0]); if (n < 0) throw new Err('#NUM!'); return Math.sqrt(n); });
    def('AND', 1, 99, function (a) { var r = true; a.forEach(function (v) { flat(v).forEach(function (x) { if (x !== null && !bool(x)) r = false; }); }); return r; });
    def('OR', 1, 99, function (a) { var r = false; a.forEach(function (v) { flat(v).forEach(function (x) { if (x !== null && bool(x)) r = true; }); }); return r; });
    def('NOT', 1, 1, function (a) { return !bool(a[0]); });
    FN.IF = function (args, ctx) { if (args.length < 2 || args.length > 3) throw new Err('#N/A'); return bool(ev(args[0], ctx)) ? ev(args[1], ctx) : (args.length > 2 ? ev(args[2], ctx) : false); };
    FN.IFS = function (args, ctx) { for (var i = 0; i + 1 < args.length; i += 2) if (bool(ev(args[i], ctx))) return ev(args[i + 1], ctx); throw new Err('#N/A'); };
    FN.IFERROR = function (args, ctx) { if (args.length !== 2) throw new Err('#N/A'); try { return sc(ev(args[0], ctx)); } catch (e) { if (e instanceof Err) return ev(args[1], ctx); throw e; } };
    FN.IFNA = function (args, ctx) { if (args.length !== 2) throw new Err('#N/A'); try { return sc(ev(args[0], ctx)); } catch (e) { if (e instanceof Err && e.code === '#N/A') return ev(args[1], ctx); throw e; } };
    def('ISBLANK', 1, 1, function (a) { var v = Array.isArray(a[0]) ? a[0][0][0] : a[0]; return v === null || v === ''; });
    def('ISNUMBER', 1, 1, function (a) { var v = Array.isArray(a[0]) ? a[0][0][0] : a[0]; return typeof v === 'number'; });
    def('ISTEXT', 1, 1, function (a) { var v = Array.isArray(a[0]) ? a[0][0][0] : a[0]; return typeof v === 'string' && v !== ''; });
    function same(a, b) { if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a[0].length !== b[0].length) throw new Err('#VALUE!'); }
    function ifs(pairs) {                 // pairs: [range, criterion, range, criterion, ...] -> list of matching positions
        if (!pairs.length || pairs.length % 2) throw new Err('#N/A');
        var first = pairs[0]; if (!Array.isArray(first)) throw new Err('#VALUE!');
        var tests = []; for (var i = 0; i < pairs.length; i += 2) { same(first, pairs[i]); tests.push([pairs[i], criterion(pairs[i + 1])]); }
        var hits = [];
        for (var r = 0; r < first.length; r++) for (var c = 0; c < first[0].length; c++) if (tests.every(function (t) { return t[1](chk(t[0][r][c])); })) hits.push([r, c]);
        return hits;
    }
    function pick(range, hits) { return hits.map(function (h) { return chk(range[h[0]][h[1]]); }).filter(function (x) { return typeof x === 'number'; }); }
    def('COUNTIF', 2, 2, function (a) { return ifs(a).length; });
    def('COUNTIFS', 2, 98, function (a) { return ifs(a).length; });
    def('SUMIF', 2, 3, function (a) { var src = a.length > 2 ? a[2] : a[0]; same(a[0], src); return sum(pick(src, ifs(a.slice(0, 2)))); });
    def('SUMIFS', 3, 99, function (a) { same(a[0], a[1]); return sum(pick(a[0], ifs(a.slice(1)))); });
    def('AVERAGEIF', 2, 3, function (a) { var src = a.length > 2 ? a[2] : a[0]; same(a[0], src); var n = pick(src, ifs(a.slice(0, 2))); if (!n.length) throw new Err('#DIV/0!'); return sum(n) / n.length; });
    def('AVERAGEIFS', 3, 99, function (a) { same(a[0], a[1]); var n = pick(a[0], ifs(a.slice(1))); if (!n.length) throw new Err('#DIV/0!'); return sum(n) / n.length; });
    def('MAXIFS', 3, 99, function (a) { same(a[0], a[1]); var n = pick(a[0], ifs(a.slice(1))); return n.length ? Math.max.apply(null, n) : 0; });
    def('MINIFS', 3, 99, function (a) { same(a[0], a[1]); var n = pick(a[0], ifs(a.slice(1))); return n.length ? Math.min.apply(null, n) : 0; });
    function line(v) { if (!Array.isArray(v)) return [chk(v)]; if (v.length !== 1 && v[0].length !== 1) throw new Err('#VALUE!'); return flat(v); }
    function find(needle, list, mode) {            // mode 0 exact, 1 largest value not above, -1 smallest value not below
        needle = sc(needle); var i, best = -1;
        if (mode === 0) { for (i = 0; i < list.length; i++) if (list[i] !== null && compare(list[i], needle) === 0) return i; return -1; }
        for (i = 0; i < list.length; i++) {
            if (list[i] === null || rank(list[i]) !== rank(needle)) continue; var c = compare(list[i], needle);
            if (c === 0) return i;
            if (mode === 1 && c < 0 && (best < 0 || compare(list[i], list[best]) > 0)) best = i;
            if (mode === -1 && c > 0 && (best < 0 || compare(list[i], list[best]) < 0)) best = i;
        }
        return best;
    }
    def('MATCH', 2, 3, function (a) { var i = find(a[0], line(a[1]), a.length > 2 ? Math.sign(num(a[2])) : 1); if (i < 0) throw new Err('#N/A'); return i + 1; });
    def('INDEX', 2, 3, function (a) {
        var m = a[0]; if (!Array.isArray(m)) throw new Err('#VALUE!'); var r = num(a[1]), c = a.length > 2 ? num(a[2]) : 0;
        if (a.length < 3) { if (m.length === 1) { c = r; r = 1; } else c = 1; }
        if (r < 1 || c < 1 || r > m.length || c > m[0].length) throw new Err('#REF!'); return m[r - 1][c - 1];
    });
    def('VLOOKUP', 3, 4, function (a) {
        var m = a[1]; if (!Array.isArray(m)) throw new Err('#VALUE!'); var col = num(a[2]); if (col < 1 || col > m[0].length) throw new Err('#REF!');
        var i = find(a[0], m.map(function (r) { return chk(r[0]); }), a.length > 3 && !bool(a[3]) ? 0 : 1); if (i < 0) throw new Err('#N/A'); return m[i][col - 1];
    });
    FN.XLOOKUP = function (args, ctx) {
        if (args.length < 3 || args.length > 4) throw new Err('#N/A');
        var keys = line(ev(args[1], ctx)), out = line(ev(args[2], ctx)); if (keys.length !== out.length) throw new Err('#VALUE!');
        var i = find(ev(args[0], ctx), keys, 0); if (i >= 0) return out[i]; if (args.length > 3) return ev(args[3], ctx); throw new Err('#N/A');
    };
    def('LEN', 1, 1, function (a) { return str(a[0]).length; });
    def('TRIM', 1, 1, function (a) { return str(a[0]).replace(/ +/g, ' ').replace(/^ | $/g, ''); });
    def('CLEAN', 1, 1, function (a) { return str(a[0]).replace(/[\x00-\x1F]/g, ''); });
    def('UPPER', 1, 1, function (a) { return str(a[0]).toUpperCase(); });
    def('LOWER', 1, 1, function (a) { return str(a[0]).toLowerCase(); });
    def('PROPER', 1, 1, function (a) { return str(a[0]).toLowerCase().replace(/(^|[^a-z])([a-z])/g, function (m, p, c) { return p + c.toUpperCase(); }); });
    def('LEFT', 1, 2, function (a) { return str(a[0]).slice(0, a.length > 1 ? Math.max(0, num(a[1])) : 1); });
    def('RIGHT', 1, 2, function (a) { var s = str(a[0]), n = a.length > 1 ? Math.max(0, num(a[1])) : 1; return n ? s.slice(-n) : ''; });
    def('MID', 3, 3, function (a) { var st = num(a[1]); if (st < 1) throw new Err('#VALUE!'); return str(a[0]).substr(st - 1, Math.max(0, num(a[2]))); });
    def('CONCAT CONCATENATE', 1, 99, function (a) { return a.map(function (v) { return flat(v).map(str).join(''); }).join(''); });
    def('TEXTJOIN', 3, 99, function (a) { var skip = bool(a[1]), parts = []; a.slice(2).forEach(function (v) { flat(v).forEach(function (x) { var s = str(x); if (!(skip && s === '')) parts.push(s); }); }); return parts.join(str(a[0])); });
    def('SUBSTITUTE', 3, 3, function (a) { var f = str(a[1]); return f === '' ? str(a[0]) : str(a[0]).split(f).join(str(a[2])); });
    def('FIND', 2, 3, function (a) { var i = str(a[1]).indexOf(str(a[0]), a.length > 2 ? num(a[2]) - 1 : 0); if (i < 0) throw new Err('#VALUE!'); return i + 1; });
    def('SEARCH', 2, 3, function (a) { var i = str(a[1]).toLowerCase().indexOf(str(a[0]).toLowerCase(), a.length > 2 ? num(a[2]) - 1 : 0); if (i < 0) throw new Err('#VALUE!'); return i + 1; });
    def('EXACT', 2, 2, function (a) { return str(a[0]) === str(a[1]); });
    def('VALUE', 1, 1, function (a) { var s = str(a[0]).replace(/,/g, '').trim(); if (/%$/.test(s) && isFinite(+s.slice(0, -1))) return +s.slice(0, -1) / 100; if (s === '' || !isFinite(+s)) throw new Err('#VALUE!'); return +s; });
    def('TEXT', 2, 2, function (a) { return textFmt(a[0], str(a[1])); });
    def('DATE', 3, 3, function (a) { return serial(num(a[0]), num(a[1]), num(a[2])); });
    def('DATEVALUE', 1, 1, function (a) { var d = isoSerial(str(a[0]).trim()); if (d === null) throw new Err('#VALUE!'); return d; });
    def('TODAY', 0, 0, function () { var d = new Date(); return serial(d.getFullYear(), d.getMonth() + 1, d.getDate()); });
    def('YEAR', 1, 1, function (a) { return toDate(Math.floor(num(a[0]))).getUTCFullYear(); });
    def('MONTH', 1, 1, function (a) { return toDate(Math.floor(num(a[0]))).getUTCMonth() + 1; });
    def('DAY', 1, 1, function (a) { return toDate(Math.floor(num(a[0]))).getUTCDate(); });
    def('WEEKDAY', 1, 1, function (a) { return toDate(Math.floor(num(a[0]))).getUTCDay() + 1; });
    def('EDATE', 2, 2, function (a) { var d = toDate(Math.floor(num(a[0]))), y = d.getUTCFullYear(), m = d.getUTCMonth() + num(a[1]), last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return Math.round(Date.UTC(y, m, Math.min(d.getUTCDate(), last)) / DAY) + EPOCH; });
    def('EOMONTH', 2, 2, function (a) { var d = toDate(Math.floor(num(a[0]))); return Math.round(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + num(a[1]) + 1, 0) / DAY) + EPOCH; });

    function ev(n, ctx) {
        switch (n.k) {
            case 'num': case 'str': case 'bool': return n.v;
            case 'ref': return ctx.cell(n.v);
            case 'range': return ctx.range(n.a, n.b);
            case 'neg': return -num(ev(n.a, ctx));
            case 'pct': return num(ev(n.a, ctx)) / 100;
            case 'fn': var f = FN[n.n]; if (!f) throw new Err('#NAME?'); return f(n.args, ctx);
            case 'bin':
                var a = ev(n.a, ctx), b = ev(n.b, ctx);
                switch (n.o) {
                    case '+': return num(a) + num(b);
                    case '-': return num(a) - num(b);
                    case '*': return num(a) * num(b);
                    case '/': var d = num(b); if (d === 0) throw new Err('#DIV/0!'); return num(a) / d;
                    case '^': var r = Math.pow(num(a), num(b)); if (!isFinite(r)) throw new Err('#NUM!'); return r;
                    case '&': return str(a) + str(b);
                }
                var c = compare(sc(a), sc(b));
                return n.o === '=' ? c === 0 : n.o === '<>' ? c !== 0 : n.o === '<' ? c < 0 : n.o === '>' ? c > 0 : n.o === '<=' ? c <= 0 : c >= 0;
        }
        throw new Err('#ERROR!');
    }

    // Copy a formula to another cell the way a spreadsheet does: references move with it unless they are fixed with $.
    function shift(raw, dr, dc) {
        if (raw[0] !== '=') return raw;
        return raw.split(/("(?:[^"]|"")*")/).map(function (part, i) {
            if (i % 2) return part;
            return part.replace(/(^|[^A-Za-z0-9_$])(\$?)([A-Za-z]{1,2})(\$?)(\d{1,3})(?![A-Za-z0-9_(])/g, function (all, pre, fc, col, fr, row) {
                var p = parseRef(col + row); if (!p) return all;
                var c = fc ? p.c : p.c + dc, r = fr ? p.r : p.r + dr; if (c < 0 || r < 0 || c > 701) return pre + '#REF!';
                return pre + fc + colName(c) + fr + (r + 1);
            });
        }).join('');
    }

    function literal(s) {
        if (s === '') return { v: null };
        if (s[0] === "'") return { v: s.slice(1) };
        var t = s.trim();
        if (/^-?(?:\d+\.?\d*|\.\d+)$/.test(t)) return { v: +t };
        if (/^-?\d+\.?\d*%$/.test(t)) return { v: parseFloat(t) / 100, pct: true };
        var d = isoSerial(t); if (d !== null) return { v: d, date: true };
        if (/^true$/i.test(t)) return { v: true }; if (/^false$/i.test(t)) return { v: false };
        return { v: s };
    }
    function show(res) {
        var v = res.v;
        if (v instanceof Err) return v.code; if (v === null) return '';
        if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
        if (typeof v === 'number') return res.date ? iso(v) : res.pct ? fmtNum(parseFloat((v * 100).toPrecision(10))) + '%' : fmtNum(v);
        return String(v);
    }

    // The data model: raw text per cell, values worked out when asked for.
    function Model(o) {
        var data = o.data || [], width = 0; data.forEach(function (r) { width = Math.max(width, r.length); });
        var pa = o.pivot && parseRef(o.pivot.at), nR = Math.min(99, Math.max(o.rows || 0, data.length + 2, 8, pa ? pa.r + 10 : 0)), nC = Math.min(26, Math.max(o.cols || 0, width + 2, 6, pa ? pa.c + 3 : 0));
        var base = {}, locked = {}, edits = {}, memo = {}, busy = {};
        data.forEach(function (row, r) { row.forEach(function (v, c) { if (v === null || v === undefined || v === '') return; var k = colName(c) + (r + 1); base[k] = String(v); if (o.lock) locked[k] = true; }); });
        (o.targets || []).forEach(function (k) { delete locked[k]; });
        if (o.edits && typeof o.edits === 'object') Object.keys(o.edits).forEach(function (k) { if (parseRef(k) && !locked[k] && typeof o.edits[k] === 'string') edits[k] = o.edits[k]; });
        function raw(k) { return Object.prototype.hasOwnProperty.call(edits, k) ? edits[k] : (base[k] || ''); }
        function inside(k) { var p = parseRef(k); return p && p.r < nR && p.c < nC ? p : null; }
        var ctx = {
            cell: function (k) { if (!inside(k)) throw new Err('#REF!'); return cell(k).v; },
            range: function (a, b) {
                var p = inside(a), q = inside(b); if (!p || !q) throw new Err('#REF!');
                var out = []; for (var r = Math.min(p.r, q.r); r <= Math.max(p.r, q.r); r++) { var row = []; for (var c = Math.min(p.c, q.c); c <= Math.max(p.c, q.c); c++) row.push(cell(colName(c) + (r + 1)).v); out.push(row); }
                return out;
            }
        };
        function compute(s) {
            if (s[0] !== '=' || s.length < 2) return literal(s);
            var ast = parse(tokenize(s.slice(1))), v = sc(ev(ast, ctx)), res = { v: v === null ? 0 : v };
            if (ast.k === 'fn' && DATEFN[ast.n]) res.date = true;
            if (ast.k === 'ref') { var src = cell(ast.v); res.date = src.date; res.pct = src.pct; }
            return res;
        }
        function cell(k) {
            if (memo[k]) return memo[k]; if (busy[k]) return { v: new Err('#CYCLE!') };
            busy[k] = true; var res;
            try { res = compute(raw(k)); } catch (e) { res = { v: e instanceof Err ? e : new Err('#ERROR!') }; }
            delete busy[k]; return (memo[k] = res);
        }
        return {
            rows: nR, cols: nC, width: width, raw: raw, cell: cell, locked: function (k) { return !!locked[k]; },
            // Summarise the table that starts in A1: group by one column, then sum, count or average another.
            pivot: function (rc, vc, agg) {
                var groups = {}, order = [], total = { s: 0, n: 0 };
                for (var r = 1; r < nR; r++) {
                    var g = cell(colName(rc) + (r + 1)).v;
                    if (g === null || g === '' || g instanceof Err) { if (r > 1 && cell(colName(rc) + r).v === null) break; continue; }
                    var key = typeof g === 'number' ? fmtNum(g) : String(g);
                    var v = vc == null ? 1 : cell(colName(vc) + (r + 1)).v, num = typeof v === 'number' ? v : (agg === 'count' && v !== null && v !== '' ? 1 : null);
                    if (!groups[key]) { groups[key] = { s: 0, n: 0, label: g }; order.push(key); }
                    if (agg === 'count') { if (vc == null || (v !== null && v !== '')) { groups[key].n++; total.n++; } }
                    else if (num !== null) { groups[key].s += num; groups[key].n++; total.s += num; total.n++; }
                }
                order.sort(function (a, b) { return compare(groups[a].label, groups[b].label); });
                function out(x) { return agg === 'count' ? x.n : agg === 'average' ? (x.n ? x.s / x.n : 0) : x.s; }
                return { rows: order.map(function (k) { return [groups[k].label, out(groups[k])]; }), total: out(total) };
            },
            set: function (k, s) { if (locked[k]) return false; if (s === (base[k] || '')) delete edits[k]; else edits[k] = s; memo = {}; return true; },
            reset: function () { edits = {}; memo = {}; }, edits: function () { return edits; },
            value: function (k) { var v = cell(k).v; return v instanceof Err ? v.code : v; }, text: function (k) { return show(cell(k)); }
        };
    }

    var CSS = '.sh{margin-top:.9rem}.sh-bar{display:grid;grid-template-columns:64px minmax(0,1fr) auto auto;gap:.5rem;align-items:center;margin-bottom:.5rem}' +
        '.sh-name{font-weight:700;text-align:center;background:#EEF2F9;border-radius:8px;padding:.55rem .3rem;color:#0B1F3A}' +
        '.sh-in{font:inherit;font-family:"IBM Plex Mono",ui-monospace,Menlo,monospace;font-size:.92rem;padding:.55rem .7rem;border:1.5px solid #CBD5E1;border-radius:8px;width:100%;min-width:0;background:#fff}' +
        '.sh-fill{font:inherit;font-size:.85rem;font-weight:600;padding:.55rem .8rem;border:1.5px solid #CBD5E1;border-radius:8px;background:#fff;color:#0B1F3A;cursor:pointer;white-space:nowrap}.sh-fill:hover{border-color:#1D4ED8}.sh-fill:disabled{opacity:.45;cursor:default}' +
        '.sh-piv{display:flex;flex-wrap:wrap;gap:.6rem;align-items:flex-end;background:#F8FAFC;border:1.5px solid #CBD5E1;border-radius:10px;padding:.7rem .8rem;margin-bottom:.5rem}.sh-piv label{display:grid;gap:.2rem;font-size:.8rem;font-weight:600;color:#475569}.sh-piv select{font:inherit;font-size:.88rem;padding:.4rem .5rem;border:1.5px solid #CBD5E1;border-radius:8px;background:#fff;min-width:130px}.sh-piv p{flex-basis:100%;margin:0;font-size:.8rem;color:#475569}' +
        '@media(max-width:560px){.sh-bar{grid-template-columns:repeat(4,minmax(0,1fr))}.sh-name{grid-column:1}.sh-in{grid-column:2/-1}.sh-bar .sh-fill{grid-column:span 2}.sh-bar .sh-fill:only-of-type{grid-column:1/-1}}' +
        '.sh-in:focus{outline:2px solid #1D4ED8;outline-offset:1px}.sh-in:disabled{background:#F3F5F9;color:#475569}' +
        '.sh-scroll{overflow:auto;max-height:440px;border:1.5px solid #CBD5E1;border-radius:10px;background:#fff}' +
        '.sh-grid{border-collapse:separate;border-spacing:0;font-size:.9rem;min-width:100%}' +
        '.sh-grid th{position:sticky;background:#F1F5F9;color:#475569;font-weight:600;font-size:.78rem;text-align:center;border-right:1px solid #E2E8F0;border-bottom:1px solid #E2E8F0;padding:.3rem .4rem;z-index:1}' +
        '.sh-grid thead th{top:0;z-index:2;min-width:96px}.sh-grid tbody th{left:0;min-width:34px}.sh-grid thead th:first-child{left:0;z-index:3;min-width:34px}' +
        '.sh-grid td{border-right:1px solid #E2E8F0;border-bottom:1px solid #E2E8F0;padding:.38rem .5rem;height:34px;white-space:nowrap;max-width:220px;overflow:hidden;text-overflow:ellipsis;cursor:cell;color:#0B1F3A}' +
        '.sh-grid td.is-num{text-align:right;font-variant-numeric:tabular-nums}.sh-grid td.is-err{color:#B42318;font-weight:600}' +
        '.sh-grid td.is-lock{background:#F8FAFC}.sh-grid td.is-head{font-weight:700}' +
        '.sh-grid td.is-target{background:#EFF6FF;box-shadow:inset 0 0 0 1.5px #93C5FD}' +
        '.sh-grid td.is-sel{box-shadow:inset 0 0 0 2px #1D4ED8}.sh-grid td:focus{outline:none}' +
        '.sh-help{font-size:.84rem;color:#475569;margin:.5rem 0 0}.sh-help summary{cursor:pointer;color:#1D4ED8;font-weight:600}.sh-help code{font-size:.82rem}';
    function style() { if (document.getElementById('ofl-sheet-css')) return; var s = document.createElement('style'); s.id = 'ofl-sheet-css'; s.textContent = CSS; document.head.appendChild(s); }

    function create(host, o) {
        style(); o = o || {};
        var m = Model(o), targets = {}, cells = {}, sel = 'A1', before = null;
        (o.targets || []).forEach(function (k) { targets[k] = true; });
        function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
        host.textContent = '';
        var wrap = h('div', 'sh'), bar = h('div', 'sh-bar'), name = h('div', 'sh-name', sel), input = h('input', 'sh-in');
        input.type = 'text'; input.setAttribute('aria-label', 'Contents of the selected cell'); input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute('autocapitalize', 'off'); input.setAttribute('autocorrect', 'off');
        var fill = h('button', 'sh-fill', 'Fill down \u2193'); fill.type = 'button'; fill.title = 'Copy this cell to the cell below. References move down one row unless they are fixed with $.';
        bar.append(name, input, fill);
        var piv = null, pivBtn = null;
        if (o.pivot) {
            var heads = []; for (var hc = 0; hc < m.width; hc++) { var hv = m.text(colName(hc) + '1'); if (!hv) break; heads.push([hc, hv]); }
            pivBtn = h('button', 'sh-fill', 'Pivot table'); pivBtn.type = 'button'; pivBtn.setAttribute('aria-expanded', 'false');
            bar.appendChild(pivBtn);
            piv = h('div', 'sh-piv'); piv.hidden = true;
            function pick(label, opts, first) { var l = h('label', '', label), sl = h('select'); if (first) { var f0 = h('option', '', first); f0.value = ''; sl.appendChild(f0); } opts.forEach(function (x) { var op = h('option', '', x[1]); op.value = String(x[0]); sl.appendChild(op); }); l.appendChild(sl); piv.appendChild(l); return sl; }
            var pRows = pick('Rows', heads), pVals = pick('Values', heads, '(count rows)'), pAgg = pick('Summarise by', [['sum', 'Sum'], ['count', 'Count'], ['average', 'Average']]);
            if (heads.length > 1) pVals.value = String(heads[heads.length - 1][0]);
            var pGo = h('button', 'sh-fill', 'Create'); pGo.type = 'button'; piv.appendChild(pGo);
            piv.appendChild(h('p', '', 'The pivot table is placed with its top-left corner at ' + o.pivot.at + '. Creating it again replaces it.'));
            pivBtn.addEventListener('click', function () { piv.hidden = !piv.hidden; pivBtn.setAttribute('aria-expanded', String(!piv.hidden)); });
            pGo.addEventListener('click', function () {
                var at = parseRef(o.pivot.at), rc = +pRows.value, vc = pVals.value === '' ? null : +pVals.value, agg = pAgg.value;
                if (vc === null && agg !== 'count') { agg = 'count'; pAgg.value = 'count'; }
                var res = m.pivot(rc, vc, agg), aggName = { sum: 'Sum', count: 'Count', average: 'Average' }[agg];
                for (var rr = at.r; rr < m.rows; rr++) for (var cc = at.c; cc < Math.min(m.cols, at.c + 2); cc++) { var kk = colName(cc) + (rr + 1); if (!m.locked(kk)) m.set(kk, ''); }
                function put(r2, c2, v) { var kk = colName(at.c + c2) + (at.r + r2 + 1); if (at.r + r2 < m.rows && at.c + c2 < m.cols && !m.locked(kk)) var t = String(v); m.set(kk, typeof v === 'number' ? fmtNum(v) : (typeof literal(t).v === 'string' && t[0] !== '=' && t[0] !== "'" ? t : "'" + t)); }
                put(0, 0, m.text(colName(rc) + '1')); put(0, 1, vc === null ? 'Count of rows' : aggName + ' of ' + m.text(colName(vc) + '1'));
                res.rows.forEach(function (row, i) { put(i + 1, 0, row[0]); put(i + 1, 1, row[1]); });
                put(res.rows.length + 1, 0, 'Grand total'); put(res.rows.length + 1, 1, res.total);
                if (o.onChange) o.onChange(m.edits()); select(o.pivot.at, false);
            });
        }
        var scroll = h('div', 'sh-scroll'), table = h('table', 'sh-grid'); table.setAttribute('role', 'grid'); table.setAttribute('aria-label', 'Practice spreadsheet');
        var thead = h('thead'), hr = h('tr'); hr.appendChild(h('th', '', ''));
        for (var c = 0; c < m.cols; c++) hr.appendChild(h('th', '', colName(c)));
        thead.appendChild(hr); table.appendChild(thead);
        var tbody = h('tbody');
        for (var r = 0; r < m.rows; r++) {
            var tr = h('tr'); tr.appendChild(h('th', '', String(r + 1)));
            for (c = 0; c < m.cols; c++) { var k = colName(c) + (r + 1), td = h('td'); td.dataset.k = k; td.tabIndex = -1; td.setAttribute('role', 'gridcell'); cells[k] = td; tr.appendChild(td); }
            tbody.appendChild(tr);
        }
        table.appendChild(tbody); scroll.appendChild(table);
        var help = h('details', 'sh-help'); help.appendChild(h('summary', '', 'How to use the sheet'));
        var hp = h('p', '', 'Select a cell, type a value or a formula in the box above and press Enter. A formula starts with =, for example =SUM(C2:C7). While you are typing a formula, click a cell to add it to the formula. Fill down copies the selected cell to the cell below, moving its references down one row unless they are fixed with $, as in $B$7. Blue cells are where your answers go. Grey cells hold the data and cannot be changed. Functions you can use include SUM, AVERAGE, COUNT, COUNTA, MIN, MAX, ROUND, IF, IFERROR, AND, OR, SUMIF, SUMIFS, COUNTIF, COUNTIFS, AVERAGEIFS, VLOOKUP, XLOOKUP, INDEX, MATCH, TRIM, UPPER, LOWER, PROPER, LEFT, RIGHT, MID, LEN, SUBSTITUTE, VALUE, TEXT, DATE, YEAR and MONTH.');
        help.appendChild(hp);
        wrap.append(bar); if (piv) wrap.appendChild(piv); wrap.append(scroll, help); host.appendChild(wrap);
        if (o.pivot) hp.textContent += ' Pivot table summarises the table: choose the column to group by in Rows, the column to add up in Values, and how to summarise it, then press Create.';

        function paint() {
            Object.keys(cells).forEach(function (k) {
                var td = cells[k], res = m.cell(k), v = res.v, text = show(res);
                if (td.textContent !== text) td.textContent = text;
                td.className = (typeof v === 'number' ? 'is-num ' : '') + (v instanceof Err ? 'is-err ' : '') + (m.locked(k) ? 'is-lock ' : '') + (targets[k] ? 'is-target ' : '') + (k === sel ? 'is-sel ' : '') + (o.header !== false && /^[A-Z]+1$/.test(k) && m.locked(k) ? 'is-head' : '');
                td.title = text.length > 24 ? text : '';
                td.setAttribute('aria-label', k + (text ? ': ' + text : ', empty') + (m.locked(k) ? ', data' : targets[k] ? ', answer cell' : ''));
            });
        }
        function select(k, focusCell) {
            if (!cells[k]) return; if (cells[sel]) cells[sel].tabIndex = -1;
            sel = k; cells[k].tabIndex = 0; name.textContent = k; input.value = m.raw(k); input.disabled = m.locked(k); before = null; paint();
            var below = step(k, 1, 0); fill.disabled = m.locked(k) || below === k || m.locked(below);
            if (focusCell) cells[k].focus({ preventScroll: false });
        }
        function step(k, dr, dc) { var p = parseRef(k), r = Math.min(m.rows - 1, Math.max(0, p.r + dr)), c = Math.min(m.cols - 1, Math.max(0, p.c + dc)); return colName(c) + (r + 1); }
        function commit() { if (m.locked(sel)) return; var v = input.value; if (v !== m.raw(sel)) { m.set(sel, v); if (o.onChange) o.onChange(m.edits()); } before = null; paint(); }
        function editing() { return document.activeElement === input && before !== null; }

        tbody.addEventListener('mousedown', function (e) {
            var td = e.target.closest('td'); if (!td) return; var k = td.dataset.k;
            if (editing() && input.value[0] === '=' && k !== sel) {                 // add the clicked cell to the formula being typed
                e.preventDefault(); var a = input.selectionStart, b = input.selectionEnd;
                input.value = input.value.slice(0, a) + k + input.value.slice(b); input.setSelectionRange(a + k.length, a + k.length); return;
            }
            if (document.activeElement === input) commit();
            e.preventDefault(); select(k, true);
        });
        tbody.addEventListener('dblclick', function (e) { var td = e.target.closest('td'); if (td && !m.locked(td.dataset.k)) { before = m.raw(sel); input.focus(); } });
        tbody.addEventListener('keydown', function (e) {
            var td = e.target.closest('td'); if (!td) return; var mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
            if (mv) { e.preventDefault(); select(step(sel, mv[0], mv[1]), true); return; }
            if (e.key === 'Tab') { var nx = step(sel, 0, e.shiftKey ? -1 : 1); if (nx !== sel) { e.preventDefault(); select(nx, true); } return; }
            if (m.locked(sel)) return;
            if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); before = m.raw(sel); input.focus(); input.setSelectionRange(input.value.length, input.value.length); return; }
            if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); input.value = ''; commit(); return; }
            if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); before = m.raw(sel); input.value = e.key; input.focus(); input.setSelectionRange(1, 1); }
        });
        input.addEventListener('focus', function () { if (before === null) before = m.raw(sel); });
        input.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') { e.preventDefault(); commit(); select(step(sel, 1, 0), true); }
            else if (e.key === 'Tab') { e.preventDefault(); commit(); select(step(sel, 0, e.shiftKey ? -1 : 1), true); }
            else if (e.key === 'Escape') { e.preventDefault(); input.value = before === null ? m.raw(sel) : before; before = null; cells[sel].focus(); }
        });
        input.addEventListener('blur', function () { if (before !== null) commit(); });
        fill.addEventListener('mousedown', function (e) { e.preventDefault(); });
        fill.addEventListener('click', function () {
            if (document.activeElement === input) commit();
            var src = m.raw(sel), below = step(sel, 1, 0); if (src === '' || below === sel || m.locked(below)) return;
            m.set(below, shift(src, 1, 0)); if (o.onChange) o.onChange(m.edits()); select(below, true);
        });

        var first = (o.targets || [])[0]; select(first && cells[first] ? first : 'A1', false);
        return {
            raw: m.raw, value: m.value, text: m.text,
            reset: function () { m.reset(); if (o.onChange) o.onChange(m.edits()); select(sel, false); },
            focus: function () { cells[sel].focus(); }
        };
    }

    var api = { create: create, model: Model, colName: colName, shift: shift };
    if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.OFLSheet = api;
})(typeof window !== 'undefined' ? window : this);
