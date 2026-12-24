/* The Raptor chat helper. Its answers are in the page, in <template id="raptorAnswers">: one <div data-q="question"> per answer.
   What a visitor types is only ever inserted as text. */
(() => {
  const $ = (id) => document.getElementById(id);
  const box = $('pro-speech-bubble'), log = $('pro-chat-history'), input = $('pro-user-input');
  const answers = [...$('raptorAnswers').content.children].map((el) => ({ id: el.dataset.id, q: el.dataset.q || '', el }));
  // words that point at each answer; the answer with the most hits wins, the earlier one on a tie
  const HINTS = {
    price: [/\b(price|prices|pricing|cost|costs|plans?|pay|paid|subscription|cheap|expensive|budget|rupees)\b/, /\bhow much\b/, /\b(is it|is raptor|really) free\b/, /^free\b/],
    demo: [/\b(demo|walkthrough|show me)\b/, /\bbook\b.*\b(demo|call|meeting)\b/],
    contact: [/\b(contact|email|phone|support|human|person|help desk|founder|developer)\b/, /\b(talk|speak) to\b/],
    different: [/\b(different|difference|compare|comparison|versus|vs|better|alternative|instead|competitors?)\b/, /\b(apollo|salesforce|outreach|hubspot|zoho|lusha|gong)\b/],
    learning: [/\b(self|retun\w*|retrain\w*|learns?|learning|smarter|improves?|improving|rnn|llm|brain|model)\b/, /\bget(s)? (better|smarter)\b/],
    who: [/\bwho\b.*\b(for|built|use|uses)\b/, /\b(startups?|enterprises?|saas|consultanc\w+|consultants?|real estate|agency|agencies|industry|industries|small business|my (business|company|team))\b/],
    start: [/\b(start|started|begin|install|installation|download|setup|set up|sign ?up|windows|mac|macbook|laptop|trial|onboarding)\b/, /\bhow do i (use|get|try)\b/],
    privacy: [/\b(privacy|private|secure|security|safe|safety|gdpr|confidential|leak|steal)\b/, /\b(my|our|client|customer) data\b/, /\bwhere\b.*\b(stored|kept|saved)\b/],
    sources: [/\b(sources?|data sources?|linkedin|scan|scans|crawl|news|job boards?|find(s)? (leads|prospects|clients|customers))\b/, /\b(leads|prospects|prospecting)\b/, /\bfind\b.*\b(client|customer|lead|prospect)s?\b/, /\bwhere\b.*\b(from|find|get)\b/],
    what: [/\bwhat\b.*\b(is|does|can|do)\b.*\b(raptor|this|it|you)\b/, /\b(explain|overview|features?|about)\b/, /^raptor\W*$/],
    hello: [/^(hi|hii+|hello|hey|namaste|good (morning|afternoon|evening))\b/],
  };
  const ORDER = Object.keys(HINTS), asked = new Set();
  let other = [];
  fetch('/knowledge.json').then((r) => r.json()).then((d) => { other = d; }).catch(() => {});

  function say(who, content) {
    const p = document.createElement('div'); p.className = who + '-msg';
    if (typeof content === 'string') p.textContent = content; else p.append(...content.cloneNode(true).childNodes);
    log.append(p); return p;
  }
  function chips() {
    log.querySelector('.ask-list')?.remove();
    const left = answers.filter((a) => a.q && !asked.has(a.id)); if (!left.length) return;
    const list = document.createElement('div'); list.className = 'ask-list';
    left.forEach((a) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = a.q; b.addEventListener('click', () => { reply(a.q, a); input.focus({ preventScroll: true }); }); list.append(b); });
    log.append(list);
  }
  function find(text) {
    const t = text.toLowerCase().replace(/[’']/g, '').trim();
    const named = t.match(/\b(vapus|shakti|rta|aether)\b/), venture = named && other.find((x) => x.response.toLowerCase().includes(named[1]));
    if (venture) return { text: venture.response };
    let best = null, most = 0;
    for (const id of ORDER) { const n = HINTS[id].reduce((s, re) => s + (t.match(new RegExp(re, 'g')) || []).length, 0); if (n > most) { most = n; best = id; } }
    return answers.find((a) => a.id === (best || 'unknown'));
  }
  function reply(text, known) {
    log.querySelector('.ask-list')?.remove();
    const mine = say('user', text), a = known || find(text);
    if (a.id) asked.add(a.id);
    setTimeout(() => { say('bot', a.text || a.el); chips(); log.scrollTop = mine.offsetTop - log.offsetTop - 8; }, 250);
  }
  function send() { const t = input.value.trim(); if (!t) return; input.value = ''; reply(t); }
  $('pro-send-btn').addEventListener('click', send);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
  const face = $('pro-agent-avatar'), toggle = () => { const open = box.style.display !== 'flex'; box.style.display = open ? 'flex' : 'none'; face.setAttribute('aria-expanded', open); if (open && matchMedia('(hover: hover)').matches) input.focus({ preventScroll: true }); };
  face.tabIndex = 0; face.setAttribute('role', 'button'); face.setAttribute('aria-expanded', 'false'); face.setAttribute('aria-label', 'Ask Raptor a question');
  face.addEventListener('click', toggle);
  face.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { toggle(); face.focus(); } });
  log.addEventListener('click', (e) => { const b = e.target.closest('[data-do=demo]'); if (b) $('navDemo').click(); });
  chips();
})();
