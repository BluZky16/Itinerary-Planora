// Expense split: everything someone paid is shared equally by all the trip's people.
// Amount per item is what was actually paid, or the planned cost when no paid amount is filled in.

type Payment = { paid_by: string | null; cost: number | null; paid: number | null };
export type Balance = { userId: string; paid: number; share: number; balance: number }; // balance > 0: is owed money
export type Transfer = { from: string; to: string; amount: number };

const cents = (n: number) => Math.round(n * 100);

export function splitExpenses(people: string[], items: Payment[]): { balances: Balance[]; transfers: Transfer[] } {
  if (!people.length) return { balances: [], transfers: [] };
  const paid = new Map(people.map((p) => [p, 0])); // in cents
  for (const i of items) {
    const amount = i.paid ?? i.cost;
    // Payers no longer on the trip are left out.
    if (i.paid_by && amount && paid.has(i.paid_by)) paid.set(i.paid_by, paid.get(i.paid_by)! + cents(amount));
  }
  const total = [...paid.values()].reduce((a, b) => a + b, 0);
  // Equal shares in whole cents; the leftover cents go to the first people so shares add up to the total.
  const base = Math.floor(total / people.length);
  const extra = total - base * people.length;
  const left = people.map((p, n) => ({ userId: p, paid: paid.get(p)!, share: base + (n < extra ? 1 : 0) }));

  const balances = left.map((b) => ({ userId: b.userId, paid: b.paid / 100, share: b.share / 100, balance: (b.paid - b.share) / 100 }));

  // Greedy: the person who owes most pays the person owed most, until everyone is even.
  const owe = left.map((b) => ({ id: b.userId, n: b.share - b.paid })).filter((b) => b.n > 0).sort((a, b) => b.n - a.n);
  const get = left.map((b) => ({ id: b.userId, n: b.paid - b.share })).filter((b) => b.n > 0).sort((a, b) => b.n - a.n);
  const transfers: Transfer[] = [];
  for (let i = 0, j = 0; i < owe.length && j < get.length; ) {
    const n = Math.min(owe[i].n, get[j].n);
    transfers.push({ from: owe[i].id, to: get[j].id, amount: n / 100 });
    owe[i].n -= n;
    get[j].n -= n;
    if (!owe[i].n) i++;
    if (!get[j].n) j++;
  }
  return { balances, transfers };
}
