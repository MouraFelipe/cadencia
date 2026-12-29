import { describe, expect, it } from "vitest";
import { advanceClock, msUntilNextMidnight } from "./logic";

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
