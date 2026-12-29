import { beforeEach, describe, expect, it, vi } from "vitest";
import { getWriteError, handleStorageEvent, useHabits } from "./store";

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
