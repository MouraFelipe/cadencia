import { useEffect, useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  createId,
  isDateKey,
  isMarkId,
  isTimeKey,
  timeKey,
  todayKey,
  type CheckMap,
  type Habit,
  type MarkId,
  type TimesMap,
} from "./logic";

type HabitPatch = {
  name?: string;
  mark?: MarkId;
  createdOn?: string;
};

type HabitState = {
  habits: Habit[];
  checks: CheckMap;
  times: TimesMap;
  addHabit: (name: string, mark: MarkId, createdOn: string) => void;
  updateHabit: (id: string, patch: HabitPatch) => void;
  deleteHabit: (id: string) => void;
  toggle: (id: string, date: string) => void;
  replaceAll: (habits: Habit[], checks: CheckMap, times?: TimesMap) => void;
};

function sanitizeChecks(value: unknown, habits: readonly Habit[]): { checks: CheckMap; dropped: boolean } {
  if (value == null) return { checks: {}, dropped: false };
  if (typeof value !== "object" || Array.isArray(value)) return { checks: {}, dropped: true };
  const source = value as Record<string, unknown>;
  const allowed = new Set(habits.map((habit) => habit.id));
  const checks: CheckMap = {};
  let dropped = false;
  for (const id of allowed) {
    if (!(id in source) || source[id] == null) continue;
    const dates = source[id];
    if (!Array.isArray(dates)) {
      dropped = true;
      continue;
    }
    const unique: string[] = [];
    for (const date of dates) {
      if (typeof date === "string" && isDateKey(date)) {
        if (!unique.includes(date)) unique.push(date);
      } else {
        dropped = true;
      }
    }
    unique.sort();
    if (unique.length > 0) checks[id] = unique;
  }
  return { checks, dropped };
}

const WRITE_ERROR = "Não foi possível salvar neste aparelho.";
export const FILE_SAVE_ERROR = "Não foi possível salvar o arquivo.";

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

export function reportFileSave(ok: boolean) {
  if (ok) {
    if (writeError === FILE_SAVE_ERROR) setWriteError(null);
    return;
  }
  setWriteError(FILE_SAVE_ERROR);
}

if (typeof window !== "undefined") {
  (window as Window & { __cadenciaSaveResult?: (ok: boolean) => void }).__cadenciaSaveResult = reportFileSave;
}

export function useWriteError() {
  return useSyncExternalStore(subscribeWriteError, getWriteError, () => null);
}

export const STORAGE_KEY = "cadencia-v1";
export const RECOVERY_KEY = "cadencia-v1-recovery";
export const RECOVERY_DISMISSED_KEY = "cadencia-v1-recovery-dismissed";
export const SCHEMA_VERSION = 1;

const recoveryListeners = new Set<() => void>();

function notifyRecovery() {
  for (const listener of recoveryListeners) listener();
}

export function readRecovery() {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(RECOVERY_KEY);
  } catch {
    return null;
  }
}

export function readRecoveryDismissed() {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(RECOVERY_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function subscribeRecovery(listener: () => void) {
  recoveryListeners.add(listener);
  return () => recoveryListeners.delete(listener);
}

export function useRecoveryRaw() {
  return useSyncExternalStore(subscribeRecovery, readRecovery, () => null);
}

/** Tela de recuperação: há cópia e a pessoa ainda não escolheu Continuar. */
export function useRecoveryPrompt() {
  return useSyncExternalStore(
    subscribeRecovery,
    () => (readRecoveryDismissed() ? null : readRecovery()),
    () => null,
  );
}

function quarantine(raw: string) {
  try {
    const copy = localStorage.getItem(RECOVERY_KEY);
    // Uma cópia que a pessoa ainda não viu não é trocada. Já vista, dá lugar à falha nova.
    if (copy == null || (copy !== raw && readRecoveryDismissed())) {
      localStorage.setItem(RECOVERY_KEY, raw);
      localStorage.removeItem(RECOVERY_DISMISSED_KEY);
    }
  } catch {
    /* a cópia é o melhor esforço; o app ainda abre */
  }
  notifyRecovery();
}

export function continueFromRecovery() {
  try {
    localStorage.setItem(RECOVERY_DISMISSED_KEY, "1");
  } catch {
    /* a cópia continua; a tela pode voltar na próxima abertura */
  }
  notifyRecovery();
  const { habits, checks } = useHabits.getState();
  useHabits.setState({ habits, checks });
}

export function recoveryCanBeRead(raw: string): boolean {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return false;
  }
  if (!parsed || typeof parsed !== "object") return false;
  const envelope = parsed as { state?: unknown; version?: unknown };
  const version = typeof envelope.version === "number" ? envelope.version : 0;
  if (version > SCHEMA_VERSION) return false;
  return !normalizePersisted(envelope.state).dropped;
}

export function restoreRecovery() {
  const raw = readRecovery();
  if (raw == null || !recoveryCanBeRead(raw)) return;
  localStorage.setItem(STORAGE_KEY, raw);
  localStorage.removeItem(RECOVERY_KEY);
  localStorage.removeItem(RECOVERY_DISMISSED_KEY);
  notifyRecovery();
}

function sanitizeTimes(value: unknown, checks: CheckMap): TimesMap {
  if (value == null || typeof value !== "object" || Array.isArray(value)) return {};
  const source = value as Record<string, unknown>;
  const times: TimesMap = {};
  for (const id of Object.keys(checks)) {
    const raw = source[id];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const entry: Record<string, string> = {};
    for (const date of checks[id] ?? []) {
      const time = (raw as Record<string, unknown>)[date];
      if (typeof time === "string" && isTimeKey(time)) entry[date] = time;
    }
    if (Object.keys(entry).length > 0) times[id] = entry;
  }
  return times;
}

function normalizeHabits(value: unknown): { habits: Habit[]; dropped: boolean } {
  if (value == null) return { habits: [], dropped: false };
  if (!Array.isArray(value)) return { habits: [], dropped: true };
  let dropped = false;
  const habits: Habit[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") {
      dropped = true;
      continue;
    }
    const habit = item as { id?: unknown; name?: unknown; mark?: unknown; createdOn?: unknown };
    const name = typeof habit.name === "string" ? habit.name.trim().slice(0, 48) : "";
    if (
      typeof habit.id !== "string" ||
      habit.id.length === 0 ||
      !name ||
      typeof habit.createdOn !== "string" ||
      !isDateKey(habit.createdOn)
    ) {
      dropped = true;
      continue;
    }
    habits.push({
      id: habit.id,
      name,
      mark: isMarkId(habit.mark) ? habit.mark : "sage",
      createdOn: habit.createdOn,
    });
  }
  return { habits, dropped };
}

function normalizePersisted(state: unknown): { habits: Habit[]; checks: CheckMap; times: TimesMap; dropped: boolean } {
  const raw = (state ?? {}) as { habits?: unknown; checks?: unknown; times?: unknown };
  const { habits, dropped } = normalizeHabits(raw.habits);
  const checks = sanitizeChecks(raw.checks, habits);
  return {
    habits,
    checks: checks.checks,
    times: sanitizeTimes(raw.times, checks.checks),
    dropped: dropped || checks.dropped,
  };
}

const storage = {
  getItem: (key: string) => {
    if (typeof window === "undefined") return null;
    let raw: string | null;
    try {
      raw = localStorage.getItem(key);
    } catch {
      return null;
    }
    if (raw == null) return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      quarantine(raw);
      return null;
    }
    if (!parsed || typeof parsed !== "object") {
      quarantine(raw);
      return null;
    }
    const envelope = parsed as { state?: unknown; version?: unknown };
    const version = typeof envelope.version === "number" ? envelope.version : 0;
    if (version > SCHEMA_VERSION) {
      quarantine(raw);
      return null;
    }
    const normalized = normalizePersisted(envelope.state);
    if (normalized.dropped) quarantine(raw);
    return JSON.stringify({
      state: { habits: normalized.habits, checks: normalized.checks, times: normalized.times },
      version: SCHEMA_VERSION,
    });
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
      times: {},
      addHabit: (name, mark, createdOn) => {
        const trimmed = name.trim().slice(0, 48);
        if (!trimmed) return;
        const today = todayKey();
        const start = isDateKey(createdOn) && createdOn <= today ? createdOn : today;
        const habit: Habit = {
          id: createId(),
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
        const kept = (checks[id] ?? []).filter((date) => isDateKey(date) && date <= today);
        if (kept.length === 0) delete checks[id];
        else checks[id] = kept;
        const times = { ...get().times };
        const keptTimes: Record<string, string> = {};
        for (const date of kept) {
          const time = times[id]?.[date];
          if (typeof time === "string" && isTimeKey(time)) keptTimes[date] = time;
        }
        if (Object.keys(keptTimes).length === 0) delete times[id];
        else times[id] = keptTimes;
        set({
          habits: get().habits.map((habit) => (habit.id === id ? nextHabit : habit)),
          checks,
          times,
        });
      },
      deleteHabit: (id) => {
        const checks = { ...get().checks };
        delete checks[id];
        const times = { ...get().times };
        delete times[id];
        set({ habits: get().habits.filter((habit) => habit.id !== id), checks, times });
      },
      toggle: (id, date) => {
        const habit = get().habits.find((item) => item.id === id);
        if (!habit || !isDateKey(date)) return;
        const today = todayKey();
        if (date < habit.createdOn || date > today) return;
        const current = get().checks[id] ?? [];
        const marked = current.includes(date);
        const next = marked ? current.filter((item) => item !== date) : [...current, date].sort();
        const checks = { ...get().checks };
        if (next.length === 0) delete checks[id];
        else checks[id] = next;
        const times = { ...get().times };
        const entry = { ...(times[id] ?? {}) };
        if (!marked && date === today) entry[date] = timeKey();
        else delete entry[date];
        if (Object.keys(entry).length === 0) delete times[id];
        else times[id] = entry;
        set({ checks, times });
      },
      replaceAll: (habits, checks, times) => {
        set({ habits, checks, times: sanitizeTimes(times ?? {}, checks) });
      },
    }),
    {
      name: STORAGE_KEY,
      version: SCHEMA_VERSION,
      storage: createJSONStorage(() => storage),
      skipHydration: true,
      partialize: (state) => ({ habits: state.habits, checks: state.checks, times: state.times }),
      migrate: (persisted) => {
        const normalized = normalizePersisted(persisted);
        return { habits: normalized.habits, checks: normalized.checks, times: normalized.times };
      },
      merge: (persisted, current) => {
        const normalized = normalizePersisted(persisted);
        return { ...current, habits: normalized.habits, checks: normalized.checks, times: normalized.times };
      },
    },
  ),
);

export function handleStorageEvent(event: Pick<StorageEvent, "key">) {
  if (event.key !== STORAGE_KEY) return;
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
