import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseBackup, serializeBackup } from "./backup";
import { currentStreak, timeKey, todayKey, toKey } from "./logic";
import { continueFromRecovery, FILE_SAVE_ERROR, getWriteError, handleStorageEvent, readRecovery, readRecoveryDismissed, recoveryCanBeRead, reportFileSave, restoreRecovery, STORAGE_KEY, useHabits } from "./store";

describe("6 falha ao salvar o arquivo", () => {
  it("avisa e limpa o aviso se a gravação seguinte funciona", () => {
    reportFileSave(false);
    expect(getWriteError()).toBe(FILE_SAVE_ERROR);
    reportFileSave(true);
    expect(getWriteError()).toBeNull();
  });
});

describe("P0-3 duas abas", () => {
  beforeEach(async () => {
    localStorage.clear();
    useHabits.setState({ habits: [], checks: {} });
    await useHabits.persist.rehydrate();
  });

  it("recarrega os dados quando a outra aba grava", async () => {
    useHabits.getState().addHabit("Ler", "sage", "2026-12-01");
    const raw = localStorage.getItem("cadencia-v1");
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!) as { state: { habits: { name: string }[] } };
    parsed.state.habits[0]!.name = "Correr";
    localStorage.setItem("cadencia-v1", JSON.stringify(parsed));

    handleStorageEvent({ key: "cadencia-v1" });
    await vi.waitFor(() => {
      expect(useHabits.getState().habits[0]?.name).toBe("Correr");
    });
  });

  it("ignora gravação de outra chave", async () => {
    useHabits.getState().addHabit("Ler", "sage", "2026-12-01");
    handleStorageEvent({ key: "outra" });
    await Promise.resolve();
    expect(useHabits.getState().habits[0]?.name).toBe("Ler");
  });
});

describe("P0-4 falha ao gravar", () => {
  beforeEach(async () => {
    localStorage.clear();
    useHabits.setState({ habits: [], checks: {} });
    await useHabits.persist.rehydrate();
  });

  it("avisa quando o aparelho recusa a gravação", () => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new DOMException("quota", "QuotaExceededError");
    };
    try {
      useHabits.getState().addHabit("Ler", "sage", "2026-12-28");
      expect(getWriteError()).toBe("Não foi possível salvar neste aparelho.");
    } finally {
      Storage.prototype.setItem = original;
    }
  });
});

function envelope(state: unknown, version = 0) {
  return JSON.stringify({ state, version });
}

describe("P0-5 leitura dos dados", () => {
  beforeEach(() => {
    localStorage.clear();
    useHabits.setState({ habits: [], checks: {} });
  });

  it("abre um arquivo da v1.0.0 sem perder hábito nem marcação", async () => {
    localStorage.setItem(
      STORAGE_KEY,
      envelope({
        habits: [{ id: "abc", name: "Ler", mark: "sage", createdOn: "2026-12-20" }],
        checks: { abc: ["2026-12-20", "2026-12-21"] },
      }),
    );
    await useHabits.persist.rehydrate();
    expect(useHabits.getState().habits).toEqual([
      { id: "abc", name: "Ler", mark: "sage", createdOn: "2026-12-20" },
    ]);
    expect(useHabits.getState().checks.abc).toEqual(["2026-12-20", "2026-12-21"]);
    expect(readRecovery()).toBeNull();
  });

  it("troca cor desconhecida pela padrão e mantém o hábito", async () => {
    localStorage.setItem(
      STORAGE_KEY,
      envelope({
        habits: [{ id: "abc", name: "Ler", mark: "neon", createdOn: "2026-12-20" }],
        checks: { abc: ["2026-12-20"] },
      }),
    );
    await useHabits.persist.rehydrate();
    expect(useHabits.getState().habits[0]).toMatchObject({ name: "Ler", mark: "sage" });
    expect(readRecovery()).toBeNull();
  });

  it("guarda o original corrompido e ainda termina de carregar", async () => {
    localStorage.setItem(STORAGE_KEY, "{");
    await useHabits.persist.rehydrate();
    expect(useHabits.persist.hasHydrated()).toBe(true);
    expect(useHabits.getState().habits).toEqual([]);
    expect(readRecovery()).toBe("{");
  });

  it("descarta hábito inválido sem apagar o original", async () => {
    const raw = envelope({
      habits: [
        { id: "ok", name: "Ler", mark: "sea", createdOn: "2026-12-20" },
        { id: "", name: "Quebrado", mark: "sage", createdOn: "2026-12-20" },
      ],
      checks: {},
    });
    localStorage.setItem(STORAGE_KEY, raw);
    await useHabits.persist.rehydrate();
    expect(useHabits.getState().habits.map((habit) => habit.name)).toEqual(["Ler"]);
    expect(readRecovery()).toBe(raw);
  });

  it("não aplica uma versão que este app não conhece", async () => {
    const raw = envelope(
      { habits: [{ id: "abc", name: "Futuro", mark: "sage", createdOn: "2026-12-20" }], checks: {} },
      99,
    );
    localStorage.setItem(STORAGE_KEY, raw);
    await useHabits.persist.rehydrate();
    expect(useHabits.getState().habits).toEqual([]);
    expect(readRecovery()).toBe(raw);
  });

  it("continuar grava um arquivo válido e mantém a cópia original", async () => {
    localStorage.setItem(STORAGE_KEY, "{");
    await useHabits.persist.rehydrate();
    continueFromRecovery();
    expect(readRecovery()).toBe("{");
    expect(readRecoveryDismissed()).toBe(true);
    expect(() => JSON.parse(localStorage.getItem(STORAGE_KEY)!)).not.toThrow();
  });

  it("só restaura uma cópia que este app consegue ler", async () => {
    const good = envelope({
      habits: [{ id: "abc", name: "Ler", mark: "sage", createdOn: "2026-12-20" }],
      checks: { abc: ["2026-12-20"] },
    });
    expect(recoveryCanBeRead(good)).toBe(true);
    expect(recoveryCanBeRead("{")).toBe(false);
    expect(recoveryCanBeRead(envelope({ habits: [], checks: {} }, 99))).toBe(false);
    expect(
      recoveryCanBeRead(
        envelope({
          habits: [{ id: "", name: "Quebrado", mark: "sage", createdOn: "2026-12-20" }],
          checks: {},
        }),
      ),
    ).toBe(false);

    localStorage.setItem(STORAGE_KEY, good);
    localStorage.setItem("cadencia-v1-recovery", "{");
    restoreRecovery();
    expect(localStorage.getItem(STORAGE_KEY)).toBe(good);
    expect(readRecovery()).toBe("{");

    localStorage.setItem("cadencia-v1-recovery", good);
    restoreRecovery();
    expect(readRecovery()).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBe(good);
  });
});

describe("P0-6 marcações antigas continuam gravadas", () => {
  beforeEach(async () => {
    localStorage.clear();
    useHabits.setState({ habits: [], checks: {} });
    await useHabits.persist.rehydrate();
  });

  it("avançar a data de início não apaga o que já foi marcado", () => {
    useHabits.getState().addHabit("Ler", "sage", "2026-12-01");
    const id = useHabits.getState().habits[0]!.id;
    useHabits.getState().toggle(id, "2026-12-01");
    useHabits.getState().toggle(id, "2026-12-02");
    useHabits.getState().updateHabit(id, { createdOn: "2026-12-10" });
    expect(useHabits.getState().habits[0]?.createdOn).toBe("2026-12-10");
    expect(useHabits.getState().checks[id]).toEqual(["2026-12-01", "2026-12-02"]);
    expect(currentStreak(useHabits.getState().checks[id] ?? [], "2026-12-10", "2026-12-10")).toBe(0);
  });

  it("a leitura também conserva dias anteriores à data de início", async () => {
    const raw = envelope({
      habits: [{ id: "abc", name: "Ler", mark: "sage", createdOn: "2026-12-10" }],
      checks: { abc: ["2026-12-01", "2026-12-10"] },
    });
    localStorage.setItem(STORAGE_KEY, raw);
    await useHabits.persist.rehydrate();
    expect(useHabits.getState().checks.abc).toEqual(["2026-12-01", "2026-12-10"]);
    expect(readRecovery()).toBeNull();
  });

  it("guarda uma cópia quando descarta marcação inválida", async () => {
    const raw = envelope({
      habits: [{ id: "abc", name: "Ler", mark: "sage", createdOn: "2026-12-01" }],
      checks: { abc: ["2026-12-01", "ontem"] },
    });
    localStorage.setItem(STORAGE_KEY, raw);
    await useHabits.persist.rehydrate();
    expect(useHabits.getState().habits[0]?.name).toBe("Ler");
    expect(useHabits.getState().checks.abc).toEqual(["2026-12-01"]);
    expect(readRecovery()).toBe(raw);
    expect(recoveryCanBeRead(raw)).toBe(false);
  });
});

describe("id do hábito sem crypto.randomUUID", () => {
  beforeEach(async () => {
    localStorage.clear();
    useHabits.setState({ habits: [], checks: {} });
    await useHabits.persist.rehydrate();
  });

  it("grava um hábito em página http, onde randomUUID não existe", () => {
    const cryptoObj = globalThis.crypto;
    const original = cryptoObj.randomUUID;
    Object.defineProperty(cryptoObj, "randomUUID", { value: undefined, configurable: true });
    try {
      useHabits.getState().addHabit("Ler", "sage", "2026-12-01");
      const id = useHabits.getState().habits.at(-1)?.id ?? "";
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
      useHabits.getState().addHabit("Correr", "sea", "2026-12-01");
      const second = useHabits.getState().habits.at(-1)?.id ?? "";
      expect(second).not.toBe(id);
    } finally {
      Object.defineProperty(cryptoObj, "randomUUID", { value: original, configurable: true });
    }
  });
});

describe("P0-7 substituir dados", () => {
  beforeEach(async () => {
    localStorage.clear();
    useHabits.setState({ habits: [], checks: {} });
    await useHabits.persist.rehydrate();
  });

  it("não mexe nos hábitos quando o arquivo é inválido e troca tudo de uma vez quando é válido", () => {
    useHabits.getState().addHabit("Ler", "sage", "2026-12-01");
    const id = useHabits.getState().habits[0]!.id;
    useHabits.getState().toggle(id, "2026-12-01");
    const before = useHabits.getState();
    expect(parseBackup("{").ok).toBe(false);
    expect(useHabits.getState().habits).toEqual(before.habits);
    expect(useHabits.getState().checks).toEqual(before.checks);

    const parsed = parseBackup(
      serializeBackup([{ id: "z", name: "Correr", mark: "sea", createdOn: "2026-12-02" }], { z: ["2026-12-02"] }),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    useHabits.getState().replaceAll(parsed.data.habits, parsed.data.checks, parsed.data.times);
    expect(useHabits.getState().habits).toEqual(parsed.data.habits);
    expect(useHabits.getState().checks).toEqual({ z: ["2026-12-02"] });
  });
});

function yesterdayKey(now = new Date()): string {
  return toKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
}

describe("9 hora da marcação", () => {
  beforeEach(async () => {
    localStorage.clear();
    useHabits.setState({ habits: [], checks: {}, times: {} });
    await useHabits.persist.rehydrate();
  });

  it("grava a hora no dia de hoje, não no dia passado, e apaga ao desmarcar", () => {
    const today = todayKey();
    const yesterday = yesterdayKey();
    useHabits.getState().addHabit("Ler", "sage", yesterday);
    const id = useHabits.getState().habits[0]!.id;
    const before = timeKey();
    useHabits.getState().toggle(id, today);
    const after = timeKey();
    const stored = useHabits.getState().times[id]?.[today];
    expect([before, after]).toContain(stored);
    useHabits.getState().toggle(id, yesterday);
    expect(useHabits.getState().checks[id]).toEqual([yesterday, today].sort());
    expect(useHabits.getState().times[id]?.[yesterday]).toBeUndefined();
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as { state: { times: Record<string, Record<string, string>> } };
    expect(saved.state.times[id]?.[today]).toBe(stored);
    useHabits.getState().toggle(id, today);
    expect(useHabits.getState().checks[id]).toEqual([yesterday]);
    expect(useHabits.getState().times[id]).toBeUndefined();
    const cleared = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as { state: { times: Record<string, unknown> } };
    expect(cleared.state.times[id]).toBeUndefined();
  });

  it("marcações antigas sem hora continuam válidas e uma hora inválida não apaga o dia", async () => {
    localStorage.setItem(
      STORAGE_KEY,
      envelope({
        habits: [{ id: "abc", name: "Ler", mark: "sage", createdOn: "2026-12-20" }],
        checks: { abc: ["2026-12-20", "2026-12-21"] },
      }),
    );
    await useHabits.persist.rehydrate();
    expect(useHabits.getState().checks.abc).toEqual(["2026-12-20", "2026-12-21"]);
    expect(useHabits.getState().times).toEqual({});

    localStorage.setItem(
      STORAGE_KEY,
      envelope({
        habits: [{ id: "abc", name: "Ler", mark: "sage", createdOn: "2026-12-20" }],
        checks: { abc: ["2026-12-20", "2026-12-21"] },
        times: { abc: { "2026-12-20": "08:15", "2026-12-21": "99:99", "2026-12-22": "07:00" } },
      }),
    );
    await useHabits.persist.rehydrate();
    expect(useHabits.getState().checks.abc).toEqual(["2026-12-20", "2026-12-21"]);
    expect(useHabits.getState().times).toEqual({ abc: { "2026-12-20": "08:15" } });
    expect(readRecovery()).toBeNull();
  });
});

describe("segunda falha de leitura", () => {
  beforeEach(() => {
    localStorage.clear();
    useHabits.setState({ habits: [], checks: {} });
  });

  it("guarda a cópia nova e avisa de novo, mesmo com uma antiga já vista", async () => {
    localStorage.setItem(STORAGE_KEY, "{antiga");
    await useHabits.persist.rehydrate();
    continueFromRecovery();
    expect(readRecoveryDismissed()).toBe(true);

    localStorage.setItem(STORAGE_KEY, "{nova");
    await useHabits.persist.rehydrate();
    expect(readRecovery()).toBe("{nova");
    expect(readRecoveryDismissed()).toBe(false);
  });

  it("não avisa de novo sobre a mesma falha que a pessoa já viu", async () => {
    localStorage.setItem(STORAGE_KEY, "{antiga");
    await useHabits.persist.rehydrate();
    continueFromRecovery();
    localStorage.setItem(STORAGE_KEY, "{antiga");
    await useHabits.persist.rehydrate();
    expect(readRecovery()).toBe("{antiga");
    expect(readRecoveryDismissed()).toBe(true);
  });

  it("não troca a cópia que a pessoa ainda não viu", async () => {
    localStorage.setItem(STORAGE_KEY, "{antiga");
    await useHabits.persist.rehydrate();
    localStorage.setItem(STORAGE_KEY, "{nova");
    await useHabits.persist.rehydrate();
    expect(readRecovery()).toBe("{antiga");
  });
});
