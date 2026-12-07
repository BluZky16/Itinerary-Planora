/// <reference types="jest" />
import { splitExpenses } from './split';

const pay = (paid_by: string | null, cost: number | null, paid: number | null = null) => ({ paid_by, cost, paid });

test('two people: the one who paid less pays the difference', () => {
  const r = splitExpenses(['a', 'b'], [pay('a', 100), pay('b', 40)]);
  expect(r.balances).toEqual([
    { userId: 'a', paid: 100, share: 70, balance: 30 },
    { userId: 'b', paid: 40, share: 70, balance: -30 },
  ]);
  expect(r.transfers).toEqual([{ from: 'b', to: 'a', amount: 30 }]);
});

test('paid amount wins over cost; unpaid, unassigned and former people are left out', () => {
  const r = splitExpenses(['a', 'b'], [pay('a', 500, 200), pay(null, 999), pay('gone', 300), pay('b', null)]);
  expect(r.transfers).toEqual([{ from: 'b', to: 'a', amount: 100 }]);
});

test('three people, cents add up exactly', () => {
  const r = splitExpenses(['a', 'b', 'c'], [pay('a', 100)]);
  expect(r.balances.map((b) => b.share)).toEqual([33.34, 33.33, 33.33]);
  expect(r.transfers).toEqual([
    { from: 'b', to: 'a', amount: 33.33 },
    { from: 'c', to: 'a', amount: 33.33 },
  ]);
});

test('nobody paid: nothing to settle', () => {
  expect(splitExpenses(['a', 'b'], []).transfers).toEqual([]);
  expect(splitExpenses([], [pay('a', 1)])).toEqual({ balances: [], transfers: [] });
});
