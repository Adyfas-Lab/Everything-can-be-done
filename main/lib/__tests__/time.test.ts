import { afterEach, describe, expect, it, vi } from "vitest";
import { jakartaDay, jakartaMonth, jakartaMonthStart } from "@/lib/time";

describe("WIB calendar helpers", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("rolls over day at 17:00:00Z (00:00:00 WIB)", () => {
    vi.useFakeTimers();

    vi.setSystemTime(new Date("2026-12-19T16:59:59Z"));
    expect(jakartaDay()).toBe("2026-12-19");

    vi.setSystemTime(new Date("2026-12-19T17:00:00Z"));
    expect(jakartaDay()).toBe("2026-12-20");
  });

  it("rolls over month and year at 31 Dec 17:00:00Z", () => {
    vi.useFakeTimers();

    vi.setSystemTime(new Date("2026-12-31T16:59:59Z"));
    const before = jakartaDay();
    expect(before).toBe("2026-12-31");
    expect(jakartaMonth(before)).toBe("2026-12");
    expect(jakartaMonthStart(before)).toBe("2026-12-01");

    vi.setSystemTime(new Date("2026-12-31T17:00:00Z"));
    const after = jakartaDay();
    expect(after).toBe("2027-01-01");
    expect(jakartaMonth(after)).toBe("2027-01");
    expect(jakartaMonthStart(after)).toBe("2027-01-01");
  });
});
