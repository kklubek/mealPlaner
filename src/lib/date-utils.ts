const POLISH_WEEKDAYS_LONG = [
  "Niedziela",
  "Poniedziałek",
  "Wtorek",
  "Środa",
  "Czwartek",
  "Piątek",
  "Sobota",
] as const;

const POLISH_WEEKDAYS_SHORT = [
  "Nd",
  "Pon",
  "Wt",
  "Śr",
  "Czw",
  "Pt",
  "Sob",
] as const;

const POLISH_MONTHS_SHORT = [
  "sty",
  "lut",
  "mar",
  "kwi",
  "maj",
  "cze",
  "lip",
  "sie",
  "wrz",
  "paź",
  "lis",
  "gru",
] as const;

export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseUtcDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

export function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(dateStr: string, days: number): string {
  const dt = parseUtcDate(dateStr);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatUtcDate(dt);
}

export function getMondayOfWeek(dateStr: string): string {
  const dt = parseUtcDate(dateStr);
  const utcDay = dt.getUTCDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const diffToMonday = utcDay === 0 ? -6 : 1 - utcDay;
  return addDays(dateStr, diffToMonday);
}

export function getWeekDates(mondayStr: string): string[] {
  const days: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    days.push(addDays(mondayStr, i));
  }
  return days;
}

export function getDateRangeList(startDateStr: string, daysCount: number): string[] {
  const days: string[] = [];
  for (let i = 0; i < daysCount; i += 1) {
    days.push(addDays(startDateStr, i));
  }
  return days;
}

export function getPolishWeekdayName(dateStr: string): string {
  const dayIdx = parseUtcDate(dateStr).getUTCDay();
  return POLISH_WEEKDAYS_LONG[dayIdx] ?? "";
}

export function getPolishWeekdayShort(dateStr: string): string {
  const dayIdx = parseUtcDate(dateStr).getUTCDay();
  return POLISH_WEEKDAYS_SHORT[dayIdx] ?? "";
}

export function formatPolishDayMonth(dateStr: string): string {
  const dt = parseUtcDate(dateStr);
  const day = dt.getUTCDate();
  const month = POLISH_MONTHS_SHORT[dt.getUTCMonth()] ?? "";
  return `${day} ${month}`;
}

export function formatPolishWeekRange(mondayStr: string): string {
  const sundayStr = addDays(mondayStr, 6);
  const startDt = parseUtcDate(mondayStr);
  const endDt = parseUtcDate(sundayStr);
  const startDay = startDt.getUTCDate();
  const endDay = endDt.getUTCDate();
  const startMonth = POLISH_MONTHS_SHORT[startDt.getUTCMonth()] ?? "";
  const endMonth = POLISH_MONTHS_SHORT[endDt.getUTCMonth()] ?? "";
  const endYear = endDt.getUTCFullYear();

  if (startDt.getUTCMonth() === endDt.getUTCMonth()) {
    return `${startDay}–${endDay} ${endMonth} ${endYear}`;
  }
  return `${startDay} ${startMonth} – ${endDay} ${endMonth} ${endYear}`;
}
