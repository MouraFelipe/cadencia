import { useEffect, useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  isDateKey,
  isMarkId,
  todayKey,
  type CheckMap,
  type Habit,
  type MarkId,
} from "./logic";

type HabitPatch = {
  name?: string;
  mark?: MarkId;
  createdOn?: string;
};

type HabitState = {
  habits: Habit[];
  checks: CheckMap;
  addHabit: (name: string, mark: MarkId, createdOn: string) => void;
  updateHabit: (id: string, patch: HabitPatch) => void;
  deleteHabit: (id: string) => void;
  toggle: (id: string, date: string) => void;
};

function isHabit(value: unknown): value is Habit {
  if (!value || typeof value !== "object") return false;
  const habit = value as Habit;
  return (
    typeof habit.id === "string" &&
    habit.id.length > 0 &&
    typeof habit.name === "string" &&
    habit.name.trim().length > 0 &&
    isMarkId(habit.mark) &&
    typeof habit.createdOn === "string" &&
    isDateKey(habit.createdOn)
  );
}

function sanitizeChecks(value: unknown, habits: readonly Habit[]): CheckMap {
  if (!value || typeof value !== "object") return {};
  const source = value as Record<string, unknown>;
  const allowed = new Set(habits.map((habit) => habit.id));
  const checks: CheckMap = {};
  for (const id of allowed) {
    const dates = source[id];
    if (!Array.isArray(dates)) continue;
    const habit = habits.find((item) => item.id === id);
    if (!habit) continue;
    const unique = [
      ...new Set(
        dates.filter(
          (date): date is string =>
            typeof date === "string" && isDateKey(date) && date >= habit.createdOn,
        ),
      ),
    ].sort();
    if (unique.length > 0) checks[id] = unique;
  }
  return checks;
}

const WRITE_ERROR = "Não foi possível salvar neste aparelho.";

let writeError: string | null = null;
const writeListeners = new Set<() => void>();

export function getWriteError() {
  return writeError;
}

export function subscribeWriteError(listener: () => void) {
  writeListeners.add(listener);
  return () => writeListeners.delete(listener);
}

function setWriteError(message: string | null) {
  if (writeError === message) return;
  writeError = message;
  for (const listener of writeListeners) listener();
}

export function useWriteError() {
  return useSyncExternalStore(subscribeWriteError, getWriteError, () => null);
}

const storage = {
  getItem: (key: string) => {
    if (typeof window === "undefined") return null;
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key: string, value: string) => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(key, value);
      setWriteError(null);
    } catch {
      setWriteError(WRITE_ERROR);
    }
  },
  removeItem: (key: string) => {
    if (typeof window === "undefined") return;
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  },
};

export const useHabits = create<HabitState>()(
  persist(
    (set, get) => ({
      habits: [],
      checks: {},
      addHabit: (name, mark, createdOn) => {
        const trimmed = name.trim().slice(0, 48);
        if (!trimmed) return;
        const today = todayKey();
        const start = isDateKey(createdOn) && createdOn <= today ? createdOn : today;
        const habit: Habit = {
          id: crypto.randomUUID(),
          name: trimmed,
          mark,
          createdOn: start,
        };
        set({ habits: [...get().habits, habit] });
      },
      updateHabit: (id, patch) => {
        const current = get().habits.find((habit) => habit.id === id);
        if (!current) return;
        const today = todayKey();
        const name = patch.name !== undefined ? patch.name.trim().slice(0, 48) : current.name;
        if (!name) return;
        const createdOn =
          patch.createdOn && isDateKey(patch.createdOn) && patch.createdOn <= today
            ? patch.createdOn
            : current.createdOn;
        const nextHabit: Habit = {
          ...current,
          name,
          mark: patch.mark ?? current.mark,
          createdOn,
        };
        const checks = { ...get().checks };
        checks[id] = (checks[id] ?? []).filter((date) => date >= createdOn && date <= today);
        if (checks[id]?.length === 0) delete checks[id];
        set({
          habits: get().habits.map((habit) => (habit.id === id ? nextHabit : habit)),
          checks,
        });
      },
      deleteHabit: (id) => {
        const checks = { ...get().checks };
        delete checks[id];
        set({ habits: get().habits.filter((habit) => habit.id !== id), checks });
      },
      toggle: (id, date) => {
        const habit = get().habits.find((item) => item.id === id);
        if (!habit || !isDateKey(date)) return;
        const today = todayKey();
        if (date < habit.createdOn || date > today) return;
        const current = get().checks[id] ?? [];
        const next = current.includes(date)
          ? current.filter((item) => item !== date)
          : [...current, date].sort();
        const checks = { ...get().checks };
        if (next.length === 0) delete checks[id];
        else checks[id] = next;
        set({ checks });
      },
    }),
    {
      name: "cadencia-v1",
      storage: createJSONStorage(() => storage),
      skipHydration: true,
      partialize: (state) => ({ habits: state.habits, checks: state.checks }),
      merge: (persisted, current) => {
        const raw = persisted as { habits?: unknown; checks?: unknown } | undefined;
        const habits = Array.isArray(raw?.habits) ? raw.habits.filter(isHabit) : [];
        return { ...current, habits, checks: sanitizeChecks(raw?.checks, habits) };
      },
    },
  ),
);

export function handleStorageEvent(event: Pick<StorageEvent, "key">) {
  if (event.key !== "cadencia-v1") return;
  void useHabits.persist.rehydrate();
}

export function useHabitsHydrated() {
  const hydrated = useSyncExternalStore(
    (onStoreChange) => useHabits.persist.onFinishHydration(onStoreChange),
    () => useHabits.persist.hasHydrated(),
    () => false,
  );

  useEffect(() => {
    if (!useHabits.persist.hasHydrated()) void useHabits.persist.rehydrate();
    function onStorage(event: StorageEvent) {
      handleStorageEvent(event);
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return hydrated;
}
