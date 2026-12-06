import assert from "node:assert/strict";
import test from "node:test";
import {
  findFirstUnplannedDate,
  resolveAutoPlanSearchStartDate,
  type ScheduledMealSlot,
} from "./meal-plan-schedule.ts";

test("resolveAutoPlanSearchStartDate wybiera dzisiejszą datę dla bieżącego i przeszłego tygodnia oraz poniedziałek dla przyszłego", () => {
  assert.equal(
    resolveAutoPlanSearchStartDate("2026-11-30", "2026-12-06"),
    "2026-12-06",
  );
  assert.equal(
    resolveAutoPlanSearchStartDate("2026-11-23", "2026-12-06"),
    "2026-12-06",
  );
  assert.equal(
    resolveAutoPlanSearchStartDate("2026-12-07", "2026-12-06"),
    "2026-12-07",
  );
  assert.equal(
    resolveAutoPlanSearchStartDate("2026-12-06", "2026-12-06"),
    "2026-12-06",
  );
});

test("findFirstUnplannedDate zwraca fromDate dla pustego kalendarza", () => {
  const result = findFirstUnplannedDate("2026-12-06", ["SOUP", "MAIN"], []);
  assert.equal(result, "2026-12-06");
});

test("findFirstUnplannedDate ignoruje inne niezaznaczone typy posiłków", () => {
  const scheduled: ScheduledMealSlot[] = [
    { date: "2026-12-06", slot: "SOUP" },
    { date: "2026-12-06", slot: "MAIN" },
    { date: "2026-12-07", slot: "DINNER" },
  ];

  const result = findFirstUnplannedDate("2026-12-06", ["BREAKFAST"], scheduled);
  assert.equal(result, "2026-12-06");
});

test("findFirstUnplannedDate pomija dni gdzie zajęty jest choć jeden z wybranych slotów i reaguje na zmianę slotów", () => {
  const scheduled: ScheduledMealSlot[] = [
    { date: "2026-12-06", slot: "SOUP" },
    { date: "2026-12-06", slot: "MAIN" },
    { date: "2026-12-07", slot: "MAIN" }, // np. Dzień 2 (isLeftover) samego obiadu
    { date: "2026-12-08", slot: "BREAKFAST" },
  ];

  assert.equal(
    findFirstUnplannedDate("2026-12-06", ["SOUP", "MAIN"], scheduled),
    "2026-12-08",
  );

  // Po zmianie wybranego slotu na samo SOUP, 2026-12-07 nie ma zaplanowanej zupy
  assert.equal(
    findFirstUnplannedDate("2026-12-06", ["SOUP"], scheduled),
    "2026-12-07",
  );
});

test("findFirstUnplannedDate znajduje pierwszą lukę w środku zaplanowanego zakresu", () => {
  const scheduled: ScheduledMealSlot[] = [
    { date: "2026-12-07", slot: "MAIN" },
    { date: "2026-12-09", slot: "MAIN" },
    { date: "2026-12-10", slot: "SOUP" },
  ];

  assert.equal(
    findFirstUnplannedDate("2026-12-07", ["SOUP", "MAIN"], scheduled),
    "2026-12-08",
  );
});

test("findFirstUnplannedDate przechodzi przez kolejny tydzień, miesiąc i rok oraz normalizuje daty ISO", () => {
  const scheduled: ScheduledMealSlot[] = [
    { date: "2026-12-29T00:00:00.000Z", slot: "MAIN" },
    { date: "2026-12-30T00:00:00.000Z", slot: "SOUP" },
    { date: "2026-12-31T00:00:00.000Z", slot: "MAIN" },
    { date: "2027-01-01T00:00:00.000Z", slot: "SOUP" },
  ];

  assert.equal(
    findFirstUnplannedDate("2026-12-29", ["SOUP", "MAIN"], scheduled),
    "2027-01-02",
  );
});

test("findFirstUnplannedDate ignoruje wpisy wcześniejsze niż fromDate", () => {
  const scheduled: ScheduledMealSlot[] = [
    { date: "2026-12-04", slot: "MAIN" },
    { date: "2026-12-05", slot: "SOUP" },
  ];

  assert.equal(
    findFirstUnplannedDate("2026-12-06", ["SOUP", "MAIN"], scheduled),
    "2026-12-06",
  );
});
