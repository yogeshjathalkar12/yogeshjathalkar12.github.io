import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { type ColumnDef, applyView, cycleSort, displayValue, EMPTY_CHOICE, hasFilters, savedChoice, moveColumn, reconcilePrefs, savePrefs, setFilter, toggleColumn, defaultPrefs } from '../../lib/tableView';
import type { ViewPrefs } from '../../lib/tableView';
import { pageOf, TABLE_PAGE } from '../../lib/paging';
import Icon from './Icon';

export interface UiColumn<R> extends ColumnDef<R> {
  /** How the cell looks; without it the plain value is printed (a dash when empty). */
  render?: (row: R) => ReactNode;
  dim?: boolean;
  bold?: boolean;
}

interface Props<R> {
  columns: UiColumn<R>[];
  rows: R[];                                    // already narrowed by the page's own search box
  storageKey: string;                           // one per table and per person
  rowKey: (row: R) => string;
  onRowClick: (row: R) => void;
  emptyText: string;
  /** Told whenever the rows the person sees change (for Export): the rows as shown, the visible columns, and every column. */
  onView?: (rows: R[], visible: UiColumn<R>[], all: UiColumn<R>[]) => void;
  toolbarExtra?: ReactNode;
  /** With this, each row gets a tick box; the bar it returns shows while rows are ticked (only rows still shown count). */
  bulk?: (picked: R[], clear: () => void) => ReactNode;
  /** A very large list: the database searches, filters, sorts and pages (hooks/useLargeList). `rows` is the one page on screen. */
  server?: {
    total: number;
    page: number;
    loading: boolean;
    onPage: (page: number) => void;
    onPrefs: (prefs: ViewPrefs) => void;
    sortable: (columnId: string) => boolean;
    filterable: (columnId: string) => boolean;
  };
}

const HINT: Record<string, string> = { text: 'contains…', number: '>=100  or  5..20', date: '>=2026-01-01', select: '' };

export default function ViewTable<R>({ columns, rows, storageKey, rowKey, onRowClick, emptyText, onView, toolbarExtra, bulk, server }: Props<R>) {
  const [ticked, setTicked] = useState<Set<string>>(() => new Set());
  const store = useMemo(() => { try { return window.localStorage; } catch { return null; } }, []);
  // what was chosen on an earlier visit, kept as it was written; what is used is that choice made to fit today's columns (a deleted field vanishes from the view)
  const [stored, setStored] = useState<Partial<ViewPrefs> | null>(() => savedChoice(store, storageKey));
  const prefs = useMemo(() => reconcilePrefs(stored, columns), [stored, columns]);
  const [menu, setMenu] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const change = (next: ViewPrefs) => { setStored(next); savePrefs(store, storageKey, next); };
  const byId = useMemo(() => new Map(columns.map((c) => [c.id, c])), [columns]);
  const visible = prefs.visible.map((id) => byId.get(id)).filter((c): c is UiColumn<R> => !!c);
  const remote = !!server;
  const shown = useMemo(() => (remote ? rows : applyView(rows, columns, prefs)), [rows, columns, prefs, remote]);
  const chosen = JSON.stringify([prefs.sort, prefs.filters]);
  useEffect(() => { server?.onPrefs(prefs); }, [chosen, remote]); // eslint-disable-line react-hooks/exhaustive-deps

  // Told only when what is shown really changed (same rows in the same order, same columns = nothing to tell). A page that builds its
  // row list again on every render would otherwise make this effect and the page's own state feed each other without end.
  const told = useRef<{ rows: R[]; columns: UiColumn<R>[] } | null>(null);
  useEffect(() => {
    if (!onView) return;
    const last = told.current;
    if (last && last.columns === columns && last.rows.length === shown.length && last.rows.every((r, i) => r === shown[i])) return;
    told.current = { rows: shown, columns };
    onView(shown, visible, columns);
  }, [shown, columns]); // eslint-disable-line react-hooks/exhaustive-deps

  // only one page is drawn; a new sort or filter starts again at the first page
  const [pageNumber, setPageNumber] = useState(0);
  const arrangement = JSON.stringify([prefs.sort, prefs.filters]);
  useEffect(() => { setPageNumber(0); }, [arrangement]);
  const page = server
    ? { rows: shown, page: server.page, pages: Math.max(1, Math.ceil(server.total / TABLE_PAGE)), from: shown.length ? server.page * TABLE_PAGE + 1 : 0, to: server.page * TABLE_PAGE + shown.length }
    : pageOf(shown, pageNumber);
  const goTo = server ? server.onPage : setPageNumber;
  const matching = server ? server.total : shown.length;
  const sortable = (id: string) => !server || server.sortable(id);

  const picked = bulk ? shown.filter((r) => ticked.has(rowKey(r))) : [];
  const allTicked = page.rows.length > 0 && page.rows.every((r) => ticked.has(rowKey(r)));      // the box at the top is about this page
  const tick = (key: string) => setTicked((old) => { const next = new Set(old); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const tickPage = () => setTicked((old) => { const next = new Set(old); page.rows.forEach((r) => { if (allTicked) next.delete(rowKey(r)); else next.add(rowKey(r)); }); return next; });
  const hidden = columns.filter((c) => !prefs.visible.includes(c.id));
  const filtering = hasFilters(prefs);

  const activeFilters = Object.keys(prefs.filters).length;
  const count = server ? (server.loading ? 'Loading…' : `${server.total.toLocaleString()} in the list`) : shown.length === rows.length ? `${rows.length.toLocaleString()} in the list` : `${shown.length.toLocaleString()} of ${rows.length.toLocaleString()}`;

  return (
    <div>
      <div className="vt-bar">
        <span className="count" role="status">{count}</span>
        {filtering && <button type="button" className="cx-link" onClick={() => change({ ...prefs, filters: {} })}>Clear filters</button>}
        <button type="button" className={`cx-btn small${filtersOpen || filtering ? ' on' : ''}`} aria-pressed={filtersOpen} onClick={() => setFiltersOpen((v) => !v)}><Icon name="filter" size={14} />Filters{activeFilters ? ` (${activeFilters})` : ''}</button>
        <button type="button" className={`cx-btn small${menu ? ' on' : ''}`} aria-expanded={menu} onClick={() => setMenu((v) => !v)}><Icon name="columns" size={14} />Columns</button>
        {toolbarExtra}
        {menu && (
          <>
            <div onClick={() => setMenu(false)} style={{ position: 'fixed', inset: 0, zIndex: 20 }} />
            <div className="cx-menu-list cx-columns">
              <div className="head">Tick what to show. The arrows change the order. Your choice is remembered.</div>
              {prefs.visible.map((id, i) => {
                const c = byId.get(id);
                if (!c) return null;
                return (
                  <div key={id} className="line">
                    <label><input type="checkbox" checked disabled={c.locked} onChange={() => change(toggleColumn(prefs, columns, id))} /><span>{c.label}</span></label>
                    <button type="button" className="cx-btn plain icon small" aria-label={`Move ${c.label} up`} disabled={i === 0} onClick={() => change(moveColumn(prefs, id, -1))}><Icon name="up" size={14} /></button>
                    <button type="button" className="cx-btn plain icon small" aria-label={`Move ${c.label} down`} disabled={i === prefs.visible.length - 1} onClick={() => change(moveColumn(prefs, id, 1))}><Icon name="downArrow" size={14} /></button>
                  </div>
                );
              })}
              {hidden.length > 0 && <div className="head">Not shown</div>}
              {hidden.map((c) => (
                <div key={c.id} className="line"><label><input type="checkbox" checked={false} onChange={() => change(toggleColumn(prefs, columns, c.id))} /><span>{c.label}</span></label></div>
              ))}
              <hr />
              <button type="button" onClick={() => change(defaultPrefs(columns))}>Back to the standard columns</button>
            </div>
          </>
        )}
      </div>

      {bulk && picked.length > 0 && bulk(picked, () => setTicked(new Set()))}
      {bulk && !server && allTicked && page.pages > 1 && picked.length < shown.length && (
        <div className="cx-note">
          The {page.rows.length} on this page are ticked.{' '}
          <button type="button" className="cx-link" onClick={() => setTicked(new Set(shown.map(rowKey)))}>Select all {shown.length}</button>
        </div>
      )}

      <div className="vt">
        <table>
          <thead>
            <tr>
              {bulk && <th className="tick"><input type="checkbox" aria-label="Select all shown" checked={allTicked} onChange={tickPage} /></th>}
              {visible.map((c) => {
                const sorted = prefs.sort?.id === c.id && sortable(c.id) ? prefs.sort.dir : null;
                return (
                  <th key={c.id} className={c.kind === 'number' ? 'num' : undefined} aria-sort={sorted ? (sorted === 'asc' ? 'ascending' : 'descending') : undefined}>
                    {sortable(c.id) && !c.noExport
                      ? <button type="button" className="sort" title="Sort by this" onClick={() => change(cycleSort(prefs, c.id))}>{c.label}<Icon name={sorted === 'desc' ? 'downArrow' : 'up'} size={13} /></button>
                      : <span title={c.noExport ? undefined : 'Not sortable in a very large list'}>{c.label}</span>}
                  </th>
                );
              })}
            </tr>
            {(filtersOpen || filtering) && (
              <tr className="filters">
                {bulk && <th />}
                {visible.map((c) => (
                  <th key={c.id}>
                    {c.noExport ? null : server && !server.filterable(c.id) ? (
                      <input className="cx-input" style={{ width: '100%', opacity: 0.5 }} disabled value="" placeholder="not in large lists" aria-label={`Filter ${c.label}`} />
                    ) : c.kind === 'select' ? (
                      <select className="cx-input" style={{ width: '100%' }} value={prefs.filters[c.id] || ''} onChange={(e) => change(setFilter(prefs, c.id, e.target.value))} aria-label={`Filter ${c.label}`}>
                        <option value="">All</option>
                        {(c.options || []).map((o) => <option key={o} value={o}>{o}</option>)}
                        <option value={EMPTY_CHOICE}>(empty)</option>
                      </select>
                    ) : (
                      <input className="cx-input" style={{ width: '100%' }} value={prefs.filters[c.id] || ''} placeholder={HINT[c.kind]} aria-label={`Filter ${c.label}`} onChange={(e) => change(setFilter(prefs, c.id, e.target.value))} />
                    )}
                  </th>
                ))}
              </tr>
            )}
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr><td colSpan={Math.max(visible.length, 1) + (bulk ? 1 : 0)}><div className="cx-empty">{server?.loading ? 'Loading…' : server && filtering ? 'Nothing matches the filters.' : rows.length === 0 ? emptyText : 'Nothing matches the filters.'}</div></td></tr>
            ) : page.rows.map((row) => (
              <tr key={rowKey(row)} className={`vt-row${ticked.has(rowKey(row)) ? ' picked' : ''}`} tabIndex={0} onClick={() => onRowClick(row)}
                onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onRowClick(row); }}>
                {bulk && (
                  <td className="tick" onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" aria-label="Select this row" checked={ticked.has(rowKey(row))} onChange={() => tick(rowKey(row))} />
                  </td>
                )}
                {visible.map((c) => (
                  <td key={c.id} className={[c.kind === 'number' ? 'num' : '', c.bold ? 'bold' : '', c.dim ? 'dim' : ''].filter(Boolean).join(' ') || undefined}>
                    {c.render ? c.render(row) : displayValue(c.kind, c.value(row))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {page.pages > 1 && (
        <nav aria-label="Pages" className="vt-pages">
          <span>{page.from}–{page.to} of {matching.toLocaleString()}</span>
          <button type="button" className="cx-btn small" disabled={page.page === 0 || server?.loading} onClick={() => goTo(page.page - 1)}><Icon name="left" size={14} />Previous</button>
          <span>Page {page.page + 1} of {page.pages}</span>
          <button type="button" className="cx-btn small" disabled={page.page >= page.pages - 1 || server?.loading} onClick={() => goTo(page.page + 1)}>Next<Icon name="right" size={14} /></button>
        </nav>
      )}
    </div>
  );
}
