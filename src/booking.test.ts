import { describe, expect, it } from "vitest";
import { checkAvailability } from "./availability";
import { canBook, intervalsOverlap, isTouching } from "./booking";
import { ROOMS } from "./rooms";

// Fresh fixture for every test.
const makeInput = (over: Record<string, unknown> = {}) => ({
  start: 0,
  end: 0,
  now: 540,
  blocked: false,
  bookings: [{ start: 600, end: 660 }],
  ...over,
});

describe("canBook", () => {
  it("T01: 660-720 touching after -> true", () => {
    expect(canBook(makeInput({ start: 660, end: 720 }))).toBe(true);
  });
  it("T02: 540-570 starts at now -> false", () => {
    expect(canBook(makeInput({ start: 540, end: 570 }))).toBe(false);
  });
  it("T03: 720-720 -> false", () => {
    expect(canBook(makeInput({ start: 720, end: 720 }))).toBe(false);
  });
  it("T04: 750-720 -> false", () => {
    expect(canBook(makeInput({ start: 750, end: 720 }))).toBe(false);
  });
  it("T05: 1380-1441 -> false", () => {
    expect(canBook(makeInput({ start: 1380, end: 1441 }))).toBe(false);
  });
  it("T06: 720-840 exactly 120 minutes -> true", () => {
    expect(canBook(makeInput({ start: 720, end: 840 }))).toBe(true);
  });
  it("T07: 720-841 121 minutes -> false", () => {
    expect(canBook(makeInput({ start: 720, end: 841 }))).toBe(false);
  });
  it("T08: 570-600 touching before -> true", () => {
    expect(canBook(makeInput({ start: 570, end: 600 }))).toBe(true);
  });
  it("T09: 630-690 partial overlap -> false", () => {
    expect(canBook(makeInput({ start: 630, end: 690 }))).toBe(false);
  });
  it("T10: 570-690 covers booking -> false", () => {
    expect(canBook(makeInput({ start: 570, end: 690 }))).toBe(false);
  });
  it("T11: 615-645 inside booking -> false", () => {
    expect(canBook(makeInput({ start: 615, end: 645 }))).toBe(false);
  });
  it("T12: 600-660 identical interval -> false", () => {
    expect(canBook(makeInput({ start: 600, end: 660 }))).toBe(false);
  });
  it("T13: blocked room -> false", () => {
    expect(canBook(makeInput({ start: 660, end: 720, blocked: true }))).toBe(false);
  });
  it("T14: no bookings -> true", () => {
    expect(canBook(makeInput({ start: 630, end: 690, bookings: [] }))).toBe(true);
  });

  describe("T15: bookings are not mutated", () => {
    it("when result is true", () => {
      const input = makeInput({
        start: 660,
        end: 700,
        bookings: [
          { start: 700, end: 760 },
          { start: 600, end: 660 },
          { start: 800, end: 860 },
        ],
      });
      const before = JSON.stringify(input.bookings);
      expect(canBook(input)).toBe(true);
      expect(JSON.stringify(input.bookings)).toBe(before);
    });
    it("when result is false", () => {
      const input = makeInput({
        start: 630,
        end: 690,
        bookings: [
          { start: 700, end: 760 },
          { start: 600, end: 660 },
          { start: 800, end: 860 },
        ],
      });
      const before = JSON.stringify(input.bookings);
      expect(canBook(input)).toBe(false);
      expect(JSON.stringify(input.bookings)).toBe(before);
    });
  });
});

describe("AC2 duration feedback (Issues #1, #2)", () => {
  it("a 121-minute request returns TOO_LONG with the specific user-friendly message", () => {
    const room = ROOMS.find((r) => r.id === "lab-101")!;
    // 11:00-13:01 is 121 minutes, free of bookings; now is 08:00 so the start is in the future.
    const d = checkAvailability(room, 11 * 60, 11 * 60 + 121, 8 * 60);
    expect(d.available).toBe(false);
    expect(d.issues).toEqual([
      {
        code: "TOO_LONG",
        message: "Booking duration cannot exceed 120 minutes. Please choose a shorter time.",
      },
    ]);
  });
});

describe("isTouching (AC4 back-to-back, single source of truth for the UI note)", () => {
  // Existing booking: 600-660 (10:00-11:00).
  it("starts exactly when the booking ends (660-720) -> true", () => {
    expect(isTouching(660, 720, 600, 660)).toBe(true);
  });
  it("ends exactly when the booking starts (540-600) -> true", () => {
    expect(isTouching(540, 600, 600, 660)).toBe(true);
  });
  it("one minute gap on either side -> false", () => {
    expect(isTouching(661, 720, 600, 660)).toBe(false);
    expect(isTouching(540, 599, 600, 660)).toBe(false);
  });
  it("one minute of overlap on either side -> false", () => {
    expect(isTouching(659, 720, 600, 660)).toBe(false);
    expect(isTouching(540, 601, 600, 660)).toBe(false);
  });
  it("identical, covering and inside intervals -> false", () => {
    expect(isTouching(600, 660, 600, 660)).toBe(false);
    expect(isTouching(570, 690, 600, 660)).toBe(false);
    expect(isTouching(615, 645, 600, 660)).toBe(false);
  });
  it("is symmetric", () => {
    expect(isTouching(600, 660, 660, 720)).toBe(isTouching(660, 720, 600, 660));
    expect(isTouching(600, 660, 630, 690)).toBe(isTouching(630, 690, 600, 660));
  });
  it("invalid intervals never touch (empty, reversed, out of range, fractional)", () => {
    expect(isTouching(660, 660, 600, 660)).toBe(false);
    expect(isTouching(660, 600, 600, 660)).toBe(false);
    expect(isTouching(1380, 1441, 1441, 1500)).toBe(false);
    expect(isTouching(660.5, 720, 600, 660.5)).toBe(false);
  });
  it("a pair never both touches and overlaps (checked on a grid of requests)", () => {
    for (let aStart = 540; aStart <= 720; aStart += 30) {
      for (let aEnd = aStart + 30; aEnd <= 780; aEnd += 30) {
        expect(isTouching(aStart, aEnd, 600, 660) && intervalsOverlap(aStart, aEnd, 600, 660)).toBe(false);
      }
    }
  });
});
