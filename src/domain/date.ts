/** 本地日期 YYYY-MM-DD */
export function localDate(ts: number = Date.now()): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 今天结束（本地 23:59:59.999）的时间戳 */
export function endOfToday(now: number = Date.now()): number {
  const d = new Date(now);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

/** 由学习日期计算截至今天的连续天数；今天还没学时从昨天开始数 */
export function streak(dates: Iterable<string>, now: number = Date.now()): number {
  const set = new Set(dates);
  const day = new Date(now);
  if (!set.has(localDate(day.getTime()))) day.setDate(day.getDate() - 1);
  let n = 0;
  while (set.has(localDate(day.getTime()))) {
    n++;
    day.setDate(day.getDate() - 1);
  }
  return n;
}
