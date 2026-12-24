// Top bar of the Coral inner pages: free tools menu, phone menu, light and dark.
(function () {
  var $ = function (i) { return document.getElementById(i); }, root = document.documentElement;
  var links = $('navLinks'), menu = $('menuBtn'), more = $('toolsBtn'), drop = $('toolsMenu'), theme = $('themeToggle');
  function setDrop(o) { drop.hidden = !o; more.setAttribute('aria-expanded', o); }
  function setMenu(o) { links.classList.toggle('open', o); menu.setAttribute('aria-expanded', o); if (!o) setDrop(false); }
  more.addEventListener('click', function () { setDrop(drop.hidden); });
  menu.addEventListener('click', function () { setMenu(!links.classList.contains('open')); });
  document.addEventListener('click', function (e) { if (!e.target.closest('.c-bar')) setMenu(false); else if (!e.target.closest('.c-more')) setDrop(false); });
  document.addEventListener('keydown', function (e) { if (e.key !== 'Escape') return; if (!drop.hidden) { setDrop(false); more.focus(); } else if (links.classList.contains('open')) { setMenu(false); menu.focus(); } });
  var dark = function () { return root.getAttribute('data-theme') === 'dark'; };
  theme.setAttribute('aria-pressed', dark());
  theme.addEventListener('click', function () { var d = !dark(); root.setAttribute('data-theme', d ? 'dark' : 'light'); theme.setAttribute('aria-pressed', d); try { localStorage.setItem('basis-theme', d ? 'dark' : 'light'); } catch (e) {} });
})();
