// Lamp and phone menu of the RTA inner pages.
(function () {
  var lamp = document.getElementById('rLamp'), menu = document.getElementById('rMenu'), links = document.getElementById('rLinks');
  function light(on) { document.body.classList.toggle('dark-mode', on); lamp.setAttribute('aria-pressed', on); }
  try { light(sessionStorage.getItem('rta-lamp') === 'on'); } catch (e) {}
  lamp.addEventListener('click', function () { var on = !document.body.classList.contains('dark-mode'); light(on); try { sessionStorage.setItem('rta-lamp', on ? 'on' : 'off'); } catch (e) {} });
  function open(o) { links.classList.toggle('open', o); menu.setAttribute('aria-expanded', o); menu.textContent = o ? 'Close' : 'Menu'; }
  menu.addEventListener('click', function () { open(!links.classList.contains('open')); });
  links.addEventListener('click', function () { open(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && links.classList.contains('open')) { open(false); menu.focus(); } });
})();
