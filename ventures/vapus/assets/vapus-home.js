/* Vapus home page: the example record. Everything here lives in this page only; nothing is saved or sent. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var el = function (t, c, x) { var n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; };
  var stage = window.VapusStage || (window.VapusStage = { severity: 4, pulse: function () {}, layer: function () {}, whole: function () {}, kick: function () {} });
  var S = function () { return window.VapusStage || stage; };
  var entries = [{ text: 'Knee sore after the stairs', sev: 3, when: '9 days ago' }], touched = false;
  function draw(fresh) {
    var ol = $('entries'); ol.textContent = '';
    entries.slice(0, 3).forEach(function (e, i) { var li = el('li', fresh && !i ? 'new' : ''); li.append(el('b', '', e.text), el('span', '', e.when), el('em', '', e.sev + '/10')); ol.append(li); });
    $('episode').textContent = entries.length > 1 ? entries.length + ' entries, one episode.' : 'Entries within 15 days join into one episode.';
  }
  function add(text, sev) { entries.unshift({ text: text, sev: sev, when: 'Today' }); if (entries.length > 5) entries.length = 5; touched = true; draw(true); }
  $('logForm').addEventListener('submit', function (e) { e.preventDefault(); var t = $('logText').value.trim(); if (!t) { $('logText').focus(); return; } add(t, +$('logSev').value); $('logText').value = ''; $('logText').placeholder = 'Add another'; });
  function sev() { var v = +$('logSev').value; $('sevOut').textContent = v; $('logSev').style.setProperty('--v', (v - 1) / 9 * 100 + '%'); S().severity = v; S().kick(); }
  $('logSev').addEventListener('input', sev);
  draw(); sev();

  $('film').addEventListener('click', function () { var o = this.getAttribute('aria-expanded') !== 'true'; this.setAttribute('aria-expanded', o); });
  $('readBtn').addEventListener('click', function () { var o = $('values').hidden; $('values').hidden = !o; this.setAttribute('aria-expanded', o); this.textContent = o ? 'Close' : 'Read values'; });

  var meds = [].slice.call(document.querySelectorAll('[data-med]'));
  meds.forEach(function (m) { m.addEventListener('change', function () { var n = meds.filter(function (x) { return x.checked; }).length; $('medNote').textContent = n ? n + ' of 3 taken today.' : 'Tick what you took today.'; if (m.checked) S().pulse(); }); });

  $('mkLink').addEventListener('click', function () {
    var on = {}, box = $('seenBody'); document.querySelectorAll('#make [type=checkbox]').forEach(function (c) { on[c.value] = c.checked; });
    box.textContent = '';
    if (!on.t && !on.m && !on.d) { this.textContent = 'Choose at least one thing'; return; } this.textContent = 'Create link';
    function part(title, rows) { var d = el('div', 'part'); d.append(el('h3', '', title)); rows.forEach(function (r) { var p = el('p'); p.append(el('b', '', r[0]), el('span', '', r[1])); d.append(p); }); box.append(d); }
    if (on.t) part('Timeline', entries.slice(0, 2).map(function (e) { return [e.text, e.when + ', ' + e.sev + '/10']; }));
    if (on.m) part('Medications', meds.map(function (m) { var a = m.dataset.med.split(', '); return [a[0], m.checked ? 'taken today' : a[1]]; }));
    if (on.d) part('Documents', [['Right knee', 'Scan'], ['Blood test', 'Lab report']]);
    $('seenExp').textContent = 'Stops working in ' + document.querySelector('[name=exp]:checked').value;
    $('make').hidden = true; $('seen').hidden = false; $('seen').classList.remove('dead'); $('revoke').textContent = 'Revoke';
  });
  $('revoke').addEventListener('click', function () {
    if ($('seen').classList.contains('dead')) { $('seen').hidden = true; $('make').hidden = false; return; }
    $('seen').classList.add('dead'); $('seenExp').textContent = 'This link no longer works.'; this.textContent = 'Make another';
  });
  // someone who scrolls past the note without pressing the button still gets a complete story
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es, o) { if (es[0].isIntersecting) { if (!touched) { add('Knee swollen this morning', +$('logSev').value); $('logText').value = ''; $('logText').placeholder = 'Add another'; } o.disconnect(); } }, { threshold: 0.3 }).observe($('c-docs'));

  var peel = document.querySelectorAll('[data-layer]');
  peel.forEach(function (b) { b.addEventListener('click', function () {
    var on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); var r = S().layer(b.dataset.layer, on);
    if (r && r.then) { b.classList.add('wait'); r.then(function () { b.classList.remove('wait'); }); }
  }); });
  document.addEventListener('vapus:part', function (e) { $('whole').hidden = !e.detail; $('look').classList.toggle('near', !!e.detail); });
  $('whole').addEventListener('click', function () { S().whole(); this.hidden = true; $('look').classList.remove('near'); $('part-tag').hidden = true; });

  // who can see what (the three permission levels, a doctor's link, and everyone else)
  var ROLES = [
    ['you', 'You', 'Everything is yours.', 'tmdoasi'],
    ['log', 'A neighbour who helps', 'Log only. They can add for you, and read nothing back.', 'a'],
    ['view', 'Your daughter', 'Log and view. She can add, and read along.', 'tmdoa'],
    ['full', 'Your spouse', 'Full access. They can also invite people and share.', 'tmdoasi'],
    ['doc', 'Your doctor', 'A link you made. Read only, until it expires. The files stay with you.', 'tmd'],
    ['none', 'Anyone else', 'Nothing.', '']
  ];
  var CELLS = [['t', 'Timeline', 'Knee swollen this morning, 6/10'], ['m', 'Medicines', 'Vitamin D3, once a week'], ['d', 'List of documents', 'Right knee scan, Blood test'], ['o', 'The files themselves', 'knee-scan.jpg'], ['a', 'Adding entries', 'Allowed'], ['s', 'Making a share link', 'Allowed'], ['i', 'Inviting people', 'Allowed']];
  var roles = document.querySelector('.roles'), cells = document.querySelector('.cells');
  CELLS.forEach(function (c) { var d = el('div', 'cell'); d.dataset.k = c[0]; var v = el('p', 'v', c[2]); d.append(el('h3', '', c[1]), v, el('p', 'no', 'Closed')); cells.append(d); });
  function role(r) {
    roles.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.r === r[0]); });
    $('say').textContent = r[2]; cells.querySelectorAll('.cell').forEach(function (c) { var ok = r[3].indexOf(c.dataset.k) >= 0; c.classList.toggle('shut', !ok); c.children[1].setAttribute('aria-hidden', !ok); });
  }
  ROLES.forEach(function (r) { var b = el('button', '', r[1]); b.type = 'button'; b.dataset.r = r[0]; b.addEventListener('click', function () { role(r); }); roles.append(b); });
  role(ROLES[4]);
})();
