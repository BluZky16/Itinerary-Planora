import { TYPE_LABELS } from '@/api/items';
import type { TripPlan } from '@/api/trips';
import { formatCost, formatDay, formatRange, formatTime, tripTotal } from '@/lib/plan';

// Every user-typed value goes through this: on web the page is opened in a window of the app's own origin.
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

// The whole trip as a printable page, for PDF export. Includes costs and notes: only the owner exports.
export function tripHtml(t: TripPlan): string {
  const money = (n: number) => esc(formatCost(n, t.currency));
  const paid = tripTotal(t, 'paid');
  const days = t.days
    .map((d, n) => {
      const items = d.items
        .map((i) => {
          const time = [formatTime(i.start_time), formatTime(i.end_time)].filter(Boolean).join('–');
          const where = i.type === 'transport' ? [i.from_place, i.to_place].filter(Boolean).join(' → ') : i.place_name;
          const cost = [i.cost != null && money(i.cost), i.paid != null && `paid ${money(i.paid)}`].filter(Boolean).join(' · ');
          return `<li><div class="row"><b>${esc(time)}</b> <span class="type">${TYPE_LABELS[i.type]}</span> ${esc(i.title)}<span class="cost">${cost}</span></div>${
            where ? `<div class="muted">${esc(where)}</div>` : ''
          }${i.notes ? `<div class="notes">${esc(i.notes)}</div>` : ''}</li>`;
        })
        .join('');
      return `<h2>Day ${n + 1} · ${formatDay(d.date)}</h2>${items ? `<ul>${items}</ul>` : '<p class="muted">Nothing planned.</p>'}`;
    })
    .join('');
  const budget = t.budget != null ? ` · budget ${money(t.budget)}` : '';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(t.title)}</title><style>
body{font-family:system-ui,sans-serif;color:#1e1b2e;margin:32px;font-size:13px}
h1{margin:0 0 4px;font-size:24px}h2{margin:20px 0 6px;font-size:16px;border-bottom:1px solid #ddd;padding-bottom:4px}
ul{list-style:none;padding:0;margin:0}li{padding:6px 0;border-bottom:1px solid #f0f0f0;break-inside:avoid}
.row{display:flex;gap:6px;align-items:baseline}.cost{margin-left:auto;white-space:nowrap}
.type{font-size:11px;background:#eee;border-radius:8px;padding:0 6px}.muted{color:#666}.notes{white-space:pre-wrap;color:#444;margin-top:2px}
</style></head><body><h1>${esc(t.title)}</h1><div class="muted">${[t.destination && esc(t.destination), esc(formatRange(t.start_date, t.end_date))]
    .filter(Boolean)
    .join(' · ')}</div><p>Total ${money(tripTotal(t))}${paid ? ` · paid ${money(paid)}` : ''}${budget}</p>${days}</body></html>`;
}
