/* Open Fraud Labs letterhead documents.
   OFLDoc.html(container, d)  draws the offer letter and internship agreement on the letterhead, on screen.
   OFLDoc.pdf(d)              builds the same two documents as one A4 PDF (returns a jsPDF document).
   d = { org, ref, date, name, role_title, letter, agreement } */
(function () {
    var BLUE = [36, 83, 230], GREEN = [14, 159, 110], INK = [14, 26, 43], MUTED = [91, 103, 130], LINE = [217, 223, 234];
    var cache = {};

    function loadJs(src) { return new Promise(function (ok, bad) { if (window.jspdf) return ok(); var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { bad(new Error('Could not load ' + src)); }; document.head.appendChild(s); }); }
    function img(src) { return new Promise(function (ok, bad) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { bad(new Error('Could not load ' + src)); }; i.src = src; }); }
    async function logoData() {
        if (cache.logo) return cache.logo;
        var i = await img('/assets/logo.png'), c = document.createElement('canvas'), s = 360; c.width = c.height = s;
        var x = c.getContext('2d'); x.beginPath(); x.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2); x.closePath(); x.clip();
        var side = Math.min(i.naturalWidth, i.naturalHeight); x.drawImage(i, (i.naturalWidth - side) / 2, Math.max(0, (i.naturalHeight - side) / 2 - side * 0.02), side, side, 0, 0, s, s);
        return (cache.logo = c.toDataURL('image/png'));
    }
    async function sigData() {
        if (cache.sig) return cache.sig;
        var i = await img('/assets/academy/signature-ayodele.png'), c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight;
        c.getContext('2d').drawImage(i, 0, 0); cache.sigRatio = i.naturalHeight / i.naturalWidth;
        return (cache.sig = c.toDataURL('image/png'));
    }
    async function fontB64(file) {
        if (cache[file]) return cache[file];
        var buf = new Uint8Array(await (await fetch('/assets/fonts/' + file)).arrayBuffer()), s = '';
        for (var k = 0; k < buf.length; k += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(k, k + 0x8000));
        return (cache[file] = btoa(s));
    }

    function legal(org) { return (org && org.legal_name) || (org && org.trading_name) || 'Open Fraud Labs'; }
    function footLine(org) {
        var bits = [legal(org)]; if (org && org.rc_number) bits.push('RC ' + org.rc_number); if (org && org.registered_address) bits.push(org.registered_address);
        return bits.join('  |  ');
    }
    function fmtDate(v) { return new Date(v || Date.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' }); }
    function paras(text) { return String(text || '').split(/\n\n+/).map(function (p) { return p.replace(/\s+$/, ''); }).filter(Boolean); }
    function clause(p) { var m = /^(\d+\.\s[^.]{2,60}\.)\s+([\s\S]+)$/.exec(p); return m ? { head: m[1], rest: m[2] } : null; }

    // ---------- On-screen version
    function E(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
    function head(org) {
        var h = E('header', 'lh-head'), b = E('div', 'lh-brand'), im = E('img'); im.src = '/assets/logo.png'; im.alt = ''; im.width = 52; im.height = 52;
        var bt = E('div'); bt.append(E('b', null, (org && org.trading_name) || 'Open Fraud Labs'), E('span', null, 'Africa’s fraud intelligence lab'));
        b.append(im, bt);
        var r = E('div', 'lh-org'); r.append(E('b', null, legal(org)));
        if (org && org.rc_number) r.append(E('span', null, 'RC ' + org.rc_number));
        if (org && org.registered_address) r.append(E('span', null, org.registered_address));
        r.append(E('span', null, [(org && org.contact_email) || '', (org && org.website) || ''].filter(Boolean).join('  ·  ')));
        h.append(b, r); return h;
    }
    function body(box, text) {
        paras(text).forEach(function (p) {
            var lines = p.split('\n');
            if (lines.every(function (l) { return /^- /.test(l); })) { var ul = E('ul', 'lh-list'); lines.forEach(function (l) { ul.append(E('li', null, l.slice(2))); }); return box.append(ul); }
            var c = clause(p), para = E('p');
            if (c) { para.append(E('b', null, c.head + ' ')); para.append(document.createTextNode(c.rest)); } else lines.forEach(function (l, i) { if (i) para.append(E('br')); para.append(document.createTextNode(l)); });
            box.append(para);
        });
    }
    function sigBlock(org, date) {
        var s = E('div', 'lh-sig'), im = E('img'); im.src = '/assets/academy/signature-ayodele.png'; im.alt = 'Signature of ' + ((org && org.signatory_name) || 'the founder');
        s.append(im, E('b', null, (org && org.signatory_name) || 'Ayodele Odugbile'), E('span', null, ((org && org.signatory_title) || 'Founder') + ', ' + legal(org)));
        if (date) s.append(E('span', null, 'Date: ' + date)); return s;
    }
    function blank(label) { var w = E('div', 'lh-blank'); w.append(E('i'), E('span', null, label)); return w; }
    function page(org, title, ref, date) {
        var pg = E('article', 'lh-page'); pg.append(head(org), E('div', 'lh-rule'));
        var meta = E('div', 'lh-meta'); meta.append(E('span', null, date), E('span', null, 'Ref: ' + ref)); pg.append(meta, E('h2', 'lh-title', title));
        var b = E('div', 'lh-body'); pg.append(b); pg._body = b; pg._foot = function () { pg.append(E('footer', 'lh-foot', footLine(org))); }; return pg;
    }
    function html(container, d) {
        container.textContent = ''; var date = fmtDate(d.date), org = d.org || {};
        var p1 = page(org, 'Offer of internship: ' + d.role_title, d.ref, date); body(p1._body, d.letter);
        p1._body.append(E('p', null, 'Yours sincerely,'), sigBlock(org));
        var acc = E('div', 'lh-accept'); acc.append(E('h3', null, 'Acceptance'), E('p', null, 'I, ' + (d.name || '________________') + ', accept this offer and its conditions.'));
        var row = E('div', 'lh-row'); row.append(blank('Signature'), blank('Date')); acc.append(row); p1._body.append(acc); p1._foot();
        container.append(p1);
        if (d.agreement) {
            var p2 = page(org, 'Internship agreement', d.ref, date); body(p2._body, d.agreement);
            var two = E('div', 'lh-two'), a = E('div'), b = E('div');
            a.append(E('h3', null, 'Signed for the Company'), sigBlock(org, date));
            b.append(E('h3', null, 'Signed by the Intern'), blank('Signature'), E('p', 'lh-printed', d.name || ''), blank('Date'));
            two.append(a, b); p2._body.append(two); p2._foot(); container.append(p2);
        }
    }

    // ---------- PDF version (vector text, A4)
    async function pdf(d) {
        await loadJs('/assets/js/vendor/jspdf-2.5.1.umd.min.js');
        var got = await Promise.all([logoData(), sigData(), fontB64('IBMPlexSans-Regular.ttf'), fontB64('IBMPlexSans-Bold.ttf')]);
        var logo = got[0], sig = got[1], org = d.org || {}, date = fmtDate(d.date);
        var doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
        doc.addFileToVFS('Plex-Regular.ttf', got[2]); doc.addFont('Plex-Regular.ttf', 'Plex', 'normal');
        doc.addFileToVFS('Plex-Bold.ttf', got[3]); doc.addFont('Plex-Bold.ttf', 'Plex', 'bold');
        var W = 210, H = 297, L = 22, R = 188, TOP = 46, BOT = 272, LH = 5.1, y = TOP, first = true;
        function font(style, size, col) { doc.setFont('Plex', style); doc.setFontSize(size); doc.setTextColor.apply(doc, col || INK); }
        function letterhead() {
            doc.addImage(logo, 'PNG', L, 13, 17, 17);
            font('bold', 15); doc.text(org.trading_name || 'Open Fraud Labs', L + 21, 20.5);
            font('normal', 8.2, MUTED); doc.text('Africa’s fraud intelligence lab', L + 21, 25.5);
            var ry = 15.5; font('bold', 8.6); doc.text(legal(org), R, ry, { align: 'right' }); ry += 4.1; font('normal', 7.8, MUTED);
            [org.rc_number ? 'RC ' + org.rc_number : '', org.registered_address || '', org.contact_email || '', org.website || ''].filter(Boolean).forEach(function (t) { doc.text(t, R, ry, { align: 'right' }); ry += 3.7; });
            doc.setFillColor.apply(doc, BLUE); doc.rect(L, 34.5, R - L - 34, 1.1, 'F'); doc.setFillColor.apply(doc, GREEN); doc.rect(R - 34, 34.5, 34, 1.1, 'F');
        }
        function newPage() { if (!first) doc.addPage(); first = false; letterhead(); y = TOP; }
        function need(h) { if (y + h > BOT) newPage(); }
        function write(text, opt) {
            opt = opt || {}; font(opt.bold ? 'bold' : 'normal', opt.size || 10.2, opt.col);
            var x = L + (opt.indent || 0), lines = doc.splitTextToSize(text, R - x);
            lines.forEach(function (ln, i) { need(LH); if (opt.bullet && i === 0) doc.text('•', x - 3.6, y); doc.text(ln, x, y); y += opt.lh || LH; });
        }
        function gap(h) { y += h; }
        function para(p) {
            var lines = p.split('\n');
            if (lines.every(function (l) { return /^- /.test(l); })) { lines.forEach(function (l) { write(l.slice(2), { indent: 5, bullet: true }); gap(1.1); }); gap(1.8); return; }
            var c = clause(p);
            if (c) { need(LH * 2.2); write(c.head, { bold: true }); gap(0.4); write(c.rest); gap(2.6); return; }
            lines.forEach(function (l) { write(l); }); gap(2.6);
        }
        function title(t) { font('normal', 9, MUTED); doc.text(date, L, y); doc.text('Ref: ' + d.ref, R, y, { align: 'right' }); gap(9); font('bold', 14.5); doc.splitTextToSize(t, R - L).forEach(function (ln) { doc.text(ln, L, y); y += 6.6; }); gap(3.4); }
        function company(x, withDate) {
            var w = 44, h = w * (cache.sigRatio || 0.33); need(h + 16); doc.addImage(sig, 'PNG', x, y - 2, w, h); y += h;
            font('bold', 10.2); doc.text(org.signatory_name || 'Ayodele Odugbile', x, y + 2); font('normal', 9, MUTED); doc.text((org.signatory_title || 'Founder') + ', ' + legal(org), x, y + 6.6);
            if (withDate) doc.text('Date: ' + date, x, y + 11); y += withDate ? 14 : 10;
        }
        function internSig(x) { if (!d.intern_sig) return; var r = d.intern_ratio || 0.3, w = 58, h = w * r; if (h > 12) { h = 12; w = h / r; } doc.addImage(d.intern_sig, 'PNG', x + 1, y - h - 0.6, w, h); }
        function internDate(x) { if (!d.intern_sig) return; font('normal', 10.2); doc.text(d.intern_date || fmtDate(), x + 1, y - 1.6); }
        function line(x, w, label) { doc.setDrawColor.apply(doc, INK); doc.setLineWidth(0.3); doc.line(x, y, x + w, y); font('normal', 8.2, MUTED); doc.text(label, x, y + 4); }

        // Offer letter
        newPage(); title('Offer of internship: ' + d.role_title);
        paras(d.letter).forEach(para);
        need(40); write('Yours sincerely,'); gap(1); company(L, false);
        need(46); gap(5); doc.setDrawColor.apply(doc, LINE); doc.setLineWidth(0.3); doc.line(L, y, R, y); gap(7);
        write('Acceptance', { bold: true, size: 11 }); gap(1.2); write('I, ' + (d.name || '______________________') + ', accept this offer and its conditions.'); gap(13);
        internSig(L); internDate(L + 92); line(L, 70, 'Signature'); line(L + 92, 50, 'Date'); gap(8);
        if (d.intern_sig) { gap(1); write('Signed electronically by ' + (d.name || 'the candidate') + ' on the Open Fraud Labs candidate portal.', { size: 7.8, col: MUTED, lh: 4 }); }

        // Internship agreement
        if (d.agreement) {
            newPage(); title('Internship agreement');
            paras(d.agreement).forEach(para);
            need(64); gap(4);
            var y0 = y; font('bold', 10.2); doc.text('Signed for the Company', L, y); doc.text('Signed by the Intern', L + 92, y); y += 6;
            var ys = y; company(L, true); var yEnd = y;
            y = ys + 16; internSig(L + 92); line(L + 92, 70, 'Signature'); y += 10; font('bold', 10.2); doc.text(d.name || '', L + 92, y + 1); y += 12; internDate(L + 92); line(L + 92, 50, 'Date');
            if (d.intern_sig) { font('normal', 7.8, MUTED); doc.text('Signed electronically on the candidate portal.', L + 92, y + 9); y += 4; }
            y = Math.max(yEnd, y + 8, y0);
        }
        var n = doc.getNumberOfPages();
        for (var p = 1; p <= n; p++) {
            doc.setPage(p); doc.setDrawColor.apply(doc, LINE); doc.setLineWidth(0.3); doc.line(L, 281, R, 281);
            font('normal', 7.4, MUTED); doc.text(doc.splitTextToSize(footLine(org), R - L - 26)[0], L, 285.4); doc.text('Page ' + p + ' of ' + n, R, 285.4, { align: 'right' });
        }
        return doc;
    }
    function fileName(d) { return 'Open Fraud Labs offer and agreement - ' + String(d.name || 'candidate').replace(/[^\wÀ-ɏḀ-ỿ .-]+/g, '').trim() + '.pdf'; }

    // ---------- Signature pad: draw with a finger, pen or mouse
    function pad(box) {
        var c = document.createElement('canvas'); c.className = 'sig-pad'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Draw your signature here'); box.appendChild(c);
        var x = c.getContext('2d'), drawing = false, dirty = false, last = null, dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
        function size() { var w = c.clientWidth || 300, h = c.clientHeight || 150; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#10214D'; x.lineWidth = 2.4; dirty = false; }
        function pt(e) { var r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
        c.addEventListener('pointerdown', function (e) { e.preventDefault(); drawing = true; last = pt(e); try { c.setPointerCapture(e.pointerId); } catch (err) {} x.beginPath(); x.arc(last.x, last.y, 1.2, 0, Math.PI * 2); x.fillStyle = '#10214D'; x.fill(); dirty = true; });
        c.addEventListener('pointermove', function (e) { if (!drawing) return; e.preventDefault(); var p = pt(e); x.beginPath(); x.moveTo(last.x, last.y); x.lineTo(p.x, p.y); x.stroke(); last = p; });
        ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { c.addEventListener(n, function () { drawing = false; }); });
        size();
        return {
            isEmpty: function () { return !dirty; },
            clear: function () { size(); },
            data: function () {
                var px = x.getImageData(0, 0, c.width, c.height).data, x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
                for (var yy = 0; yy < c.height; yy++) for (var xx = 0; xx < c.width; xx++) if (px[(yy * c.width + xx) * 4 + 3] > 8) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; }
                if (x1 < 0) return null;
                var m = Math.round(4 * dpr); x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(c.width - 1, x1 + m); y1 = Math.min(c.height - 1, y1 + m);
                var o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
                return { png: o.toDataURL('image/png'), ratio: o.height / o.width, small: o.width < 40 * dpr };
            }
        };
    }

    window.OFLDoc = { html: html, pdf: pdf, fileName: fileName, pad: pad, today: function () { return fmtDate(); } };
})();
