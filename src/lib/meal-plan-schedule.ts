import type { MealSlot } from "@prisma/client";

export interface ScheduledMealSlot {
  date: string;
  slot: MealSlot;
}

function addUtcDays(dateStr: string, days: number): string {
  const dt = new Date(`${dateStr}T00:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/**
 * Resolves the lower bound date for finding the first unplanned day.
 * Never plans into the past: starts from today on current/past weeks,
 * or from the viewed week's Monday when browsing future weeks.
 */
export function resolveAutoPlanSearchStartDate(
  viewedWeekMonday: string,
  todayStr: string,
): string {
  return viewedWeekMonday > todayStr ? viewedWeekMonday : todayStr;
}

/**
 * Finds the earliest date >= fromDate where none of selectedSlots are scheduled.
 */
export function findFirstUnplannedDate(
  fromDate: string,
  selectedSlots: readonly MealSlot[],
  scheduledEntries: readonly ScheduledMealSlot[],
  maxDaysToScan = 366,
): string {
  if (selectedSlots.length === 0) {
    return fromDate;
  }

  const slotsByDate = new Map<string, Set<MealSlot>>();
  for (const entry of scheduledEntries) {
    const dateKey = entry.date.slice(0, 10);
    if (dateKey < fromDate) {
      continue;
    }
    let occupied = slotsByDate.get(dateKey);
    if (!occupied) {
      occupied = new Set<MealSlot>();
      slotsByDate.set(dateKey, occupied);
    }
    occupied.add(entry.slot);
  }

  for (let offset = 0; offset < maxDaysToScan; offset += 1) {
    const candidateDate = offset === 0 ? fromDate : addUtcDays(fromDate, offset);
    const occupied = slotsByDate.get(candidateDate);
    if (!occupied || !selectedSlots.some((slot) => occupied.has(slot))) {
      return candidateDate;
    }
  }

  return addUtcDays(fromDate, maxDaysToScan);
}
