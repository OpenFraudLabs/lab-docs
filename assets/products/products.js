/* Products page: menu, live CheckAm numbers, Threat Brief sign-up, anonymous visit count.
   Talks only to the CheckAm database through public, rate-limited functions that return totals, plus the public news headlines feed. */
(function () {
  'use strict';
  // Refuse to run inside another site's frame (clickjacking protection; GitHub Pages cannot send frame headers).
  if (window.top !== window.self) { try { window.top.location = window.self.location.href; } catch (e) { document.documentElement.hidden = true; } return; }

  var API = 'https://ifbkvqazedhghtguanjf.supabase.co/rest/v1/rpc/', K = 'sb_publishable_9I-s_mRycqI_gv4i7mXN4Q_l0zph5nq';
  function rpc(fn, body) {
    return fetch(API + fn, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: K, Authorization: 'Bearer ' + K }, body: JSON.stringify(body || {}), credentials: 'omit', referrerPolicy: 'strict-origin-when-cross-origin' })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error((j && j.message) || 'Request failed'); return j; }); });
  }
  function $(id) { return document.getElementById(id); }

  // Mobile menu
  var btn = document.querySelector('.menu-btn'), nav = $('nav');
  if (btn && nav) btn.addEventListener('click', function () {
    var open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open)); btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    nav.classList.toggle('open', open);
  });

  // Live numbers (totals only)
  var fmt = function (n) { return Number(n || 0).toLocaleString('en-NG'); };
  rpc('checkam_public_stats').then(function (s) {
    if (!s || typeof s !== 'object') return;
    // Real counts only. Each box shows a usage count once it is big enough to be meaningful,
    // and until then a different true figure about what CheckAm covers.
    function put(i, n, label) { $('n-' + i).textContent = fmt(n); $('n-' + i + '-l').textContent = label; }
    if (Number(s.checks) >= 1000) put(1, s.checks, 'Scam checks run'); else put(1, s.scam_types, 'Scam types CheckAm recognises');
    if (Number(s.reports) >= 100) put(2, s.reports, 'Scam reports received'); else put(2, s.alerts_tracked, 'Scam and cyber alerts tracked');
    if (Number(s.multi_reported) >= 25) put(3, s.multi_reported, 'Accounts reported by 2 or more people');
  }).catch(function () { $('n-note').textContent = 'Live numbers could not load right now.'; });

  // Latest scam alerts: public news headlines (title, link, short summary) from the CheckAm news feed.
  var al = $('alert-list');
  if (al) {
    var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var ago = function (d) { var h = Math.round((Date.now() - new Date(d)) / 36e5); return h < 1 ? 'Just now' : h < 24 ? h + 'h ago' : Math.round(h / 24) + 'd ago'; };
    fetch('https://ifbkvqazedhghtguanjf.supabase.co/rest/v1/scam_news?select=title,url,summary,source,published_at,categories,region&hidden=is.false&order=published_at.desc&limit=6',
      { headers: { apikey: K, Authorization: 'Bearer ' + K }, credentials: 'omit' })
      .then(function (r) { if (!r.ok) throw new Error('news'); return r.json(); })
      .then(function (rows) {
        if (!rows.length) { al.innerHTML = '<p class="alerts-note">No alerts yet. Check back soon.</p>'; return; }
        al.innerHTML = rows.map(function (n) {
          var url = /^https?:\/\//.test(n.url || '') ? n.url : '/checkam/news/';
          return '<article class="alert"><div class="meta"><b>' + esc(n.source) + '</b><span>' + ago(n.published_at) + '</span></div>' +
            '<h3><a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(n.title) + '</a></h3>' + (n.summary ? '<p>' + esc(n.summary) + '</p>' : '') +
            '<div class="tags">' + (n.region && n.region !== 'Global' ? '<span class="ng">' + esc(n.region) + '</span>' : '') + (n.categories || []).slice(0, 2).map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + '</div></article>';
        }).join('');
      })
      .catch(function () { al.innerHTML = '<p class="alerts-note">Alerts could not load right now. <a href="/checkam/news/">Open the scam alerts page</a>.</p>'; });
  }

  // Threat Brief sign-up (double opt-in: a confirmation email is sent first)
  var f = $('brief-form');
  if (f) f.addEventListener('submit', function (e) {
    e.preventDefault();
    var email = $('brief-email').value.trim(), msg = $('brief-msg'), b = f.querySelector('button[type=submit]');
    msg.hidden = false; msg.className = 'msg';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg.className = 'msg err'; msg.textContent = 'Please enter a valid email address.'; return; }
    b.disabled = true; b.textContent = 'Sending…';
    var q = new URLSearchParams(location.search);
    rpc('brief_subscribe', { p_email: email, p_source: (q.get('utm_source') || 'products').slice(0, 60), p_website: $('brief-hp').value || null })
      .then(function () { msg.textContent = 'Almost done. Check your inbox for a confirmation email and tap the button in it.'; f.reset(); })
      .catch(function (err) { msg.className = 'msg err'; msg.textContent = err.message || 'Could not subscribe right now. Please try again.'; })
      .then(function () { b.disabled = false; b.textContent = 'Subscribe'; });
  });

  // Anonymous visit count: no cookies, no IP, a random code in this browser.
  var vid = null; try { vid = localStorage.getItem('ckv'); if (!vid) { vid = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2)); localStorage.setItem('ckv', vid); } } catch (e) {}
  var q2 = new URLSearchParams(location.search), ref = '';
  try { ref = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : ''; } catch (e) {}
  var src = q2.get('utm_source') || (/linkedin|lnkd/.test(ref) ? 'linkedin' : /facebook|fb\./.test(ref) ? 'facebook' : /openfraudlabs/.test(ref) ? 'openfraudlabs' : /google\./.test(ref) ? 'google' : ref) || 'direct';
  rpc('log_visit', { p_event: 'view', p_path: location.pathname, p_source: src.slice(0, 40), p_ref: ref || null, p_vid: vid }).catch(function () {});
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href*="wa.me"]'); if (!a) return;
    rpc('log_visit', { p_event: 'wa_click', p_path: location.pathname, p_source: src.slice(0, 40), p_ref: ref || null, p_vid: vid }).catch(function () {});
  });
})();
