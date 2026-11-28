/* Open Fraud Labs Academy: SQL practice.
   Runs real SQL (SQLite, via sql.js) in the learner's browser. Nothing is sent to a server, and the
   practice database is rebuilt from the lesson's setup script on every run, so a learner cannot break it.
   practice = { type: 'sql', title, prompt, hint, why,
                setup: 'CREATE TABLE ...; INSERT ...;',     the practice database
                show: ['orders', 'customers'],             tables to preview (default: every table)
                starter: 'SELECT ...',                      text in the editor at the start
                solution: 'SELECT ...',                     a correct query; results are compared with it
                ordered: false }                            true when the row order must match too */
(function () {
    'use strict';
    var BASE = '/assets/vendor/sqljs-1.10.3/', loading = null;

    function load() {
        if (loading) return loading;
        loading = new Promise(function (resolve, reject) {
            function go() { window.initSqlJs({ locateFile: function (f) { return BASE + f; } }).then(resolve, function (e) { loading = null; reject(e); }); }
            if (window.initSqlJs) return go();
            var s = document.createElement('script'); s.src = BASE + 'sql-wasm.js'; s.onload = go;
            s.onerror = function () { loading = null; reject(new Error('The SQL engine could not be loaded. Check your connection and try again.')); };
            document.head.appendChild(s);
        });
        return loading;
    }

    function fresh(SQL, setup) { var db = new SQL.Database(); if (setup) db.exec(setup); return db; }
    function run(SQL, setup, query) {
        var db = fresh(SQL, setup);
        try {
            var res = db.exec(query);
            return res.length ? res[res.length - 1] : { columns: [], values: [] };
        } finally { db.close(); }
    }
    function cellKey(v) {
        if (v === null || v === undefined) return '∅';
        if (typeof v === 'number') return String(Math.round(v * 10000) / 10000);
        return String(v);
    }
    function compare(got, want, ordered) {
        if (got.columns.length !== want.columns.length)
            return 'Your query returns ' + got.columns.length + ' column' + (got.columns.length === 1 ? '' : 's') + '. The question needs ' + want.columns.length + '.';
        if (got.values.length !== want.values.length)
            return 'Your query returns ' + got.values.length + ' row' + (got.values.length === 1 ? '' : 's') + '. The question needs ' + want.values.length + '. Check your WHERE conditions and any GROUP BY.';
        var a = got.values.map(function (r) { return r.map(cellKey).join('␟'); }), b = want.values.map(function (r) { return r.map(cellKey).join('␟'); });
        if (!ordered) { a = a.slice().sort(); b = b.slice().sort(); }
        for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) {
            var same = got.values.length && !ordered ? null : i;
            return ordered && a.slice().sort().join('|') === b.slice().sort().join('|') ? 'The rows are right but in the wrong order. Check your ORDER BY.'
                : 'The number of rows is right, but some values are different' + (same !== null ? ' (first difference in row ' + (same + 1) + ')' : '') + '. Check your calculations and conditions.';
        }
        return null;
    }

    var CSS = '.sq-tabs{display:flex;flex-wrap:wrap;gap:.4rem;margin:.9rem 0 .5rem}.sq-tab{font:inherit;font-size:.82rem;font-weight:600;padding:.35rem .7rem;border:1.5px solid #CBD5E1;border-radius:999px;background:#fff;cursor:pointer;color:#0B1F3A}.sq-tab[aria-selected="true"]{background:#0B1F3A;color:#fff;border-color:#0B1F3A}' +
        '.sq-scroll{overflow:auto;max-height:260px;border:1.5px solid #CBD5E1;border-radius:10px;background:#fff}' +
        '.sq-table{border-collapse:separate;border-spacing:0;font-size:.86rem;min-width:100%}.sq-table th{position:sticky;top:0;background:#F1F5F9;color:#475569;font-weight:600;font-size:.78rem;text-align:left;padding:.4rem .6rem;border-bottom:1px solid #E2E8F0;white-space:nowrap}' +
        '.sq-table td{padding:.38rem .6rem;border-bottom:1px solid #EEF2F7;white-space:nowrap;color:#0B1F3A}.sq-table td.n{text-align:right;font-variant-numeric:tabular-nums}.sq-table td.null{color:#94A3B8;font-style:italic}' +
        '.sq-note{font-size:.8rem;color:#475569;margin:.35rem 0 0}.sq-edit{display:block;width:100%;min-height:150px;margin-top:.9rem;font-family:"IBM Plex Mono",ui-monospace,Menlo,monospace;font-size:.92rem;line-height:1.5;padding:.8rem .9rem;border:1.5px solid #CBD5E1;border-radius:10px;background:#0B1F3A;color:#E2E8F0;resize:vertical;tab-size:4}' +
        '.sq-edit:focus{outline:2px solid #1D4ED8;outline-offset:1px}.sq-out{margin-top:.8rem}.sq-err{font-family:"IBM Plex Mono",ui-monospace,Menlo,monospace;font-size:.85rem;color:#B42318;background:#FEF3F2;border:1px solid #FECDCA;border-radius:10px;padding:.6rem .8rem;white-space:pre-wrap}';
    function style() { if (document.getElementById('ofl-sql-css')) return; var s = document.createElement('style'); s.id = 'ofl-sql-css'; s.textContent = CSS; document.head.appendChild(s); }

    function tableEl(res, limit) {
        var t = document.createElement('table'); t.className = 'sq-table';
        var hr = t.createTHead().insertRow(); res.columns.forEach(function (c) { var th = document.createElement('th'); th.textContent = c; hr.appendChild(th); });
        var tb = t.createTBody();
        res.values.slice(0, limit || 200).forEach(function (row) {
            var tr = tb.insertRow(); row.forEach(function (v) {
                var td = tr.insertCell();
                if (v === null) { td.textContent = 'NULL'; td.className = 'null'; }
                else { td.textContent = typeof v === 'number' ? String(Math.round(v * 10000) / 10000) : String(v); if (typeof v === 'number') td.className = 'n'; }
            });
        });
        var wrap = document.createElement('div'); wrap.className = 'sq-scroll'; wrap.appendChild(t); return wrap;
    }

    function mount(box, practice, opts) {
        style();
        var el = window.OFL.el, key = 'ofl-sql:' + opts.course + ':' + opts.lesson + (opts.ex ? ':' + opts.ex : '');
        function store(v) { try { if (v === undefined) return localStorage.getItem(key); localStorage.setItem(key, v); } catch (e) { return null; } }
        box.textContent = '';
        box.appendChild(el('div', { class: 'lab-task' }, el('span', { class: 'lab-eyebrow', text: opts.label || 'Practice · required before the quiz' }), el('h2', { text: practice.title }), el('p', { text: practice.prompt })));
        var tabs = el('div', { class: 'sq-tabs', role: 'tablist', 'aria-label': 'Tables in the practice database' }), preview = el('div'), note = el('p', { class: 'sq-note' });
        var editor = el('textarea', { class: 'sq-edit', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', 'aria-label': 'Your SQL query' });
        editor.value = store() || practice.starter || '';
        var out = el('div', { class: 'sq-out', 'aria-live': 'polite' }), verdict = el('div', { class: 'lab-verdict', 'aria-live': 'polite' });
        var runB = el('button', { class: 'ac-btn ac-btn--secondary ac-btn--sm', type: 'button', text: 'Run query' }),
            chk = el('button', { class: 'ac-btn ac-btn--primary ac-btn--sm', type: 'button', text: 'Check my answer' }),
            hint = el('button', { class: 'ac-btn ac-btn--secondary ac-btn--sm', type: 'button', text: 'Hint', hidden: !practice.hint }),
            reset = el('button', { class: 'ac-btn ac-btn--secondary ac-btn--sm', type: 'button', text: 'Start again' });
        box.append(tabs, preview, note, editor, el('div', { class: 'lab-actions' }, runB, chk, hint, reset), out, verdict,
            el('p', { class: 'ac-muted lab-note', text: 'Your query runs in your browser on a practice copy of the data, rebuilt every time you run it. Press Ctrl and Enter (Cmd and Enter on a Mac) to run.' }));
        function say(text, kind) { verdict.textContent = ''; if (text) verdict.appendChild(el('div', { class: 'ofl-notice ofl-notice--' + kind, text: text })); }
        editor.addEventListener('input', function () { store(editor.value); });
        editor.addEventListener('keydown', function (e) {
            if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); var a = editor.selectionStart; editor.value = editor.value.slice(0, a) + '    ' + editor.value.slice(editor.selectionEnd); editor.selectionStart = editor.selectionEnd = a + 4; store(editor.value); }
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runB.click(); }
        });
        var SQL = null;
        function setBusy(b) { runB.disabled = chk.disabled = b; }
        setBusy(true); note.textContent = 'Loading the SQL engine…';
        load().then(function (S) {
            SQL = S; setBusy(false); note.textContent = '';
            var db = fresh(SQL, practice.setup), names = practice.show;
            if (!names) { var r = db.exec("SELECT name FROM sqlite_master WHERE type='table' ORDER BY rowid"); names = r.length ? r[0].values.map(function (x) { return x[0]; }) : []; }
            var counts = {}; names.forEach(function (n) { try { counts[n] = db.exec('SELECT COUNT(*) FROM "' + n + '"')[0].values[0][0]; } catch (e) { counts[n] = 0; } });
            db.close();
            var btns = [];
            function show(i) {
                btns.forEach(function (b, j) { b.setAttribute('aria-selected', String(i === j)); });
                preview.textContent = '';
                var res = run(SQL, practice.setup, 'SELECT * FROM "' + names[i] + '" LIMIT 8');
                preview.appendChild(tableEl(res));
                note.textContent = 'Table ' + names[i] + ': ' + counts[names[i]] + ' row' + (counts[names[i]] === 1 ? '' : 's') + (counts[names[i]] > 8 ? ', first 8 shown.' : '.');
            }
            names.forEach(function (n, i) { var b = el('button', { class: 'sq-tab', type: 'button', role: 'tab', text: n }); b.addEventListener('click', function () { show(i); }); btns.push(b); tabs.appendChild(b); });
            if (names.length) show(0);
        }, function (e) { note.textContent = e.message || String(e); runB.disabled = false; });

        function attempt() {
            var q = editor.value.trim(); out.textContent = '';
            if (!q) { say('Write a query first.', 'info'); return null; }
            try {
                var res = run(SQL, practice.setup, q);
                if (!res.columns.length) out.appendChild(el('p', { class: 'sq-note', text: 'The query ran but returned no table. Practice questions need a SELECT.' }));
                else { out.appendChild(tableEl(res)); out.appendChild(el('p', { class: 'sq-note', text: res.values.length + ' row' + (res.values.length === 1 ? '' : 's') + (res.values.length > 200 ? ', first 200 shown.' : '.') })); }
                return res;
            } catch (e) { out.appendChild(el('div', { class: 'sq-err', text: String(e.message || e) })); return { error: true }; }
        }
        runB.addEventListener('click', function () { if (!SQL) return load(); say('', 'info'); attempt(); });
        chk.addEventListener('click', async function () {
            if (!SQL) return; var res = attempt(); if (!res) return;
            if (res.error) { say('Your query has an error. Read the message above, fix it and try again.', 'info'); if (opts.onEvent) await opts.onEvent('practice_failed'); return; }
            var want; try { want = run(SQL, practice.setup, practice.solution); } catch (e) { return say('This exercise has a problem on our side. Please tell your instructor.', 'error'); }
            var wrong = compare(res, want, !!practice.ordered);
            if (!wrong) { say('Correct. ' + (practice.why || ''), 'success'); if (opts.onPass) opts.onPass(); }
            else { say('Not quite yet. ' + wrong, 'info'); if (opts.onEvent) await opts.onEvent('practice_failed'); }
        });
        hint.addEventListener('click', function () { say(practice.hint, 'info'); });
        reset.addEventListener('click', function () { editor.value = practice.starter || ''; store(editor.value); out.textContent = ''; say('', 'info'); });
    }

    window.OFLSql = { load: load, mount: mount, run: run, compare: compare };
})();
