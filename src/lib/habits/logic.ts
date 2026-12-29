export const MARKS = ["sage", "sea", "slate", "clay", "rose"] as const;

export type MarkId = (typeof MARKS)[number];

export const MARK_LABEL: Record<MarkId, string> = {
  sage: "Sálvia",
  sea: "Mar",
  slate: "Ardósia",
  clay: "Argila",
  rose: "Rosa",
};

export type Habit = {
  id: string;
  name: string;
  mark: MarkId;
  createdOn: string;
};

export type CheckMap = Record<string, string[]>;
export type TimesMap = Record<string, Record<string, string>>;

export const WEEKDAY_LONG = [
  "domingo",
  "segunda",
  "terça",
  "quarta",
  "quinta",
  "sexta",
  "sábado",
] as const;

export const WEEKDAY_NARROW = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"] as const;

export const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

export const MONTHS_SHORT = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
] as const;

export function isMarkId(value: unknown): value is MarkId {
  return typeof value === "string" && (MARKS as readonly string[]).includes(value);
}

export function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = parseKey(value);
  return toKey(date) === value;
}

export function toKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function todayKey(now = new Date()): string {
  return toKey(now);
}

export function timeKey(now = new Date()): string {
  const hour = String(now.getHours()).padStart(2, "0");
  const minute = String(now.getMinutes()).padStart(2, "0");
  return `${hour}:${minute}`;
}

export function isTimeKey(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function createId(): string {
  const webCrypto = globalThis.crypto;
  if (webCrypto && typeof webCrypto.randomUUID === "function") return webCrypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (webCrypto && typeof webCrypto.getRandomValues === "function") webCrypto.getRandomValues(bytes);
  else {
    for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function msUntilNextMidnight(now = new Date()): number {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return Math.max(1, next.getTime() - now.getTime());
}

export function advanceClock(previousToday: string, anchor: string, now = new Date()): { today: string; anchor: string } {
  const today = todayKey(now);
  if (today === previousToday) return { today, anchor };
  return { today, anchor: anchor === previousToday ? today : anchor };
}

export function parseKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function addDays(key: string, amount: number): string {
  const date = parseKey(key);
  date.setDate(date.getDate() + amount);
  return toKey(date);
}

export function addMonths(key: string, amount: number): string {
  const date = parseKey(key);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + amount);
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, last));
  return toKey(date);
}

export function startOfWeek(key: string): string {
  const date = parseKey(key);
  const mondayOffset = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - mondayOffset);
  return toKey(date);
}

export function weekDays(key: string): string[] {
  const start = startOfWeek(key);
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

export function monthStart(key: string): string {
  return `${key.slice(0, 7)}-01`;
}

export function monthEnd(key: string): string {
  const date = parseKey(monthStart(key));
  date.setMonth(date.getMonth() + 1);
  date.setDate(0);
  return toKey(date);
}

export function monthCells(key: string): (string | null)[] {
  const start = monthStart(key);
  const end = monthEnd(key);
  const lead = (parseKey(start).getDay() + 6) % 7;
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let cursor = start; cursor <= end; cursor = addDays(cursor, 1)) {
    cells.push(cursor);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function weekdayIndexMonday(key: string): number {
  return (parseKey(key).getDay() + 6) % 7;
}

export function cap(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function formatLong(key: string): string {
  const date = parseKey(key);
  return `${cap(WEEKDAY_LONG[date.getDay()] ?? "")}, ${date.getDate()} de ${MONTHS[date.getMonth()]}`;
}

export function formatMonthYear(key: string): string {
  const date = parseKey(key);
  return `${cap(MONTHS[date.getMonth()] ?? "")} ${date.getFullYear()}`;
}

export function formatFullDate(key: string): string {
  const date = parseKey(key);
  return `${date.getDate()} de ${MONTHS[date.getMonth()]} de ${date.getFullYear()}`;
}

export function formatWeekLabel(start: string): string {
  const end = addDays(start, 6);
  const a = parseKey(start);
  const b = parseKey(end);
  const ma = MONTHS_SHORT[a.getMonth()];
  const mb = MONTHS_SHORT[b.getMonth()];
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
    return `${a.getDate()} – ${b.getDate()} ${ma}`;
  }
  if (a.getFullYear() === b.getFullYear()) {
    return `${a.getDate()} ${ma} – ${b.getDate()} ${mb}`;
  }
  return `${a.getDate()} ${ma} ${a.getFullYear()} – ${b.getDate()} ${mb} ${b.getFullYear()}`;
}

export function currentStreak(dates: readonly string[], today: string, createdOn = "0000-01-01"): number {
  const set = new Set(dates);
  let cursor = set.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (cursor >= createdOn && set.has(cursor)) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export function bestStreak(dates: readonly string[], createdOn = "0000-01-01"): number {
  const sorted = [...new Set(dates)].filter((date) => date >= createdOn).sort();
  if (sorted.length === 0) return 0;
  let best = 1;
  let run = 1;
  for (let index = 1; index < sorted.length; index += 1) {
    const prev = sorted[index - 1];
    const current = sorted[index];
    if (!prev || !current) continue;
    if (addDays(prev, 1) === current) {
      run += 1;
      if (run > best) best = run;
    } else {
      run = 1;
    }
  }
  return best;
}

export function tally(
  habits: readonly Habit[],
  checks: CheckMap,
  periodStart: string,
  periodEnd: string,
  today: string,
): { done: number; total: number } {
  const end = periodEnd < today ? periodEnd : today;
  let done = 0;
  let total = 0;
  for (const habit of habits) {
    const start = habit.createdOn > periodStart ? habit.createdOn : periodStart;
    if (start > end) continue;
    const set = new Set(checks[habit.id] ?? []);
    for (let cursor = start; cursor <= end; cursor = addDays(cursor, 1)) {
      total += 1;
      if (set.has(cursor)) done += 1;
    }
  }
  return { done, total };
}

export function dayScore(
  habits: readonly Habit[],
  checks: CheckMap,
  date: string,
  today: string,
): { done: number; total: number } {
  if (date > today) return { done: 0, total: 0 };
  let done = 0;
  let total = 0;
  for (const habit of habits) {
    if (habit.createdOn > date) continue;
    total += 1;
    if ((checks[habit.id] ?? []).includes(date)) done += 1;
  }
  return { done, total };
}

export function percent(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((done / total) * 100);
}

export function todayPhrase(done: number, total: number): string {
  if (total === 0) return "Nenhum hábito";
  if (done === 0) return "Nada marcado hoje";
  if (done === total) return "Dia fechado";
  const left = total - done;
  return left === 1 ? "Falta um" : `Faltam ${left}`;
}

export function periodPhrase(
  kind: "week" | "month",
  done: number,
  total: number,
  ended: boolean,
): string | null {
  if (total === 0) return null;
  if (done !== total) return `${done} de ${total} feitos`;
  if (kind === "week") return ended ? "Semana fechada" : "Semana em dia";
  return ended ? "Mês fechado" : "Mês em dia";
}

export function streakCaption(streak: number, checkedToday: boolean): string {
  if (streak === 0) return "sem sequência";
  if (checkedToday) return "seguida";
  return "em aberto";
}
