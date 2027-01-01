import { describe, expect, it } from "vitest";
import { advanceClock, addDays, bestStreak, currentStreak, msUntilNextMidnight, tally, todayKey } from "./logic";

describe("P0-1 virada do dia", () => {
  it("mantém o dia enquanto a meia-noite não passou", () => {
    const now = new Date(2026, 11, 28, 23, 59, 0);
    expect(advanceClock("2026-12-28", "2026-12-28", now)).toEqual({
      today: "2026-12-28",
      anchor: "2026-12-28",
    });
  });

  it("avança hoje e a vista de hoje na virada", () => {
    const now = new Date(2026, 11, 29, 0, 0, 1);
    expect(advanceClock("2026-12-28", "2026-12-28", now)).toEqual({
      today: "2026-12-29",
      anchor: "2026-12-29",
    });
  });

  it("não muda a semana que a pessoa estava vendo", () => {
    const now = new Date(2026, 11, 29, 0, 0, 1);
    expect(advanceClock("2026-12-28", "2026-12-01", now)).toEqual({
      today: "2026-12-29",
      anchor: "2026-12-01",
    });
  });

  it("agenda a próxima meia-noite no futuro", () => {
    const wait = msUntilNextMidnight(new Date(2026, 11, 28, 23, 0, 0));
    expect(wait).toBe(60 * 60 * 1000);
  });
});

describe("P0-6 marcações anteriores à data de início", () => {
  it("não entram na sequência nem no recorde", () => {
    const dates = ["2026-12-01", "2026-12-02", "2026-12-10"];
    expect(currentStreak(dates, "2026-12-10", "2026-12-10")).toBe(1);
    expect(bestStreak(dates, "2026-12-10")).toBe(1);
    expect(bestStreak(dates, "2026-12-01")).toBe(2);
  });

  it("voltam a contar se a data de início recua", () => {
    expect(currentStreak(["2026-12-01", "2026-12-02"], "2026-12-02", "2026-12-01")).toBe(2);
  });

  it("não entram na taxa do período", () => {
    const habit = { id: "a", name: "Ler", mark: "sage" as const, createdOn: "2026-12-10" };
    const score = tally([habit], { a: ["2026-12-01", "2026-12-10"] }, "2026-12-01", "2026-12-10", "2026-12-10");
    expect(score).toEqual({ done: 1, total: 1 });
  });
});

describe("relógio auxiliar", () => {
  it("hoje e dias relativos existem", () => {
    expect(todayKey(new Date(2026, 11, 28, 12))).toBe("2026-12-28");
    expect(addDays("2026-12-28", 1)).toBe("2026-12-29");
  });
});

