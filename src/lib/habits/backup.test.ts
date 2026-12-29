import { describe, expect, it } from "vitest";
import { parseBackup, serializeBackup } from "./backup";
import type { Habit } from "./logic";

const habit: Habit = { id: "abc", name: "Ler", mark: "sage", createdOn: "2026-12-01" };

describe("P0-7 backup", () => {
  it("exportar e importar devolve os mesmos hábitos e marcações", () => {
    const raw = serializeBackup([habit], { abc: ["2026-12-01", "2026-12-02"] });
    const parsed = parseBackup(raw);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.habits).toEqual([habit]);
    expect(parsed.data.checks).toEqual({ abc: ["2026-12-01", "2026-12-02"] });
  });

  it("aceita o arquivo cru da v1.0.0", () => {
    const raw = JSON.stringify({
      state: { habits: [habit], checks: { abc: ["2026-12-01"] } },
      version: 0,
    });
    const parsed = parseBackup(raw);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.habits).toEqual([habit]);
  });

  it("rejeita arquivo inválido e arquivo com um hábito quebrado no meio", () => {
    expect(parseBackup("{").ok).toBe(false);
    expect(parseBackup("null").ok).toBe(false);
    const mixed = serializeBackup([habit], { abc: ["2026-12-01"] });
    const body = JSON.parse(mixed) as { habits: unknown[] };
    body.habits.push({ id: "", name: "Quebrado", mark: "sage", createdOn: "2026-12-01" });
    const parsed = parseBackup(JSON.stringify(body));
    expect(parsed.ok).toBe(false);
  });

  it("troca cor desconhecida pela padrão sem recusar o arquivo", () => {
    const raw = serializeBackup([{ ...habit, mark: "neon" as Habit["mark"] }], {});
    const parsed = parseBackup(raw);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.habits[0]?.mark).toBe("sage");
  });

  it("recusa versão que este app não conhece", () => {
    const body = JSON.parse(serializeBackup([habit], {})) as { version: number };
    body.version = 99;
    expect(parseBackup(JSON.stringify(body)).ok).toBe(false);
  });
});
