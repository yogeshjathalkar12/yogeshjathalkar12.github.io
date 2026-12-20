// Prices on this page are written in rupees (the base, and what shows with scripts off). India sees rupees; everywhere else sees US dollars.
// "India" = the visitor's device time zone is Asia/Kolkata (or, with no time zone, an -IN language): nothing is sent anywhere to find out.
// A visitor can always switch with the buttons under the title, and the choice is remembered on this device.
// The dollar amounts are fixed list prices (about 95 rupees to a dollar, rounded), NOT converted live, so a price never changes between visits.
(function () {
  var USD = { 0: 0, 3000: 32, 5000: 55, 10000: 105, 15000: 160, 40000: 420, 75000: 800, 125000: 1300, 150000: 1600, 400000: 4200 };

  function inIndia() {
    try {
      var zone = (Intl.DateTimeFormat().resolvedOptions().timeZone || '');
      if (zone) return /^Asia\/(Kolkata|Calcutta)$/.test(zone);
    } catch (e) { /* fall through */ }
    return /-IN$/i.test(navigator.language || '');
  }

  function text(inr, currency) {
    if (currency === 'USD') {
      var usd = Object.prototype.hasOwnProperty.call(USD, inr) ? USD[inr] : Math.round(inr / 95);
      return '$' + usd.toLocaleString('en-US');
    }
    return '₹' + inr.toLocaleString('en-IN');
  }

  function apply(currency) {
    var nodes = document.querySelectorAll('.px[data-inr]');
    for (var i = 0; i < nodes.length; i++) nodes[i].textContent = text(Number(nodes[i].getAttribute('data-inr')), currency);
    var buttons = document.querySelectorAll('.cur-switch button');
    for (var j = 0; j < buttons.length; j++) buttons[j].setAttribute('aria-pressed', buttons[j].getAttribute('data-cur') === currency ? 'true' : 'false');
    var note = document.getElementById('curNote');
    if (note) note.textContent = currency === 'USD' ? 'Prices in US dollars' : 'Prices in Indian rupees';
    document.documentElement.setAttribute('data-currency', currency);
  }

  function start() {
    var saved = null;
    try { saved = localStorage.getItem('raptor-currency'); } catch (e) { /* private mode */ }
    apply(saved === 'USD' || saved === 'INR' ? saved : (inIndia() ? 'INR' : 'USD'));
    var buttons = document.querySelectorAll('.cur-switch button');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].addEventListener('click', function (e) {
        var currency = e.currentTarget.getAttribute('data-cur');
        try { localStorage.setItem('raptor-currency', currency); } catch (err) { /* ignore */ }
        apply(currency);
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
