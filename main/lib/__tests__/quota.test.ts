import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildQuotaSnapshot,
  computeInputEstimate,
  evaluateReserve,
  preFlightCheckAndIncrementRun,
  QuotaError,
  type QuotaManager,
  type UsageSummary,
} from "@/lib/quota";
import {
  toLimitSnapshot,
  validateAdminLimitUpdate,
} from "@/lib/db/repositories/limits";
import { jakartaDay, jakartaMonth, jakartaMonthStart } from "@/lib/time";
import { AppApiError } from "@/lib/api-error";

type Row = {
  tokensIn: number;
  tokensOut: number;
  runs: number;
};

type Limits = {
  daily_tokens: number;
  monthly_tokens: number;
  daily_runs: number;
  max_output_tokens: number;
  is_active: boolean;
};

function createInMemoryQuotaManager(initialLimits: Limits) {
  let limits: Limits = { ...initialLimits };
  const dailyRows = new Map<string, Row>();
  let failReserveError: Error | null = null;
  let reserveLock = Promise.resolve();

  const keyFor = (userId: string, day: string) => `${userId}:${day}`;
  const getRow = (userId: string, day: string): Row => {
    const k = keyFor(userId, day);
    const existing = dailyRows.get(k);
    if (existing) return existing;
    const created: Row = { tokensIn: 0, tokensOut: 0, runs: 0 };
    dailyRows.set(k, created);
    return created;
  };

  const sumForMonth = (userId: string, day: string): UsageSummary => {
    const monthStart = jakartaMonthStart(day);
    let tokensInMonth = 0;
    let tokensOutMonth = 0;
    let runsMonth = 0;
    let tokensInToday = 0;
    let tokensOutToday = 0;
    let runsToday = 0;

    for (const [k, row] of dailyRows.entries()) {
      const [rowUser, rowDay] = k.split(":");
      if (rowUser !== userId) continue;
      if (rowDay >= monthStart && rowDay <= day) {
        tokensInMonth += row.tokensIn;
        tokensOutMonth += row.tokensOut;
        runsMonth += row.runs;
        if (rowDay === day) {
          tokensInToday = row.tokensIn;
          tokensOutToday = row.tokensOut;
          runsToday = row.runs;
        }
      }
    }

    return {
      day,
      month: jakartaMonth(day),
      daily: {
        tokens_in: tokensInToday,
        tokens_out: tokensOutToday,
        total_tokens: tokensInToday + tokensOutToday,
        runs: runsToday,
      },
      monthly: {
        tokens_in: tokensInMonth,
        tokens_out: tokensOutMonth,
        total_tokens: tokensInMonth + tokensOutMonth,
        runs: runsMonth,
      },
    };
  };

  const manager: QuotaManager = {
    getLimits: async () => ({ ...limits }),
    getUsageSummary: async (userId, now = new Date()) =>
      sumForMonth(userId, jakartaDay(now)),
    incrementRun: async (userId, dailyRuns, now = new Date()) => {
      const day = jakartaDay(now);
      if (dailyRuns <= 0) return { ok: false, runs: 0, day };
      const row = getRow(userId, day);
      if (row.runs >= dailyRuns) return { ok: false, runs: row.runs, day };
      row.runs += 1;
      return { ok: true, runs: row.runs, day };
    },
    reserveLlmCall: async ({ userId, inputChars, now = new Date() }) => {
      const prev = reserveLock;
      let release!: () => void;
      reserveLock = new Promise<void>((res) => {
        release = res;
      });
      await prev;
      try {
        if (failReserveError) {
          throw failReserveError;
        }
        const day = jakartaDay(now);
        const summary = sumForMonth(userId, day);
        const currentLimits = { ...limits };
        const evalRes = evaluateReserve({
          limits: currentLimits,
          usedToday: summary.daily.total_tokens,
          usedMonth: summary.monthly.total_tokens,
          inputChars,
        });
        const row = getRow(userId, day);
        row.tokensIn += evalRes.inputEstimate;
        row.tokensOut += evalRes.reserveOutput;
        return {
          day,
          inputEstimate: evalRes.inputEstimate,
          reserveOutput: evalRes.reserveOutput,
          limits: currentLimits,
        };
      } finally {
        release();
      }
    },
    reconcileLlmUsage: async ({
      userId,
      day,
      inputEstimate,
      reserveOutput,
      actualInput,
      actualOutput,
    }) => {
      const row = getRow(userId, day);
      row.tokensIn = Math.max(0, row.tokensIn + (actualInput - inputEstimate));
      row.tokensOut = Math.max(
        0,
        row.tokensOut + (actualOutput - reserveOutput),
      );
      const summary = sumForMonth(userId, day);
      return {
        dailyTokensUsed: summary.daily.total_tokens,
        monthlyTokensUsed: summary.monthly.total_tokens,
      };
    },
    releaseReservation: async ({ userId, day, inputEstimate, reserveOutput }) => {
      const row = getRow(userId, day);
      row.tokensIn = Math.max(0, row.tokensIn - inputEstimate);
      row.tokensOut = Math.max(0, row.tokensOut - reserveOutput);
    },
  };

  return {
    manager,
    setLimits: (next: Partial<Limits>) => {
      limits = { ...limits, ...next };
    },
    seedUsage: (userId: string, day: string, data: Partial<Row>) => {
      const row = getRow(userId, day);
      row.tokensIn = data.tokensIn ?? row.tokensIn;
      row.tokensOut = data.tokensOut ?? row.tokensOut;
      row.runs = data.runs ?? row.runs;
    },
    getRow: (userId: string, day: string) => ({ ...getRow(userId, day) }),
    setReserveFailure: (err: Error | null) => {
      failReserveError = err;
    },
  };
}

describe("quota enforcement contract", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("1. enforces daily_runs and resets next WIB day", async () => {
    vi.useFakeTimers();
    const { manager } = createInMemoryQuotaManager({
      daily_tokens: 20000,
      monthly_tokens: 200000,
      daily_runs: 2,
      max_output_tokens: 320,
      is_active: true,
    });

    vi.setSystemTime(new Date("2026-12-19T16:59:59Z"));
    expect((await preFlightCheckAndIncrementRun({ userId: "u1", isLlmMode: true, manager })).runs).toBe(1);
    expect((await preFlightCheckAndIncrementRun({ userId: "u1", isLlmMode: true, manager })).runs).toBe(2);
    await expect(
      preFlightCheckAndIncrementRun({ userId: "u1", isLlmMode: true, manager }),
    ).rejects.toMatchObject({ code: "DAILY_RUN_LIMIT", status: 429 });

    vi.setSystemTime(new Date("2026-12-19T17:00:00Z"));
    expect((await preFlightCheckAndIncrementRun({ userId: "u1", isLlmMode: true, manager })).runs).toBe(1);
  });

  it("2. enforces daily_tokens limit", async () => {
    const { manager, seedUsage } = createInMemoryQuotaManager({
      daily_tokens: 500,
      monthly_tokens: 200000,
      daily_runs: 50,
      max_output_tokens: 320,
      is_active: true,
    });
    const now = new Date("2026-12-19T05:00:00Z");
    seedUsage("u1", "2026-12-19", { tokensIn: 300, tokensOut: 200 });

    await expect(
      preFlightCheckAndIncrementRun({ userId: "u1", isLlmMode: true, now, manager }),
    ).rejects.toMatchObject({ code: "DAILY_TOKEN_LIMIT", status: 429 });
    await expect(
      manager.reserveLlmCall({ userId: "u1", inputChars: 30, now }),
    ).rejects.toMatchObject({ code: "DAILY_TOKEN_LIMIT" });
  });

  it("3. enforces monthly_tokens limit and checks daily before monthly", async () => {
    const { manager, seedUsage } = createInMemoryQuotaManager({
      daily_tokens: 5000,
      monthly_tokens: 1000,
      daily_runs: 50,
      max_output_tokens: 320,
      is_active: true,
    });
    const now = new Date("2026-12-19T05:00:00Z");
    seedUsage("u1", "2026-12-05", { tokensIn: 700, tokensOut: 300 });

    await expect(
      manager.reserveLlmCall({ userId: "u1", inputChars: 30, now }),
    ).rejects.toMatchObject({ code: "MONTHLY_TOKEN_LIMIT" });

    seedUsage("u1", "2026-12-19", { tokensIn: 5000, tokensOut: 0 });
    await expect(
      manager.reserveLlmCall({ userId: "u1", inputChars: 30, now }),
    ).rejects.toMatchObject({ code: "DAILY_TOKEN_LIMIT" });
  });

  it("4. allows only one concurrent reserve when remaining fits one call", async () => {
    const { manager, getRow } = createInMemoryQuotaManager({
      daily_tokens: 350,
      monthly_tokens: 20000,
      daily_runs: 50,
      max_output_tokens: 200,
      is_active: true,
    });
    const now = new Date("2026-12-19T05:00:00Z");
    const results = await Promise.allSettled([
      manager.reserveLlmCall({ userId: "u1", inputChars: 150, now }),
      manager.reserveLlmCall({ userId: "u1", inputChars: 150, now }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    const row = getRow("u1", "2026-12-19");
    expect(row.tokensIn).toBeGreaterThanOrEqual(0);
    expect(row.tokensOut).toBeGreaterThanOrEqual(0);
  });

  it("5. reconciles reserve deltas accurately (1000->700 in, 320->200 out = +900)", async () => {
    const { manager, seedUsage, getRow } = createInMemoryQuotaManager({
      daily_tokens: 20000,
      monthly_tokens: 200000,
      daily_runs: 50,
      max_output_tokens: 320,
      is_active: true,
    });
    seedUsage("u1", "2026-12-19", { tokensIn: 1000, tokensOut: 320 });

    const reconciled = await manager.reconcileLlmUsage({
      userId: "u1",
      day: "2026-12-19",
      inputEstimate: 1000,
      reserveOutput: 320,
      actualInput: 700,
      actualOutput: 200,
    });

    expect(reconciled.dailyTokensUsed).toBe(900);
    expect(getRow("u1", "2026-12-19")).toEqual({
      tokensIn: 700,
      tokensOut: 200,
      runs: 0,
    });
  });

  it("6. releases reservation cleanly when LLM call fails", async () => {
    const { manager, getRow } = createInMemoryQuotaManager({
      daily_tokens: 20000,
      monthly_tokens: 200000,
      daily_runs: 50,
      max_output_tokens: 320,
      is_active: true,
    });
    const now = new Date("2026-12-19T05:00:00Z");
    const res = await manager.reserveLlmCall({
      userId: "u1",
      inputChars: 300,
      now,
    });
    await manager.releaseReservation({
      userId: "u1",
      day: res.day,
      inputEstimate: res.inputEstimate,
      reserveOutput: res.reserveOutput,
    });

    expect(getRow("u1", "2026-12-19")).toEqual({
      tokensIn: 0,
      tokensOut: 0,
      runs: 0,
    });
  });

  it("7. separates monthly totals cleanly across WIB month boundary", async () => {
    const { manager, seedUsage } = createInMemoryQuotaManager({
      daily_tokens: 20000,
      monthly_tokens: 200000,
      daily_runs: 50,
      max_output_tokens: 320,
      is_active: true,
    });
    seedUsage("u1", "2026-12-31", { tokensIn: 1000, tokensOut: 500, runs: 3 });

    const before = await manager.getUsageSummary(
      "u1",
      new Date("2026-12-31T16:59:59Z"),
    );
    expect(before.monthly.total_tokens).toBe(1500);

    const after = await manager.getUsageSummary(
      "u1",
      new Date("2026-12-31T17:00:00Z"),
    );
    expect(after.month).toBe("2027-01");
    expect(after.monthly.total_tokens).toBe(0);
    expect(after.daily.runs).toBe(0);
  });

  it("8. mock mode increments runs without consuming tokens", async () => {
    const { manager, getRow } = createInMemoryQuotaManager({
      daily_tokens: 0,
      monthly_tokens: 0,
      daily_runs: 5,
      max_output_tokens: 320,
      is_active: true,
    });
    const now = new Date("2026-12-19T05:00:00Z");
    const result = await preFlightCheckAndIncrementRun({
      userId: "u1",
      isLlmMode: false,
      now,
      manager,
    });

    expect(result.runs).toBe(1);
    expect(getRow("u1", "2026-12-19")).toEqual({
      tokensIn: 0,
      tokensOut: 0,
      runs: 1,
    });
  });

  it("9. applies admin limit changes immediately and forbids self-deactivation", async () => {
    const { manager, setLimits } = createInMemoryQuotaManager({
      daily_tokens: 20000,
      monthly_tokens: 200000,
      daily_runs: 50,
      max_output_tokens: 320,
      is_active: true,
    });

    expect(() =>
      validateAdminLimitUpdate({
        targetUserId: "admin-1",
        changedBy: "admin-1",
        patch: { is_active: false },
      }),
    ).toThrow(AppApiError);

    const validPatch = validateAdminLimitUpdate({
      targetUserId: "user-1",
      changedBy: "admin-1",
      patch: { max_output_tokens: 120, daily_tokens: 1000, reason: "tuning" },
    });
    expect(validPatch.max_output_tokens).toBe(120);

    setLimits({ max_output_tokens: 120, daily_tokens: 1000 });
    const res = await manager.reserveLlmCall({
      userId: "user-1",
      inputChars: 30,
      now: new Date("2026-12-19T05:00:00Z"),
    });
    expect(res.reserveOutput).toBe(120);

    const snapshot = toLimitSnapshot({
      userId: "user-1",
      dailyTokens: 1000,
      monthlyTokens: 200000,
      dailyRuns: 50,
      maxOutputTokens: 120,
      isActive: true,
      updatedBy: "admin-1",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    expect(snapshot.max_output_tokens).toBe(120);
  });

  it("10. fails closed when DB is unavailable during pre-flight or reserve", async () => {
    const { manager, setReserveFailure } = createInMemoryQuotaManager({
      daily_tokens: 20000,
      monthly_tokens: 200000,
      daily_runs: 50,
      max_output_tokens: 320,
      is_active: true,
    });

    const brokenError = new Error("ECONNREFUSED database down");
    setReserveFailure(brokenError);

    await expect(
      manager.reserveLlmCall({
        userId: "u1",
        inputChars: 30,
        now: new Date("2026-12-19T05:00:00Z"),
      }),
    ).rejects.toThrow("ECONNREFUSED");

    const brokenManager: QuotaManager = {
      ...manager,
      getLimits: async () => {
        throw brokenError;
      },
    };
    await expect(
      preFlightCheckAndIncrementRun({
        userId: "u1",
        isLlmMode: true,
        manager: brokenManager,
      }),
    ).rejects.toMatchObject({ code: "DB_UNAVAILABLE", status: 503 });
  });

  it("11. caps effective max_output_tokens and rejects reserveOutput < 16", () => {
    const inputEstimate = computeInputEstimate(300);
    expect(inputEstimate).toBe(132);

    const capped = evaluateReserve({
      limits: {
        daily_tokens: 200,
        monthly_tokens: 1000,
        max_output_tokens: 320,
        is_active: true,
      },
      usedToday: 0,
      usedMonth: 0,
      inputChars: 300,
    });
    expect(capped.reserveOutput).toBe(68);

    expect(() =>
      evaluateReserve({
        limits: {
          daily_tokens: 145,
          monthly_tokens: 1000,
          max_output_tokens: 320,
          is_active: true,
        },
        usedToday: 0,
        usedMonth: 0,
        inputChars: 300,
      }),
    ).toThrow(QuotaError);

    const snap = buildQuotaSnapshot({
      limits: { daily_tokens: 1000, monthly_tokens: 5000 },
      dailyTokensUsed: 1200,
      monthlyTokensUsed: 6000,
    });
    expect(snap.remaining_daily_tokens).toBe(0);
    expect(snap.remaining_monthly_tokens).toBe(0);
  });
});
