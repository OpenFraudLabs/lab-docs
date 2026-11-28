/* Academic integrity guard: blocks copy, cut, paste and drag-and-drop inside assessed areas and keeps a record.
   OFLGuard.protect(selector, area)   area is 'quiz', 'code' or 'project'. */
(function () {
    var zones = [], last = {}, MSG = {
        paste: 'Pasting is switched off here. Please type your own answer.',
        drop: 'Dragging text in is switched off here. Please type your own answer.',
        copy: 'Copying is switched off here.', cut: 'Copying is switched off here.' };
    function qs(k) { return new URLSearchParams(location.search).get(k); }
    function zoneOf(node) {
        if (node && node.nodeType !== 1) node = node.parentElement;
        for (var i = 0; node && i < zones.length; i++) if (node.closest(zones[i].sel)) return zones[i];
        return null;
    }
    function hit(e, kind) {
        var z = zoneOf(e.target); if (!z) return;
        if ((kind === 'copy' || kind === 'cut') && z.pasteOnly) return;
        e.preventDefault(); e.stopPropagation();
        var now = Date.now(), key = z.area + kind;
        if (window.OFL && OFL.toast && (!last.toast || now - last.toast > 2500)) { last.toast = now; OFL.toast(MSG[kind], 'error'); }
        if (last[key] && now - last[key] < 3000) return; last[key] = now;
        try { if (window.OFL && OFL.sb) OFL.sb.rpc('integrity_log', { p_area: z.area, p_kind: kind, p_course: qs('course') || 'data-science', p_lesson: parseInt(qs('n') || '', 10) || null }).then(function () {}, function () {}); } catch (err) {}
    }
    ['copy', 'cut', 'paste', 'drop'].forEach(function (k) { document.addEventListener(k, function (e) { hit(e, k); }, true); });
    document.addEventListener('beforeinput', function (e) { if (e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop' || e.inputType === 'insertFromYank') hit(e, e.inputType === 'insertFromDrop' ? 'drop' : 'paste'); }, true);
    document.addEventListener('dragstart', function (e) { var z = zoneOf(e.target); if (z && !z.pasteOnly) e.preventDefault(); }, true);
    document.addEventListener('contextmenu', function (e) { if (zoneOf(e.target)) e.preventDefault(); }, true);
    window.OFLGuard = { protect: function (sel, area, opt) { zones.push({ sel: sel, area: area, pasteOnly: !!(opt && opt.pasteOnly) }); } };
})();
