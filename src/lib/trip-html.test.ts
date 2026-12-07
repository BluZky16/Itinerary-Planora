/// <reference types="jest" />
import type { TripPlan } from '@/api/trips';

import { tripHtml } from './trip-html';

jest.mock('@/lib/supabase', () => ({ supabase: {} })); // the real client needs native storage

const item = { id: 'i', day_id: 'd1', position: 0, start_time: '09:30:00', end_time: null, from_place: null, to_place: null, paid_by: null };
const plan: TripPlan = {
  id: 't', owner_id: 'u', title: 'Bali <script>alert(1)</script>', destination: 'Ubud & Canggu', start_date: '2027-01-10', end_date: '2027-01-11',
  budget: 600, currency: 'USD', share_token: null,
  days: [
    { id: 'd1', date: '2027-01-10', items: [{ ...item, type: 'lodging', title: 'Hotel "Ubud"', place_name: 'Jl. <b>', notes: 'code 123', cost: 300, paid: 100 }] },
    { id: 'd2', date: '2027-01-11', items: [] },
  ],
};

test('escapes every user-typed value', () => {
  const html = tripHtml(plan);
  expect(html).not.toContain('<script>alert');
  expect(html).toContain('Bali &lt;script&gt;');
  expect(html).toContain('Ubud &amp; Canggu');
  expect(html).toContain('Hotel &quot;Ubud&quot;');
  expect(html).toContain('Jl. &lt;b&gt;');
});

test('has days, times, costs, paid and notes', () => {
  const html = tripHtml(plan);
  expect(html).toContain('Day 1 · Sun 10 Jan');
  expect(html).toContain('<b>09:30</b>');
  expect(html).toContain('paid');
  expect(html).toContain('code 123');
  expect(html).toContain('Nothing planned.');
});
