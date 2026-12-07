import type { TripPlan } from '@/api/trips';
import { tripHtml } from '@/lib/trip-html';

// Web: open the trip as a printable page; the browser's print dialog offers "Save as PDF".
export async function exportTripPdf(t: TripPlan): Promise<void> {
  const w = window.open('', '_blank');
  if (!w) throw new Error('Allow pop-ups for this site to export the PDF.');
  w.document.write(tripHtml(t));
  w.document.close();
  w.focus();
  w.print();
}
