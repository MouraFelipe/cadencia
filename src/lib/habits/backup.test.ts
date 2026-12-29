import { describe, expect, it } from "vitest";
import { parseBackup, serializeBackup, openBackup } from "./backup";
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

  it("grava e lê a hora, e aceita arquivo antigo sem hora", () => {
    const raw = serializeBackup(
      [habit],
      { abc: ["2026-12-01"] },
      { abc: { "2026-12-01": "09:41", "2026-12-02": "08:00", "2026-12-01-extra": "nope" } },
    );
    const parsed = parseBackup(raw);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.checks).toEqual({ abc: ["2026-12-01"] });
    expect(parsed.data.times).toEqual({ abc: { "2026-12-01": "09:41" } });
    const handwritten = JSON.stringify({
      app: "cadencia",
      version: 1,
      habits: [habit],
      checks: { abc: ["2026-12-01", "2026-12-03"] },
      times: { abc: { "2026-12-01": "09:41", "2026-12-03": "99:99" } },
    });
    const mixed = parseBackup(handwritten);
    expect(mixed.ok).toBe(true);
    if (!mixed.ok) return;
    expect(mixed.data.checks.abc).toEqual(["2026-12-01", "2026-12-03"]);
    expect(mixed.data.times).toEqual({ abc: { "2026-12-01": "09:41" } });

    const old = JSON.stringify({
      state: { habits: [habit], checks: { abc: ["2026-12-01"] } },
      version: 0,
    });
    const legacy = parseBackup(old);
    expect(legacy.ok).toBe(true);
    if (!legacy.ok) return;
    expect(legacy.data.habits).toEqual([habit]);
    expect(legacy.data.checks).toEqual({ abc: ["2026-12-01"] });
    expect(legacy.data.times).toEqual({});
  });

  it("recusa versão que este app não conhece", () => {
    const body = JSON.parse(serializeBackup([habit], {})) as { version: number };
    body.version = 99;
    expect(parseBackup(JSON.stringify(body)).ok).toBe(false);
  });

  it("no Android pede o arquivo ao app e no navegador usa o campo de arquivo", () => {
    const host = window as Window & {
      CadenciaAndroid?: { openText: () => void };
      __cadenciaOpenResult?: (text: string | false | null) => void;
    };
    const opened: string[] = [];
    const errors: string[] = [];
    let inputs = 0;
    host.CadenciaAndroid = {
      openText() {
        host.__cadenciaOpenResult?.('{"app":"cadencia"}');
      },
    };
    openBackup(
      (text) => opened.push(text),
      () => errors.push("erro"),
      () => {
        inputs += 1;
      },
    );
    expect(opened).toEqual(['{"app":"cadencia"}']);
    expect(inputs).toBe(0);

    delete host.CadenciaAndroid;
    openBackup(
      (text) => opened.push(text),
      () => errors.push("erro"),
      () => {
        inputs += 1;
      },
    );
    expect(inputs).toBe(1);

    host.CadenciaAndroid = {
      openText() {
        host.__cadenciaOpenResult?.(false);
      },
    };
    openBackup(
      () => opened.push("nao"),
      () => errors.push("erro"),
      () => {
        inputs += 1;
      },
    );
    expect(errors).toEqual(["erro"]);
    expect(inputs).toBe(1);
    delete host.CadenciaAndroid;
    delete host.__cadenciaOpenResult;
  });
});
