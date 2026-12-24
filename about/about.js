// Lamp and phone menu, shared with the home page (same saved lamp).
(function () {
  var lamp = document.getElementById('lamp'), top = document.querySelector('.top'), btn = document.querySelector('.menu-btn');
  function light(on) { document.body.classList.toggle('dark-mode', on); lamp.setAttribute('aria-pressed', on); }
  try { light(localStorage.getItem('so-lamp') === 'on'); } catch (e) {}
  lamp.addEventListener('click', function () { if (lamp.classList.contains('pulled')) return; lamp.classList.add('pulled'); setTimeout(function () { var on = !document.body.classList.contains('dark-mode'); light(on); try { localStorage.setItem('so-lamp', on ? 'on' : 'off'); } catch (e) {} lamp.classList.remove('pulled'); }, 230); });
  function menu(on) { top.classList.toggle('menu', on); btn.setAttribute('aria-expanded', on); btn.textContent = on ? 'Close' : 'Menu'; }
  btn.addEventListener('click', function () { menu(!top.classList.contains('menu')); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') menu(false); });
  function solid() { top.classList.toggle('solid', scrollY > 10); } solid(); addEventListener('scroll', solid, { passive: true });
})();
