/* Open Fraud Labs Academy: in-browser Python code lab (Pyodide). Nothing is installed on the learner's device. */
(function () {
    'use strict';

    var PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v0.29.5/full/';
    // Practice data is served from this site, so lessons never depend on another host being reachable.
    var DATA_URL = location.origin + '/academy/practice-data/loans.csv';

    // Runs learner code like a notebook cell: prints go to the output, and the last line's value is shown.
    var HARNESS = [
        'import ast, io, sys, os, base64, contextlib, traceback',
        'os.environ["MPLBACKEND"] = "Agg"',
        'import pandas as pd',
        'import pyodide.http',
        'if not getattr(pd.read_csv, "_ofl", False):',
        '    _orig_read_csv = pd.read_csv',
        '    def _ofl_read_csv(f, *a, **k):',
        '        if isinstance(f, str) and f.startswith(("http://", "https://")):',
        '            _url = f',
        '            f = pyodide.http.open_url(_url)',
        '            _head = f.read(200); f.seek(0)',
        '            if _head.lstrip().lower().startswith(("404", "<!doctype", "<html")):',
        '                raise FileNotFoundError("Could not load the data file " + _url.split("/")[-1] + ". Check the address, then try again. If it keeps happening, tell your tutor.")',
        '        return _orig_read_csv(f, *a, **k)',
        '    _ofl_read_csv._ofl = True',
        '    pd.read_csv = _ofl_read_csv',
        'def _ofl_html(v):',
        '    if isinstance(v, pd.DataFrame): return v.to_html(max_rows=20, max_cols=12, border=0, classes="lab-df")',
        '    if isinstance(v, pd.Series): return v.to_frame().to_html(max_rows=20, border=0, classes="lab-df")',
        '    return None',
        'def _ofl_err(e):',
        '    tb = traceback.extract_tb(e.__traceback__)',
        '    lines = [f.lineno for f in tb if f.filename == "<lab>"]',
        '    where = f" (line {lines[-1]})" if lines else ""',
        '    return f"{type(e).__name__}{where}: {e}"',
        'def _ofl_run(src, ns):',
        '    out, html, err = io.StringIO(), None, None',
        '    try:',
        '        tree = ast.parse(src, "<lab>")',
        '        last = None',
        '        if tree.body and isinstance(tree.body[-1], ast.Expr):',
        '            last = ast.Expression(tree.body.pop().value)',
        '        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):',
        '            exec(compile(tree, "<lab>", "exec"), ns)',
        '            if last is not None:',
        '                v = eval(compile(last, "<lab>", "eval"), ns)',
        '                if v is not None:',
        '                    html = _ofl_html(v)',
        '                    if html is None:',
        '                        if hasattr(v, "item") and getattr(v, "ndim", 1) == 0: v = v.item()',
        '                        print(repr(v))',
        '    except SyntaxError as e:',
        '        err = f"SyntaxError (line {e.lineno}): {e.msg}"',
        '    except Exception as e:',
        '        err = _ofl_err(e)',
        '    plt = sys.modules.get("matplotlib.pyplot")',
        '    if plt is not None and plt.get_fignums():',
        '        try:',
        '            buf = io.BytesIO(); plt.gcf().savefig(buf, format="png", dpi=110, bbox_inches="tight", facecolor="white")',
        '            html = \'<img class="lab-chart" alt="Chart output" src="data:image/png;base64,\' + base64.b64encode(buf.getvalue()).decode() + \'">\'',
        '        finally:',
        '            plt.close("all")',
        '    return out.getvalue(), html, err',
        'def _ofl_ns():',
        '    return {"DATA_URL": DATA_URL}',
        'def _ofl_check(src, check):',
        '    ns = {"DATA_URL": DATA_URL}',
        '    out, html, err = _ofl_run(src, ns)',
        '    if err: return False, "Your code stopped with an error: " + err',
        '    try:',
        '        exec(compile(check, "<check>", "exec"), ns)',
        '        return True, "Correct! Well done."',
        '    except AssertionError as e:',
        '        return False, str(e) or "Not quite yet. Read the task again and compare your output."',
        '    except NameError as e:',
        '        return False, "Something the task asks for is missing: " + str(e)',
        '    except Exception as e:',
        '        return False, "Not quite yet: " + _ofl_err(e)'
    ].join('\n');

    var loading = null, lastStatus = '', listeners = [];
    function tell(status, t) { lastStatus = t; listeners.forEach(function (f) { f(t); }); if (status) status(t); }
    function loadPython(status) {
        if (status && listeners.indexOf(status) < 0) listeners.push(status);
        if (loading) { if (status && lastStatus) status(lastStatus); return loading; }
        loading = new Promise(function (resolve, reject) {
            tell(null, 'Downloading Python to your browser (one time only; later visits load from your device)…');
            var s = document.createElement('script');
            s.src = PYODIDE + 'pyodide.js';
            s.onload = async function () {
                try {
                    var py = await window.loadPyodide({ indexURL: PYODIDE });
                    tell(null, 'Loading pandas…');
                    await py.loadPackage(['pandas']);
                    py.globals.set('DATA_URL', DATA_URL);
                    await py.runPythonAsync(HARNESS);
                    tell(null, '');
                    resolve(py);
                } catch (e) { loading = null; reject(e); }
            };
            s.onerror = function () { loading = null; reject(new Error('Python could not be loaded. Check your connection and try again.')); };
            document.head.appendChild(s);
        });
        return loading;
    }

    function store(key, val) {
        try { if (val === undefined) return localStorage.getItem(key); localStorage.setItem(key, val); } catch (e) { return null; }
    }

    // Practice without code: choose one answer, put steps in order, or match items. Used for lessons that teach ideas rather than a tool.
    // practice = { type: 'answer', kind: 'choice' | 'order' | 'match', title, prompt, hint, why, ... }
    function mountAnswer(box, practice, opts) {
        var el = window.OFL.el, key = 'ofl-ans:' + opts.course + ':' + opts.lesson + (opts.ex ? ':' + opts.ex : '');
        box.textContent = '';
        box.appendChild(el('div', { class: 'lab-task' }, el('span', { class: 'lab-eyebrow', text: opts.label || 'Practice \u00b7 required before the quiz' }), el('h2', { text: practice.title }), el('p', { text: practice.prompt })));
        var saved = null; try { saved = JSON.parse(store(key) || 'null'); } catch (e) {}
        var body = el('div', { class: 'ans-body' }), verdict = el('div', { class: 'lab-verdict', 'aria-live': 'polite' }), read;
        function keep(v) { store(key, JSON.stringify(v)); }
        if (practice.kind === 'choice') {
            var picked = typeof saved === 'number' ? saved : -1, cards = [];
            practice.options.forEach(function (o, i) {
                var b = el('button', { class: 'ans-opt', type: 'button', 'aria-pressed': String(i === picked) }, el('b', { text: String.fromCharCode(65 + i) }), el('span', { text: o }));
                b.addEventListener('click', function () { picked = i; keep(i); cards.forEach(function (c, k) { c.setAttribute('aria-pressed', String(k === i)); }); });
                cards.push(b); body.appendChild(b);
            });
            read = function () { return picked < 0 ? { empty: 'Choose one answer first.' } : { ok: picked === practice.answer }; };
        } else if (practice.kind === 'order') {
            var order = Array.isArray(saved) && saved.length === practice.items.length ? saved.slice() : practice.items.slice();
            var list = el('ol', { class: 'ans-order' });
            function draw() {
                list.textContent = '';
                order.forEach(function (t, i) {
                    function move(d) { var j = i + d; if (j < 0 || j >= order.length) return; var x = order[i]; order[i] = order[j]; order[j] = x; keep(order); draw(); var bs = list.children[j].querySelectorAll('button'); (bs[d < 0 ? 0 : 1] || bs[0]).focus(); }
                    list.appendChild(el('li', {}, el('span', { text: t }), el('span', { class: 'ans-move' },
                        el('button', { type: 'button', 'aria-label': 'Move ' + t + ' up', disabled: i === 0 ? 'disabled' : null, text: '\u2191', onclick: function () { move(-1); } }),
                        el('button', { type: 'button', 'aria-label': 'Move ' + t + ' down', disabled: i === order.length - 1 ? 'disabled' : null, text: '\u2193', onclick: function () { move(1); } }))));
                });
            }
            draw(); body.appendChild(list);
            read = function () { return { ok: order.join('|') === practice.answer.join('|') }; };
        } else {
            var picks = Array.isArray(saved) && saved.length === practice.rows.length ? saved.slice() : practice.rows.map(function () { return ''; });
            practice.rows.forEach(function (r, i) {
                var sel = el('select', { 'aria-label': 'Answer for: ' + r.text }, el('option', { value: '', text: 'Choose\u2026' }));
                practice.options.forEach(function (o) { sel.appendChild(el('option', { value: o, text: o })); });
                sel.value = picks[i] || ''; sel.addEventListener('change', function () { picks[i] = sel.value; keep(picks); });
                body.appendChild(el('label', { class: 'ans-row' }, el('span', { text: r.text }), sel));
            });
            read = function () {
                if (picks.some(function (p) { return !p; })) return { empty: 'Choose an answer for every line first.' };
                var wrong = practice.rows.filter(function (r, i) { return picks[i] !== r.answer; });
                return { ok: !wrong.length, note: wrong.length ? 'Look again at: ' + wrong[0].text : '' };
            };
        }
        var chk = el('button', { class: 'ac-btn ac-btn--primary ac-btn--sm', type: 'button', text: 'Check my answer' }), hint = el('button', { class: 'ac-btn ac-btn--secondary ac-btn--sm', type: 'button', text: 'Hint', hidden: !practice.hint });
        function say(text, kind) { verdict.textContent = ''; verdict.appendChild(el('div', { class: 'ofl-notice ofl-notice--' + kind, text: text })); }
        chk.addEventListener('click', async function () {
            var r = read();
            if (r.empty) return say(r.empty, 'info');
            if (r.ok) { say('Correct. ' + (practice.why || ''), 'success'); if (opts.onPass) opts.onPass(); }
            else { say('Not quite yet. ' + (r.note || 'Have another look, or open the hint.'), 'info'); if (opts.onEvent) await opts.onEvent('practice_failed'); }
        });
        hint.addEventListener('click', function () { say(practice.hint, 'info'); });
        box.append(body, el('div', { class: 'lab-actions' }, chk, hint), verdict,
            el('p', { class: 'ac-muted lab-note', text: 'Your answers are saved on this device.' }));
    }

    // Practice in a spreadsheet: the learner writes formulas in a small sheet that runs on the page, and named cells are checked.
    // practice = { type: 'sheet', title, prompt, hint, why, data: [[row 1], [row 2], ...], rows, cols,
    //              checks: [{ cell: 'F2', value: 145, tol: 0.005, formula: true, uses: 'SUMIFS' or ['XLOOKUP', 'INDEX'], has: 'regex the formula must match', hasMsg }] }
    function mountSheet(box, practice, opts) {
        var el = window.OFL.el, key = 'ofl-sheet:' + opts.course + ':' + opts.lesson + (opts.ex ? ':' + opts.ex : '');
        box.textContent = '';
        box.appendChild(el('div', { class: 'lab-task' }, el('span', { class: 'lab-eyebrow', text: opts.label || 'Practice · required before the quiz' }), el('h2', { text: practice.title }), el('p', { text: practice.prompt })));
        var verdict = el('div', { class: 'lab-verdict', 'aria-live': 'polite' }), holder = el('div');
        function say(text, kind) { verdict.textContent = ''; verdict.appendChild(el('div', { class: 'ofl-notice ofl-notice--' + kind, text: text })); }
        box.appendChild(holder);
        if (!window.OFLSheet) { say('The practice sheet could not be loaded. Refresh the page and try again.', 'error'); box.appendChild(verdict); return; }
        var saved = null; try { saved = JSON.parse(store(key) || 'null'); } catch (e) {}
        var checks = practice.checks || [];
        var sheet = window.OFLSheet.create(holder, { data: practice.data, rows: practice.rows, cols: practice.cols, edits: saved, lock: practice.lock !== false, pivot: practice.pivot,
            targets: checks.map(function (c) { return c.cell; }), onChange: function (e) { store(key, JSON.stringify(e)); } });
        function test(c) {
            var raw = sheet.raw(c.cell), v = sheet.value(c.cell);
            if (raw === '') return { empty: true };
            if (c.formula !== false && raw[0] !== '=') return 'Cell ' + c.cell + ' needs a formula that starts with =, not a typed value.';
            var uses = c.uses ? [].concat(c.uses) : [];
            if (uses.length && !uses.some(function (u) { return new RegExp('(^|[^A-Za-z])' + u + '\\s*\\(', 'i').test(raw); })) return 'Use ' + uses.join(' or ') + ' in cell ' + c.cell + '.';
            if (c.has && !new RegExp(c.has, 'i').test(raw)) return c.hasMsg || ('The formula in cell ' + c.cell + ' is missing something this exercise asks for.');
            var ok = typeof c.value === 'number' ? typeof v === 'number' && Math.abs(v - c.value) <= (c.tol != null ? c.tol : 0.005)
                : String(v).trim().toLowerCase() === String(c.value).trim().toLowerCase();
            if (ok) return null;
            return 'Cell ' + c.cell + ' is not right yet' + (typeof v === 'string' && v[0] === '#' ? '. It shows ' + v + ', which means the formula has a problem.' : '. Check the ranges and the conditions in your formula.');
        }
        var chk = el('button', { class: 'ac-btn ac-btn--primary ac-btn--sm', type: 'button', text: 'Check my sheet' }),
            hint = el('button', { class: 'ac-btn ac-btn--secondary ac-btn--sm', type: 'button', text: 'Hint', hidden: !practice.hint }),
            reset = el('button', { class: 'ac-btn ac-btn--secondary ac-btn--sm', type: 'button', text: 'Start again' });
        chk.addEventListener('click', async function () {
            var res = checks.map(test), empty = checks.filter(function (c, i) { return res[i] && res[i].empty; });
            if (empty.length) return say('Fill in ' + (empty.length === 1 ? 'cell ' : 'cells ') + empty.map(function (c) { return c.cell; }).join(', ') + ' first.', 'info');
            var wrong = res.filter(Boolean);
            if (!wrong.length) { say('Correct. ' + (practice.why || ''), 'success'); if (opts.onPass) opts.onPass(); }
            else { say(wrong[0], 'info'); if (opts.onEvent) await opts.onEvent('practice_failed'); }
        });
        hint.addEventListener('click', function () { say(practice.hint, 'info'); });
        reset.addEventListener('click', function () { sheet.reset(); verdict.textContent = ''; });
        box.append(el('div', { class: 'lab-actions' }, chk, hint, reset), verdict,
            el('p', { class: 'ac-muted lab-note', text: 'Your sheet is saved on this device.' }));
    }

    // Practice in Power BI Desktop: it cannot run in a web page, so the learner downloads the data, builds the report on their own
    // computer, and answers questions they can only read off that report.
    // practice = { type: 'powerbi', title, prompt, steps: [..], files: [{ name, url }], hint, why,
    //              questions: [{ q, answer: number, tol, prefix, suffix } or { q, options: [..], answer: index }] }
    // Checkpoint mode (steps are objects): practice = { type: 'powerbi', title, prompt, files, why,
    //   goal: { text, layout: [[{ k: 'card'|'bar'|'col'|'line'|'table'|'matrix'|'slicer'|'steps'|'model', t: 'label' }, ..], ..] },
    //   steps: [{ t: 'short title', do: 'what to do; [Menu > Item] shows as a button path', see: 'what you should now see',
    //             check: { q, answer: number, tol } or { q, options: [..], answer: index }, stuck: ['tip', ..] }] }
    // One step is open at a time; a step with a check unlocks the next one only when the answer is right. Progress is kept on this device.
    // "See it on the real screen": short parts of reputable YouTube walkthroughs of Power BI Desktop, embedded (not copied) and credited.
    // practice.watch = { intro, videos: [{ id, title, by, url }], clips: [{ v: index into videos, start, end, label }] }
    function realScreen(practice) {
        var el = window.OFL.el, w = practice.watch;
        if (!w || !(w.clips || []).length) return null;
        var frame = el('iframe', { title: 'Power BI Desktop walkthrough', allow: 'accelerometer; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: 'allowfullscreen', loading: 'lazy' });
        var credit = el('p', { class: 'pbi-rs__credit' });
        var list = el('ol', { class: 'pbi-rs__clips' });
        function fmt(t) { return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); }
        function play(i, auto) {
            var c = w.clips[i], v = w.videos[c.v];
            frame.src = 'https://www.youtube-nocookie.com/embed/' + v.id + '?rel=0&start=' + c.start + '&end=' + c.end + (auto ? '&autoplay=1' : '');
            credit.textContent = ''; credit.append('Video: ', el('a', { href: v.url, target: '_blank', rel: 'noopener noreferrer', text: v.title }), ' by ' + v.by + ' on YouTube. Open Fraud Labs is not affiliated with them or with Microsoft.');
            [].forEach.call(list.children, function (li, k) { li.classList.toggle('is-on', k === i); });
        }
        w.clips.forEach(function (c, i) {
            var b = el('button', { type: 'button' }, el('b', { text: fmt(c.start) + '\u2013' + fmt(c.end) }), el('span', { text: c.label }));
            b.addEventListener('click', function () { play(i, true); });
            list.appendChild(el('li', {}, b));
        });
        var box = el('details', { class: 'pbi-rs', open: 'open' }, el('summary', { text: 'See it on the real Power BI screen' }),
            w.intro ? el('p', { class: 'pbi-rs__intro', text: w.intro }) : null,
            el('div', { class: 'pbi-rs__video' }, frame), list, credit);
        play(0, false);
        return box;
    }

    function mountPowerBICheckpoints(box, practice, opts) {
        var el = window.OFL.el, key = 'ofl-pbi2:' + opts.course + ':' + opts.lesson + (opts.ex ? ':' + opts.ex : '');
        var steps = practice.steps, files = practice.files || [];
        var st = { at: 0, v: {} }; try { st = JSON.parse(store(key) || 'null') || st; } catch (e) {}
        if (!st.v) st.v = {};
        function save() { store(key, JSON.stringify(st)); }
        function rich(text) {   // "[Home > Get data]" becomes a menu-path chip, "[label](/path)" a link; everything else stays plain text
            var p = el('p'), parts = String(text || '').split(/(\[[^\]]+\]\([^)\s]+\)|\[[^\]]+\])/);
            parts.forEach(function (s) {
                var m = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(s);
                if (m && /^(\/|https:\/\/)/.test(m[2])) p.appendChild(el('a', { href: m[2], target: m[2][0] === '/' ? null : '_blank', rel: m[2][0] === '/' ? null : 'noopener noreferrer', text: m[1] }));
                else if (/^\[[^\]]+\]$/.test(s)) p.appendChild(el('span', { class: 'pbi-ui', text: s.slice(1, -1) }));
                else if (s) p.appendChild(document.createTextNode(s));
            });
            return p;
        }
        function num(s) { var t = String(s || '').replace(/[,\s ]/g, '').replace(/^[^\d.\-]+/, '').replace(/[^\d.\-]+$/, ''); return t === '' || isNaN(+t) ? null : +t; }
        box.textContent = '';
        box.appendChild(el('div', { class: 'lab-task' }, el('span', { class: 'lab-eyebrow', text: opts.label || 'Practice · required before the quiz' }), el('h2', { text: practice.title }), el('p', { text: practice.prompt })));
        var wrap = el('div', { class: 'pbi' });
        if (practice.goal) {   // the finished result first, drawn as a simple layout (no answers in it)
            var g = el('div', { class: 'pbi-goal' }, el('span', { class: 'pbi-h', text: 'What you will build' }));
            if (practice.goal.text) g.appendChild(el('p', { class: 'pbi-goal-text', text: practice.goal.text }));
            var icons = { card: 'Card', bar: 'Bar chart', col: 'Column chart', line: 'Line chart', table: 'Table', matrix: 'Matrix', slicer: 'Slicer', steps: 'Power Query', model: 'Model view' };
            var canvas = el('div', { class: 'pbi-canvas', 'aria-label': 'Sketch of the finished result' });
            (practice.goal.layout || []).forEach(function (row) {
                var r = el('div', { class: 'pbi-row' });
                row.forEach(function (v) { r.appendChild(el('div', { class: 'pbi-vis pbi-vis--' + v.k }, el('b', { text: icons[v.k] || 'Visual' }), el('span', { text: v.t }))); });
                canvas.appendChild(r);
            });
            if ((practice.goal.layout || []).length) g.appendChild(canvas);
            wrap.appendChild(g);
        }
        var rs = realScreen(practice); if (rs) wrap.appendChild(rs);
        if (files.length) {
            var fl = el('div', { class: 'pbi-files' }, el('span', { class: 'pbi-h', text: 'Download the data first' }));
            files.forEach(function (f) { fl.appendChild(el('a', { class: 'ac-btn ac-btn--secondary ac-btn--sm', href: f.url, download: f.name, text: '↓ ' + f.name })); });
            wrap.appendChild(fl);
        }
        var prog = el('div', { class: 'pbi-prog' }), bar = el('span'), ptxt = el('small');
        prog.append(el('div', { class: 'pbi-meter' }, bar), ptxt);
        var list = el('ol', { class: 'pbi-cp' });
        wrap.append(prog, list);
        var done = el('div', { 'aria-live': 'polite' });
        var reset = el('button', { class: 'ac-btn ac-btn--ghost ac-btn--sm', type: 'button', text: 'Start again' });
        reset.addEventListener('click', function () { st = { at: 0, v: {} }; save(); draw(); });
        function draw() {
            list.textContent = ''; done.textContent = '';
            var n = steps.length, at = Math.min(st.at, n);
            bar.style.width = Math.round(100 * at / n) + '%';
            ptxt.textContent = at >= n ? 'All ' + n + ' steps done' : 'Step ' + (at + 1) + ' of ' + n;
            steps.forEach(function (s, i) {
                var state = i < at ? 'done' : i === at ? 'open' : 'locked';
                var li = el('li', { class: 'pbi-step is-' + state });
                var head = el('div', { class: 'pbi-step-h' }, el('i', { text: state === 'done' ? '✓' : String(i + 1) }), el('strong', { text: s.t || ('Step ' + (i + 1)) }));
                li.appendChild(head);
                if (state === 'done') {
                    var again = el('button', { class: 'pbi-link', type: 'button', text: 'Show again' });
                    again.addEventListener('click', function () { st.at = i; save(); draw(); });
                    if (s.check && st.v[i] != null) head.appendChild(el('span', { class: 'pbi-got', text: s.check.options ? s.check.options[+st.v[i]] : String(st.v[i]) }));
                    head.appendChild(again);
                }
                if (state === 'open') {
                    var body = el('div', { class: 'pbi-step-b' });
                    body.appendChild(el('span', { class: 'pbi-lbl', text: 'Do this' })); body.appendChild(rich(s.do));
                    if (s.see) { body.appendChild(el('span', { class: 'pbi-lbl', text: 'You should see' })); body.appendChild(rich(s.see)); }
                    var say = el('div', { class: 'lab-verdict', 'aria-live': 'polite' });
                    var stuck = null;
                    if ((s.stuck || []).length) {
                        stuck = el('details', { class: 'pbi-stuck' }, el('summary', { text: 'Stuck? Common problems at this step' }));
                        var ul = el('ul'); s.stuck.forEach(function (t) { var x = el('li'); x.appendChild(rich(t)); ul.appendChild(x); }); stuck.appendChild(ul);
                    }
                    function next() { st.at = i + 1; save(); draw(); if (st.at >= steps.length) finish(true); else { var o = list.querySelector('.is-open'); if (o && o.scrollIntoView) o.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }
                    if (s.check) {
                        var c = s.check, input;
                        if (c.options) {
                            input = el('select', { 'aria-label': c.q }, el('option', { value: '', text: 'Choose…' }));
                            c.options.forEach(function (o, k) { input.appendChild(el('option', { value: String(k), text: o })); });
                        } else input = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-label': c.q, placeholder: 'Type the number' });
                        if (st.v[i] != null) input.value = st.v[i];
                        var go = el('button', { class: 'ac-btn ac-btn--primary ac-btn--sm', type: 'button', text: 'Check' });
                        var test = async function () {
                            var v = input.value;
                            if (String(v).trim() === '') { say.textContent = ''; say.appendChild(el('div', { class: 'ofl-notice ofl-notice--info', text: 'Type what your report shows first.' })); return; }
                            var ok = c.options ? +v === c.answer : (num(v) !== null && Math.abs(num(v) - c.answer) <= (c.tol == null ? 0.5 : c.tol));
                            st.v[i] = v; save();
                            if (ok) return next();
                            say.textContent = '';
                            say.appendChild(el('div', { class: 'ofl-notice ofl-notice--info', text: 'Not the number we expect yet. Open "Stuck?" below for the usual causes, fix it, and check again.' }));
                            if (stuck) stuck.open = true;
                            if (opts.onEvent) await opts.onEvent('practice_failed');
                        };
                        go.addEventListener('click', test);
                        input.addEventListener('keydown', function (e) { if (e.key === 'Enter') test(); });
                        body.appendChild(el('label', { class: 'ans-row pbi-q' }, el('span', { text: c.q }), input));
                        body.appendChild(el('div', { class: 'lab-actions' }, go));
                    } else {
                        var ok = el('button', { class: 'ac-btn ac-btn--primary ac-btn--sm', type: 'button', text: 'Done, I can see this' });
                        ok.addEventListener('click', next);
                        body.appendChild(el('div', { class: 'lab-actions' }, ok));
                    }
                    body.appendChild(say);
                    if (stuck) body.appendChild(stuck);
                    li.appendChild(body);
                }
                list.appendChild(li);
            });
            if (st.at >= steps.length) finish(false);
        }
        function finish(fresh) {
            done.textContent = '';
            done.appendChild(el('div', { class: 'ofl-notice ofl-notice--success', text: 'All steps done. ' + (practice.why || '') }));
            if (fresh && opts.onPass) opts.onPass();
        }
        box.append(wrap, done, el('div', { class: 'lab-actions' }, reset),
            el('p', { class: 'ac-muted lab-note', text: (files.length ? 'Power BI Desktop is free from Microsoft and runs on Windows. If you use a Mac, you need a Windows computer for these lessons. ' : '') + 'Your progress is saved on this device, so you can stop and come back to the same step.' }));
        draw();
    }

    function mountPowerBI(box, practice, opts) {
        if ((practice.steps || []).length && typeof practice.steps[0] === 'object') return mountPowerBICheckpoints(box, practice, opts);
        var el = window.OFL.el, key = 'ofl-pbi:' + opts.course + ':' + opts.lesson + (opts.ex ? ':' + opts.ex : '');
        box.textContent = '';
        box.appendChild(el('div', { class: 'lab-task' }, el('span', { class: 'lab-eyebrow', text: opts.label || 'Practice · required before the quiz' }), el('h2', { text: practice.title }), el('p', { text: practice.prompt })));
        var saved = []; try { saved = JSON.parse(store(key) || '[]') || []; } catch (e) {}
        var wrap = el('div', { class: 'pbi' });
        var rs0 = realScreen(practice); if (rs0) wrap.appendChild(rs0);
        if ((practice.files || []).length) {
            var fl = el('div', { class: 'pbi-files' }, el('span', { class: 'pbi-h', text: '1. Download the data' }));
            practice.files.forEach(function (f) { fl.appendChild(el('a', { class: 'ac-btn ac-btn--secondary ac-btn--sm', href: f.url, download: f.name, text: '↓ ' + f.name })); });
            wrap.appendChild(fl);
        }
        if ((practice.steps || []).length) {
            var ol = el('ol', { class: 'pbi-steps' });
            practice.steps.forEach(function (s) { ol.appendChild(el('li', { text: s })); });
            wrap.appendChild(el('div', {}, el('span', { class: 'pbi-h', text: (practice.files || []).length ? '2. Build it in Power BI Desktop' : 'Build it in Power BI Desktop' }), ol));
        }
        var qs = el('div', { class: 'ans-body' }), inputs = [];
        practice.questions.forEach(function (q, i) {
            var input;
            if (q.options) {
                input = el('select', { 'aria-label': q.q }, el('option', { value: '', text: 'Choose…' }));
                q.options.forEach(function (o, k) { input.appendChild(el('option', { value: String(k), text: o })); });
            } else {
                input = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-label': q.q, placeholder: 'Your answer' });
            }
            input.value = saved[i] == null ? '' : saved[i];
            input.addEventListener('input', function () { saved[i] = input.value; store(key, JSON.stringify(saved)); });
            input.addEventListener('change', function () { saved[i] = input.value; store(key, JSON.stringify(saved)); });
            inputs.push(input);
            qs.appendChild(el('label', { class: 'ans-row pbi-q' }, el('span', { text: q.q }), input));
        });
        wrap.appendChild(el('div', {}, el('span', { class: 'pbi-h', text: practice.ask || ((practice.files || []).length ? '3. Answer from your report' : 'Answer from your report') }), qs));
        var verdict = el('div', { class: 'lab-verdict', 'aria-live': 'polite' });
        function say(text, kind) { verdict.textContent = ''; verdict.appendChild(el('div', { class: 'ofl-notice ofl-notice--' + kind, text: text })); }
        function num(s) { var t = String(s || '').replace(/[,\s ]/g, '').replace(/^[^\d.\-]+/, '').replace(/[^\d.\-]+$/, ''); return t === '' || isNaN(+t) ? null : +t; }
        var chk = el('button', { class: 'ac-btn ac-btn--primary ac-btn--sm', type: 'button', text: 'Check my answers' }), hint = el('button', { class: 'ac-btn ac-btn--secondary ac-btn--sm', type: 'button', text: 'Hint', hidden: !practice.hint });
        chk.addEventListener('click', async function () {
            for (var i = 0; i < practice.questions.length; i++) {
                var q = practice.questions[i], v = inputs[i].value;
                if (String(v).trim() === '') return say('Answer every question first.', 'info');
                var ok = q.options ? +v === q.answer : (num(v) !== null && Math.abs(num(v) - q.answer) <= (q.tol == null ? 0.5 : q.tol));
                if (!ok) { say('Not quite yet. Look again at: ' + q.q + (q.options ? '' : ' Type the number only, as your report shows it.'), 'info'); if (opts.onEvent) await opts.onEvent('practice_failed'); return; }
            }
            say('Correct. ' + (practice.why || ''), 'success'); if (opts.onPass) opts.onPass();
        });
        hint.addEventListener('click', function () { say(practice.hint, 'info'); });
        box.append(wrap, el('div', { class: 'lab-actions' }, chk, hint), verdict,
            el('p', { class: 'ac-muted lab-note', text: ((practice.files || []).length ? 'Power BI Desktop is free from Microsoft and runs on Windows. If you use a Mac, you need a Windows computer for these lessons. ' : '') + 'Your answers are saved on this device.' }));
    }

    function mount(box, practice, opts) {
        if (practice && practice.type === 'answer') return mountAnswer(box, practice, opts);
        if (practice && practice.type === 'powerbi') return mountPowerBI(box, practice, opts);
        if (practice && practice.type === 'sheet') return mountSheet(box, practice, opts);
        if (practice && practice.type === 'sql') { if (window.OFLSql) return window.OFLSql.mount(box, practice, opts); box.textContent = 'The SQL practice could not be loaded. Refresh the page and try again.'; return; }
        var el = window.OFL.el;
        var key = 'ofl-lab:' + opts.course + ':' + opts.lesson + (opts.ex ? ':' + opts.ex : '');
        var ns = null, running = false;
        box.textContent = '';

        var task = el('div', { class: 'lab-task' },
            el('span', { class: 'lab-eyebrow', text: opts.label || 'Practice · required before the quiz' }),
            el('h2', { text: practice.title }),
            el('p', { text: practice.prompt }));
        var ed = el('textarea', { class: 'lab-editor', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', 'aria-label': 'Python code editor', rows: '14' });
        ed.value = store(key) || practice.starter;
        var runBtn = el('button', { class: 'ac-btn ac-btn--primary ac-btn--sm', type: 'button', text: 'Run code' });
        var chkBtn = el('button', { class: 'ac-btn ac-btn--secondary ac-btn--sm', type: 'button', text: 'Check my answer' });
        var hintBtn = el('button', { class: 'ac-btn ac-btn--ghost ac-btn--sm', type: 'button', text: 'Hint' });
        var solBtn = el('button', { class: 'ac-btn ac-btn--ghost ac-btn--sm', type: 'button', text: 'Show a solution', hidden: true });
        var resetBtn = el('button', { class: 'ac-btn ac-btn--ghost ac-btn--sm', type: 'button', text: 'Reset' });
        // The notebook is private course content: download it, then open it in Colab (File > Upload notebook) or Jupyter.
        var colab = el('button', { class: 'ac-btn ac-btn--ghost ac-btn--sm', type: 'button', text: 'Download notebook', title: 'Open it in Google Colab with File > Upload notebook, or in Jupyter', hidden: !opts.getNotebook });
        colab.addEventListener('click', async function () {
            colab.disabled = true;
            try {
                var nb = await opts.getNotebook();
                var a = document.createElement('a');
                a.href = URL.createObjectURL(new Blob([JSON.stringify(nb, null, 1)], { type: 'application/x-ipynb+json' }));
                a.download = 'lesson-' + ('0' + opts.lesson).slice(-2) + '.ipynb';
                document.body.appendChild(a); a.click(); a.remove();
                say('Notebook downloaded. In Google Colab choose File > Upload notebook to open it.');
            } catch (e) { say(e.message || String(e)); }
            colab.disabled = false;
        });
        var status = el('p', { class: 'lab-status', role: 'status' });
        var out = el('div', { class: 'lab-out', 'aria-live': 'polite' });
        var verdict = el('div', { class: 'lab-verdict' });
        box.appendChild(task);
        box.appendChild(el('div', { class: 'lab-shell' },
            el('div', { class: 'lab-bar' }, el('span', { text: 'lesson.py' }), el('small', { text: 'Ctrl + Enter to run' })),
            ed));
        box.appendChild(el('div', { class: 'lab-actions' }, runBtn, chkBtn, hintBtn, solBtn, resetBtn, colab));
        box.appendChild(status);
        box.appendChild(verdict);
        box.appendChild(out);
        box.appendChild(el('p', { class: 'ac-muted lab-note', text: 'Your work runs privately in your browser, and is saved on this device.' + (/DATA_URL/.test((practice.starter || '') + (practice.check || '')) ? ' DATA_URL is the address of the practice loans dataset.' : '') }));

        function say(t) { status.textContent = t || ''; }
        function busy(b) { running = b; runBtn.disabled = chkBtn.disabled = b; }

        ed.addEventListener('input', function () { store(key, ed.value); });
        ed.addEventListener('keydown', function (e) {
            if (e.key === 'Tab' && !e.shiftKey) {
                e.preventDefault();
                var s = ed.selectionStart, t = ed.selectionEnd;
                ed.value = ed.value.slice(0, s) + '    ' + ed.value.slice(t);
                ed.selectionStart = ed.selectionEnd = s + 4; store(key, ed.value);
            } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); }
        });

        async function ready() {
            var py = await loadPython(say);
            if (!ns) ns = py.globals.get('_ofl_ns')();
            return py;
        }
        async function run() {
            if (running) return; busy(true); verdict.textContent = '';
            try {
                var py = await ready();
                say('Loading any libraries your code imports…');
                await py.loadPackagesFromImports(ed.value);
                say('Running…');
                var res = py.globals.get('_ofl_run')(ed.value, ns).toJs();
                if (opts.onEvent) opts.onEvent('practice_run');
                out.textContent = '';
                if (res[0]) out.appendChild(el('pre', { class: 'lab-stdout', text: res[0] }));
                if (res[1]) { var d = el('div', { class: 'lab-table' }); d.innerHTML = res[1]; out.appendChild(d); }
                if (res[2]) out.appendChild(el('pre', { class: 'lab-err', text: res[2] }));
                if (!res[0] && !res[1] && !res[2]) out.appendChild(el('p', { class: 'ac-muted', text: 'Ran with no output. Add print(...) or put a value on the last line to see it.' }));
                say('');
            } catch (e) { say(e.message || String(e)); }
            busy(false);
        }
        async function check() {
            if (running) return; busy(true);
            try {
                var py = await ready();
                await py.loadPackagesFromImports(ed.value + '\n' + practice.check);
                say('Checking…');
                var r = py.globals.get('_ofl_check')(ed.value, practice.check).toJs();
                verdict.textContent = '';
                verdict.appendChild(el('div', { class: 'ofl-notice ofl-notice--' + (r[0] ? 'success' : 'info'), text: r[1] }));
                if (r[0] && opts.onPass) opts.onPass();
                if (!r[0]) { if (opts.onEvent) await opts.onEvent('practice_failed'); solBtn.hidden = false; }
                say('');
            } catch (e) { say(e.message || String(e)); }
            busy(false);
        }
        runBtn.addEventListener('click', run);
        chkBtn.addEventListener('click', check);
        hintBtn.addEventListener('click', function () { verdict.textContent = ''; verdict.appendChild(el('div', { class: 'ofl-notice ofl-notice--info', text: practice.hint })); });
        solBtn.addEventListener('click', async function () {
            verdict.textContent = '';
            var sol = practice.solution;
            if (!sol && opts.getSolution) {
                solBtn.disabled = true;
                try { sol = await opts.getSolution(); } catch (e) { say(e.message || String(e)); }
                solBtn.disabled = false;
            }
            if (!sol) return;
            verdict.appendChild(el('div', { class: 'lab-solution' },
                el('p', { text: 'One way to solve it. Try typing it yourself rather than copying, then run it and check again.' }),
                el('pre', { text: sol })));
        });
        resetBtn.addEventListener('click', function () {
            if (ed.value !== practice.starter && !window.confirm('Reset the editor to the starter code? Your changes will be lost.')) return;
            ed.value = practice.starter; store(key, ed.value); out.textContent = ''; verdict.textContent = ''; ns = null;
        });
    }

    // Several exercises per lesson, with a switcher and progress kept on this device.
    function mountSet(box, exercises, opts) {
        var el = window.OFL.el, base = 'ofl-lab-done:' + opts.course + ':' + opts.lesson + ':';
        box.textContent = '';
        var bar = el('div', { class: 'lab-switch', role: 'tablist', 'aria-label': 'Exercises' });
        var inner = el('div');
        box.appendChild(bar); box.appendChild(inner);
        function solved(i) { return store(base + i) === '1'; }
        function count() { var c = 0; exercises.forEach(function (_, i) { if (solved(i)) c++; }); return c; }
        var btns = [];
        function paint(cur) {
            btns.forEach(function (b, i) {
                b.setAttribute('aria-selected', String(i === cur));
                b.classList.toggle('is-done', solved(i));
            });
            if (opts.onProgress) opts.onProgress(count(), exercises.length);
        }
        var current = 0;
        function open(i) {
            current = i;
            mount(inner, exercises[i], { course: opts.course, lesson: opts.lesson, ex: i ? String(i + 1) : '',
                onEvent: function (ev) { if (opts.onEvent) return opts.onEvent(ev, i + 1); },
                getSolution: opts.getSolution ? function () { return opts.getSolution(i + 1); } : null,
                getNotebook: opts.getNotebook,
                label: 'Exercise ' + (i + 1) + ' of ' + exercises.length + ' · solve all to unlock the quiz',
                onPass: function () { store(base + i, '1'); paint(i); if (opts.onEvent) opts.onEvent('practice_solved', i + 1); } });
            paint(i);
        }
        exercises.forEach(function (ex, i) {
            var b = el('button', { class: 'lab-pill', type: 'button', role: 'tab' }, el('b', { text: String(i + 1) }), el('span', { text: ex.title }));
            b.addEventListener('click', function () { open(i); });
            btns.push(b); bar.appendChild(b);
        });
        var first = 0; while (first < exercises.length - 1 && solved(first)) first++;
        open(first);
        return { solved: count, total: exercises.length, refresh: function () { paint(current); } };
    }

    // Warm up Python in the background (e.g. while the learner reads the notes), so Practice opens instantly.
    // Skipped on Data Saver or very slow connections, where it only loads when the learner presses Run.
    var preloaded = false;
    function preload(exercises) {
        if (preloaded) return; preloaded = true;
        if (!(exercises || []).some(function (e) { return !e.type || e.type === 'python'; })) return;   // nothing here needs Python
        var c = navigator.connection || {};
        if (c.saveData || /(^|-)2g$/.test(c.effectiveType || '')) return;
        var go = function () {
            loadPython(null).then(function (py) {
                var src = (exercises || []).filter(function (e) { return !e.type || e.type === 'python'; }).map(function (e) { return (e.starter || '') + '\n' + (e.check || ''); }).join('\n');
                return py.loadPackagesFromImports(src);
            }).catch(function () { loading = null; });
        };
        (window.requestIdleCallback || function (f) { setTimeout(f, 1500); })(go);
    }

    window.CODELAB = { mount: mount, mountSet: mountSet, preload: preload, DATA_URL: DATA_URL };
})();
