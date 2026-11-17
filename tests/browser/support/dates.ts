import { addDays, longDate, manilaToday } from "@/lib/format";

/** Calendar days relative to the real Manila today, without changing any clocks. */
export function fixtureDay(offset: number) {
  return addDays(manilaToday(), offset);
}

/** Use the website's date text, including its current-year convention. */
export function fixtureLongDate(offset: number) {
  return longDate(fixtureDay(offset));
}
