// "Go to" (Ctrl+K / Cmd+K): finding a screen by typing. Pure, so it can be tested. The same rules as the PC app's goToLogic.js.
export interface Destination { label: string; group: string; path: string; keywords?: string }

const words = (s: string | undefined) => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/** Destinations that fit what was typed: every typed word must start a word of the label, group or keywords. Best first, at most `limit`. */
export function matchDestinations(query: string, list: Destination[], limit = 8): Destination[] {
  const q = words(query);
  if (!q.length) return list.slice(0, limit);
  const scored: { d: Destination; score: number; index: number }[] = [];
  list.forEach((d, index) => {
    const label = words(d.label);
    const rest = words(`${d.group} ${d.keywords || ''}`);
    let score = 0;
    for (const t of q) {
      if (label[0] && label[0].startsWith(t)) score += 0;
      else if (label.some((w) => w.startsWith(t))) score += 1;
      else if (rest.some((w) => w.startsWith(t))) score += 3;
      else return;
    }
    scored.push({ d, score, index });
  });
  return scored.sort((a, b) => a.score - b.score || a.index - b.index).slice(0, limit).map((x) => x.d);
}
