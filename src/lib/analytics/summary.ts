import { ledgerFieldOf } from '../card-alert/toRow';

export type Transaction = { date: string; description: string; amount: number; payment: string; note: string; account: string };
export type AccountSummary = { name: string; total: number; budget: number | null; difference: number | null; transactions: Transaction[] };
// 기준(예상 지출 또는 지난달 지출)과의 차이 색: 더 썼으면 over(빨강), 같거나 덜 썼으면 under(초록), 기준이 없으면 색 없음.
// 범례와 상세 패널의 지출 합계가 함께 쓴다
export function spendTone(difference: number | null): 'over' | 'under' | '' {
 return difference === null ? '' : difference > 0 ? 'over' : 'under';
}
export function numberValue(value: unknown): number | null {
 const text = String(value ?? '').trim();
 if (!text) return null;
 const parsed = Number(text.replace(/[^\d.-]/g, ''));
 return Number.isFinite(parsed) ? parsed : null;
}
// 금액의 절댓값이 큰 순서: 큰 마이너스(환급 등)도 'TOP 5'에 보이게 한다
const byMagnitude = (a: Transaction, b: Transaction) => Math.abs(b.amount) - Math.abs(a.amount);
export function summarizeMonth(headers: string[], rows: string[][], budgetRows: string[][], accountNames: string[]) {
 const index = (kind: string) => headers.findIndex(h => ledgerFieldOf(h) === kind);
 const accountIndex = index('account'), amountIndex = index('amount');
 const budgets = new Map<string, number>();
 for (const row of budgetRows) {
  const name = row.slice(0, -1).map(x => String(x ?? '').trim()).find(x => accountNames.includes(x));
  const value = numberValue(row[row.length - 1]);
  if (name && value !== null) budgets.set(name, (budgets.get(name) ?? 0) + value);
 }
 const groups = new Map<string, Transaction[]>();
 for (const row of rows) {
  const amount = numberValue(row[amountIndex]);
  if (amount === null || amount === 0) continue;   // 마이너스(환급·용돈 받음 등)도 내역에 넣고 합계에서 뺀다
  const name = row[accountIndex]?.trim() || '미분류';
  const items = groups.get(name) ?? [];
  items.push({ date: row[index('date')] || '', description: row[index('merchant')] || '내용 없음', payment: row[index('payment')] || '', note: row[index('note')]?.trim() || '', amount, account: name });
  groups.set(name, items);
 }
 const accounts: AccountSummary[] = [...groups].map(([name, transactions]) => {
  transactions.sort(byMagnitude);
  const total = transactions.reduce((sum, item) => sum + item.amount, 0);
  const budget = budgets.get(name) ?? null;
  return { name, total, budget, difference: budget === null ? null : total - budget, transactions };
 }).sort((a,b) => b.total - a.total);
 return { total: accounts.reduce((sum, account) => sum + account.total, 0), accounts };
}

export type MonthSummary = ReturnType<typeof summarizeMonth>;
export type TotalSummary = { total: number; previousTotal: number | null; difference: number | null; transactions: Transaction[] };
// 총 지출: 모든 계정의 거래를 금액이 큰 순서로 모으고, 지난달 총 지출과의 차이를 낸다.
// 지난달 시트가 없거나(1월은 지난해 12월 시트가 없다) 지출 기록이 하나도 없으면 비교하지 않는다(null).
export function summarizeTotal(current: MonthSummary, previous: MonthSummary | null | undefined): TotalSummary {
 const transactions = current.accounts.flatMap(account => account.transactions).sort(byMagnitude);
 const previousTotal = previous && previous.accounts.length ? previous.total : null;
 return { total: current.total, previousTotal, difference: previousTotal === null ? null : current.total - previousTotal, transactions };
}
