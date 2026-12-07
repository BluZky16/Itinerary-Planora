import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import type { TripPlan } from '@/api/trips';
import { tripHtml } from '@/lib/trip-html';

// Phones: render the trip to a PDF file, then open the share sheet (save to Files, send, print). Web: export-pdf.web.ts.
export async function exportTripPdf(t: TripPlan): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html: tripHtml(t) });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: t.title });
}
