/* Staff bar: keeps staff connected to the staff dashboard on pages that live outside it.
   Shows a clear way back, where the page sits in the menu, and the same grouped menu as a drop-down. */
(function () {
    if (!window.OFL || !OFL.sb) return;
    var NAV = [
        ['Home', [['/academy/admin/#overview-sec', 'Overview'], ['/academy/staff/review/', 'Performance tracker'], ['/academy/staff/', 'Pay, earnings and leave'], ['/academy/admin/#org-sec', 'Organogram']]],
        ['Admissions', [['/academy/admin/invites/', 'Cohort 2 invitations and applications', 'manage_invites'], ['/academy/admin/referrals/', 'Cohort 2 referrals', 'manage_invites'], ['/academy/admin/#app-sec', 'Founding Cohort applications', 'manage_applications'], ['/academy/admin/#inc-sec', 'Signed up, not applied', 'manage_applications']]],
        ['Learners', [['/academy/admin/#learners-sec', 'All learners', 'view_people'], ['/academy/admin/#prog-sec', 'Cohort progress', 'track_progress'], ['/academy/admin/#reviews-sec', 'Project reviews', 'review'], ['/academy/admin/meetings/', '1-to-1 meetings', 'manage_tutoring'], ['/academy/admin/#sch-sec', 'Scholarships', 'manage_scholarships']]],
        ['Courses and content', [['/academy/admin/#courses-sec', 'Courses and lessons', 'manage_content'], ['/academy/admin/#doc-sec', 'Documents', 'view_stats']]],
        ['Hiring and team', [['/academy/admin/#roles-sec', 'Internship applications', 'manage_applications'], ['/academy/admin/positions/', 'Positions (careers page)', 'manage_applications'], ['/academy/admin/#staff-sec', 'Staff and roles', 'view_staff'], ['/academy/admin/pay/', 'Staff pay and leave', 'pay_or_leave'], ['/academy/staff/review/', 'Performance tracker'], ['/academy/admin/rewards/', 'Rewards', 'manage_rewards'], ['/academy/team/', 'Team calendar']]],
        ['Messages', [['/academy/admin/messages/', 'Email learners', 'send_messages'], ['/academy/chat/', 'Learner chat'], ['/newsletter/', 'Fraud Watch newsletter']]],
        ['Reports and money', [['/academy/admin/#funnel-sec', 'Lesson funnel', 'view_stats'], ['/academy/admin/#who-sec', 'Who is learning', 'view_stats'], ['/academy/admin/#finance-sec', 'Finance', 'view_finance']]],
        ['Products', [['/checkam/', 'CheckAm: check a scam'], ['/checkam/admin/', 'CheckAm admin', 'manage_roles']]]];
    var CAPS = { manage_roles: ['owner'], review: ['owner', 'admin', 'reviewer', 'instructor'], view_people: ['owner', 'admin', 'reviewer', 'hr'], view_staff: ['owner', 'admin', 'hr'], view_finance: ['owner', 'finance'],
        manage_scholarships: ['owner', 'admin', 'scholarship'], manage_content: ['owner', 'admin', 'instructor'], manage_applications: ['owner', 'admin', 'hr'], track_progress: ['owner', 'admin', 'hr', 'instructor'], organise_meetings: ['owner', 'admin', 'hr'], pay_or_leave: ['owner', 'finance', 'admin'], send_messages: ['owner', 'admin', 'hr'],
        view_stats: ['owner', 'admin', 'reviewer', 'analyst', 'finance', 'hr', 'scholarship', 'instructor'], manage_checklists: ['owner'], manage_rewards: ['owner'], manage_invites: ['owner'], manage_tutoring: ['owner', 'admin', 'instructor'] };
    var CSS = '.sbar{position:sticky;top:0;z-index:49;background:#0E1A2B;color:#C9D4EA;border-bottom:1px solid #1B2A44}' +
        '.sbar__in{display:flex;align-items:center;gap:.75rem 1rem;flex-wrap:wrap;padding-block:.55rem}' +
        '.sbar__back{display:inline-flex;align-items:center;gap:.45rem;min-height:40px;padding:.45rem .95rem;border-radius:10px;background:#2453E6;color:#fff;font-weight:700;font-size:.92rem;text-decoration:none;white-space:nowrap;transition:background-color .15s,transform .15s}' +
        '.sbar__back:hover{background:#1A3DB0;color:#fff;transform:translateX(-2px)}' +
        '.sbar__back:focus-visible,.sbar__go:focus-visible{outline:2px solid #8FA3FF;outline-offset:2px}' +
        '.sbar__trail{flex:1;min-width:0;font-size:.8rem;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:#8FA0BD;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
        '.sbar__trail b{color:#fff}' +
        '.sbar__go{min-height:40px;max-width:100%;padding:.4rem .7rem;border-radius:10px;border:1px solid rgba(255,255,255,.22);background:#18294A;color:#fff;font:600 .9rem "IBM Plex Sans",system-ui,sans-serif}' +
        '@media(max-width:640px){.sbar__trail{flex-basis:100%;order:3}.sbar__go{flex:1;min-width:0}}';
    async function run() {
        var user; try { user = await OFL.getUser(); } catch (e) { return; }
        if (!user) return;
        var role = null, mine = [];
        try { role = (await OFL.sb.rpc('my_staff_role')).data; } catch (e) {}
        if (!role) return;
        try { if (role !== 'owner') OFL.sb.rpc('staff_log_visit', { p_path: location.pathname, p_title: (document.title || '').split('|')[0].trim() }); } catch (e) {}
        try { var mc = await OFL.sb.rpc('my_staff_caps'); if (!mc.error && Array.isArray(mc.data)) mine = mc.data; } catch (e) {}
        function can(c) { return !c || mine.indexOf(c) >= 0 || (CAPS[c] || []).indexOf(role) >= 0; }
        var el = OFL.el, here = location.pathname.replace(/index\.html$/, ''), at = null;
        var go = el('select', { class: 'sbar__go', 'aria-label': 'Go to another staff page' }, el('option', { value: '', text: 'Go to another page…' }));
        NAV.forEach(function (g) {
            var og = el('optgroup', { label: g[0] });
            g[1].forEach(function (it) {
                if (it[0] === here) at = [g[0], it[1]];
                if (!can(it[2])) return;
                og.appendChild(el('option', { value: it[0], text: it[1] + (it[0] === here ? ' (this page)' : '') }));
            });
            if (og.children.length) go.appendChild(og);
        });
        go.addEventListener('change', function () { if (go.value && go.value !== here) location.href = go.value; });
        var trail = el('span', { class: 'sbar__trail' });
        if (at) { trail.appendChild(document.createTextNode('Staff dashboard › ' + at[0] + ' › ')); trail.appendChild(el('b', { text: at[1] })); }
        else trail.textContent = 'Staff dashboard';
        var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
        var bar = el('div', { class: 'sbar', role: 'navigation', 'aria-label': 'Staff dashboard' },
            el('div', { class: 'ac-wrap sbar__in' }, el('a', { class: 'sbar__back', href: '/academy/admin/' }, '← Back to staff dashboard'), trail, go));
        var header = document.querySelector('.ac-header');
        if (header && header.parentNode) { header.parentNode.insertBefore(bar, header.nextSibling); bar.style.top = header.offsetHeight + 'px'; window.addEventListener('resize', function () { bar.style.top = header.offsetHeight + 'px'; }); }
        else document.body.insertBefore(bar, document.body.firstChild);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
