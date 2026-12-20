// What the web Home says, as pure functions over plain data (the page fetches; these decide), so they can be tested.
// The same ideas as the PC app's Home (raptor-ui/src/pages/home/homeData.js): counts and money from the real records, nothing guessed.
import type { PipelineStage } from './pipelineStages';

const DAY = 86400000;
export const STUCK_DAYS = 14;

export interface HomeDeal { id: string; title?: string | null; stage: string; value?: number | string | null; created_at?: string; updated_at?: string; companies?: { name?: string } | null }

const kindOf = (stages: PipelineStage[], key: string): 'open' | 'won' | 'lost' => {
  const st = stages.find((s) => s.key === key);
  if (st) return st.type;
  return key === 'won' ? 'won' : key === 'lost' ? 'lost' : 'open';
};

/** Open deals nobody has touched for `days` days, longest first. */
export function stuckDeals(deals: HomeDeal[], stages: PipelineStage[], now = Date.now(), days = STUCK_DAYS) {
  return deals
    .filter((d) => kindOf(stages, d.stage) === 'open')
    .map((d) => ({ id: d.id, title: d.title || 'Untitled deal', days: Math.floor((now - new Date(d.updated_at || d.created_at || now).getTime()) / DAY) }))
    .filter((d) => Number.isFinite(d.days) && d.days >= days)
    .sort((a, b) => b.days - a.days);
}

/** Open deals, what they are worth, where they sit, and what was won this month. */
export function pipelineSnapshot(deals: HomeDeal[], stages: PipelineStage[], now = new Date()) {
  const val = (d: HomeDeal) => Number(d.value) || 0;
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const rows = new Map<string, { count: number; value: number }>();
  let open = 0; let openValue = 0; let wonCount = 0; let wonValue = 0;
  for (const d of deals) {
    const k = kindOf(stages, d.stage);
    if (k === 'open') {
      open += 1; openValue += val(d);
      const r = rows.get(d.stage) || { count: 0, value: 0 };
      r.count += 1; r.value += val(d); rows.set(d.stage, r);
    } else if (k === 'won') {
      const t = new Date(d.updated_at || d.created_at || 0).getTime();
      if (Number.isFinite(t) && t >= monthStart) { wonCount += 1; wonValue += val(d); }
    }
  }
  const openStages = stages.filter((s) => s.type === 'open').sort((a, b) => (a.pipeline_id || '').localeCompare(b.pipeline_id || '') || a.sort_order - b.sort_order);
  const known = new Set(openStages.map((s) => s.key));
  const list = openStages.map((s) => ({ key: s.key, label: s.label || s.key, ...(rows.get(s.key) || { count: 0, value: 0 }) }));
  rows.forEach((r, key) => { if (!known.has(key)) list.push({ key, label: key, ...r }); });
  return { open, openValue, stages: list, wonCount, wonValue, total: deals.length };
}

export const todayLabel = (d = new Date()) => d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
