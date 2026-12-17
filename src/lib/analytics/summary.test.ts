import { describe, it, expect } from 'vitest';
import { spendTone, summarizeMonth, summarizeTotal } from './summary';

describe('월별 지출 분석', () => {
 it('계정별 합계와 높은 금액 순 내역 및 예산 차이를 계산한다', () => {
  const result = summarizeMonth(['날짜','지출 내용','결제방식','계정','금액','비고'], [
   ['1일','점심','카드','식비','12,000'], ['2일','저녁','카드','식비','25,000'], ['3일','택시','카드','교통','5,000']
  ], [['식비','','30,000'], ['교통','','10,000']], ['식비','교통']);
  expect(result.total).toBe(42000);
  expect(result.accounts[0]).toMatchObject({ name: '식비', total: 37000, budget: 30000, difference: 7000 });
  expect(result.accounts[0].transactions.map(t => t.amount)).toEqual([25000, 12000]);
  expect(result.accounts[1].difference).toBe(-5000);
 });
 it('마이너스 금액도 내역에 보이고, 같은 계정 합계에서 빠진다 (환급·용돈 받음 등)', () => {
  const result = summarizeMonth(['계정', '금액', '지출 내용'], [
   ['식비', '30,000', '점심'], ['식비', '-10,000', '환급'], ['식비', '5,000', '커피']
  ], [['식비', '20,000']], ['식비']);
  expect(result.total).toBe(25000);
  expect(result.accounts).toHaveLength(1);
  expect(result.accounts[0]).toMatchObject({ name: '식비', total: 25000, difference: 5000 });
  expect(result.accounts[0].transactions.map(item => [item.description, item.amount])).toEqual([
   ['점심', 30000], ['환급', -10000], ['커피', 5000]
  ]);
 });
 it('마이너스뿐인 계정도 계정 목록에 나오고 월 합계에서 빠진다', () => {
  const result = summarizeMonth(['계정', '금액', '지출 내용'], [
   ['식비', '30,000', '점심'], ['기타', '-70,000', '지급']
  ], [], ['식비', '기타']);
  expect(result.total).toBe(-40000);
  expect(result.accounts.map(a => [a.name, a.total])).toEqual([['식비', 30000], ['기타', -70000]]);
  expect(result.accounts[1].transactions[0]).toMatchObject({ description: '지급', amount: -70000, account: '기타' });
 });
 it('금액이 0 이거나 숫자가 아닌 줄은 여전히 건너뛴다', () => {
  const result = summarizeMonth(['계정', '금액'], [['식비', '0'], ['식비', ''], ['식비', '메모'], ['식비', '1,000']], [], []);
  expect(result.accounts[0].transactions.map(item => item.amount)).toEqual([1000]);
 });
 it('내역은 금액의 절댓값이 큰 순서라서 큰 마이너스도 위쪽에 보인다', () => {
  const result = summarizeMonth(['계정', '금액', '지출 내용'], [
   ['외식', '8,000', 'a'], ['외식', '-60,000', 'b'], ['외식', '95,000', 'c'], ['외식', '3,000', 'd']
  ], [], ['외식']);
  expect(result.accounts[0].transactions.map(item => item.amount)).toEqual([95000, -60000, 8000, 3000]);
  expect(result.accounts[0].total).toBe(46000);
 });
 it('비고가 있는 내역은 내용을 보존하고 없는 내역은 비워 둔다', () => {
  const result = summarizeMonth(['계정', '금액', '비고'], [['식비', '100', '친구와 점심'], ['식비', '50']], [], []);
  expect(result.accounts[0].transactions.map(item => item.note)).toEqual(['친구와 점심', '']);
 });
 it('예산이 없는 계정은 미설정으로 표시한다', () => {
  expect(summarizeMonth(['계정','금액'], [['기타','100']], [], []).accounts[0].budget).toBeNull();
 });
 it('81줄까지 있는 분류 표에서도 예산을 찾는다 (비고정 52~81줄)', () => {
  const budgetRows = Array.from({ length: 55 }, () => Array.from({ length: 19 }, () => ''));
  budgetRows[54][16] = '배달'; budgetRows[54][18] = '40,000';           // 81줄: Q 분류 이름, S 예산
  expect(summarizeMonth(['계정','금액'], [['배달','50,000']], budgetRows, ['배달']).accounts[0]).toMatchObject({ budget: 40000, difference: 10000 });
 });
});

describe('초과·이내 색 (예상 지출 대비, 지난달 대비 모두 같은 규칙)', () => {
 it('예상 지출을 넘으면 over(빨강), 같거나 덜 쓰면 under(초록), 예산이 없으면 색 없음', () => {
  expect(spendTone(7000)).toBe('over');
  expect(spendTone(1)).toBe('over');
  expect(spendTone(0)).toBe('under');   // 예상 지출과 같으면 넘지 않은 것
  expect(spendTone(-5000)).toBe('under');
  expect(spendTone(null)).toBe('');
 });
 it('summarizeMonth 의 difference 를 그대로 넘기면 계정마다 색이 정해진다', () => {
  const { accounts } = summarizeMonth(['날짜','지출 내용','결제방식','계정','금액','비고'], [
   ['1일','점심','카드','식비','37,000'], ['2일','택시','카드','교통','5,000'], ['3일','책','카드','문화','9,000']
  ], [['식비','','30,000'], ['교통','','10,000']], ['식비','교통','문화']);
  expect(Object.fromEntries(accounts.map(a => [a.name, spendTone(a.difference)]))).toEqual({ 식비: 'over', 교통: 'under', 문화: '' });
 });
});

describe('총 지출 (전체 내역과 지난달 대비)', () => {
 const headers = ['날짜', '지출 내용', '결제방식', '계정', '금액', '비고'];
 const month = (rows: string[][]) => summarizeMonth(headers, rows, [], ['식비', '교통', '문화']);
 const current = month([
  ['1일', '점심', '카드', '식비', '12,000'], ['2일', '저녁', '카드', '식비', '25,000'],
  ['3일', '택시', '카드', '교통', '5,000'], ['4일', '책', '현금', '문화', '30,000']
 ]);

 it('마이너스 거래도 전체 내역에 절댓값 순서로 섞이고 합계는 차감된다', () => {
  const withRefund = month([['1일', '점심', '카드', '식비', '12,000'], ['2일', '용돈', '현금', '식비', '-20,000'], ['3일', '택시', '카드', '교통', '5,000']]);
  const total = summarizeTotal(withRefund, null);
  expect(total.total).toBe(-3000);
  expect(total.transactions.map(t => [t.description, t.account, t.amount])).toEqual([
   ['용돈', '식비', -20000], ['점심', '식비', 12000], ['택시', '교통', 5000]
  ]);
 });
 it('거래에 계정 이름이 붙는다', () => {
  expect(current.accounts.find(a => a.name === '교통')!.transactions[0]).toMatchObject({ description: '택시', account: '교통' });
 });
 it('모든 계정의 거래를 금액이 큰 순서로 모아 보여 주고, 합계는 월 총 지출과 같다', () => {
  const total = summarizeTotal(current, null);
  expect(total.total).toBe(72000);
  expect(total.transactions.map(t => [t.description, t.account, t.amount])).toEqual([
   ['책', '문화', 30000], ['저녁', '식비', 25000], ['점심', '식비', 12000], ['택시', '교통', 5000]
  ]);
 });
 it('지난달 지출보다 늘면 차이는 +, 줄면 -', () => {
  const lastMonth = month([['1일', '점심', '카드', '식비', '60,000']]);
  expect(summarizeTotal(current, lastMonth)).toMatchObject({ previousTotal: 60000, difference: 12000 });
  const bigLastMonth = month([['1일', '여행', '카드', '문화', '100,000']]);
  expect(summarizeTotal(current, bigLastMonth)).toMatchObject({ previousTotal: 100000, difference: -28000 });
  expect(summarizeTotal(current, month([['1일', '점심', '카드', '식비', '72,000']])).difference).toBe(0);
 });
 it('지난달 시트가 없거나(1월 포함) 지출 기록이 하나도 없으면 비교하지 않는다', () => {
  expect(summarizeTotal(current, null)).toMatchObject({ previousTotal: null, difference: null });
  expect(summarizeTotal(current, undefined)).toMatchObject({ previousTotal: null, difference: null });
  expect(summarizeTotal(current, month([]))).toMatchObject({ previousTotal: null, difference: null });
 });
 it('지난달 대비 차이도 같은 색 규칙: 더 쓰면 over, 덜 쓰면 under, 비교할 수 없으면 색 없음', () => {
  const tone = (last: ReturnType<typeof month> | null) => spendTone(summarizeTotal(current, last).difference);
  expect(tone(month([['1일', '점심', '카드', '식비', '60,000']]))).toBe('over');
  expect(tone(month([['1일', '여행', '카드', '문화', '100,000']]))).toBe('under');
  expect(tone(null)).toBe('');
 });
});
