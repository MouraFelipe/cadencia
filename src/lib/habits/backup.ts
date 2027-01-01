import { isDateKey, isMarkId, type CheckMap, type Habit, type TimesMap } from "./logic";
import { SCHEMA_VERSION } from "./store";

const INVALID = "Este arquivo não é um backup do Cadência.";
const NEWER = "Este arquivo foi feito por uma versão mais nova do Cadência.";

export type BackupData = {
  habits: Habit[];
  checks: CheckMap;
  times: TimesMap;
};

export type BackupResult = { ok: true; data: BackupData } | { ok: false; error: string };

type AndroidBridge = {
  saveText?: (name: string, contents: string, mime: string) => void;
  openText?: () => void;
};

function keepTimes(value: unknown, checks: CheckMap): TimesMap {
  if (value == null || typeof value !== "object" || Array.isArray(value)) return {};
  const source = value as Record<string, unknown>;
  const times: TimesMap = {};
  for (const id of Object.keys(checks)) {
    const raw = source[id];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const entry: Record<string, string> = {};
    for (const date of checks[id] ?? []) {
      const time = (raw as Record<string, unknown>)[date];
      if (typeof time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)) entry[date] = time;
    }
    if (Object.keys(entry).length > 0) times[id] = entry;
  }
  return times;
}

export function serializeBackup(habits: readonly Habit[], checks: CheckMap, times: TimesMap = {}): string {
  return JSON.stringify({
    app: "cadencia",
    version: SCHEMA_VERSION,
    habits,
    checks,
    times: keepTimes(times, checks),
  });
}

export function parseBackup(raw: string): BackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: INVALID };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { ok: false, error: INVALID };
  const record = parsed as Record<string, unknown>;

  let version = 0;
  let habitsRaw: unknown;
  let checksRaw: unknown;
  let timesRaw: unknown;
  if (record.app === "cadencia") {
    if (typeof record.version !== "number") return { ok: false, error: INVALID };
    version = record.version;
    habitsRaw = record.habits;
    checksRaw = record.checks;
    timesRaw = record.times;
  } else if (record.state && typeof record.state === "object" && !Array.isArray(record.state)) {
    version = typeof record.version === "number" ? record.version : 0;
    const state = record.state as Record<string, unknown>;
    habitsRaw = state.habits;
    checksRaw = state.checks;
    timesRaw = state.times;
  } else {
    return { ok: false, error: INVALID };
  }

  if (version > SCHEMA_VERSION) return { ok: false, error: NEWER };
  if (!Array.isArray(habitsRaw)) return { ok: false, error: INVALID };

  const habits: Habit[] = [];
  const ids = new Set<string>();
  for (const item of habitsRaw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return { ok: false, error: INVALID };
    const habit = item as Record<string, unknown>;
    const name = typeof habit.name === "string" ? habit.name.trim().slice(0, 48) : "";
    if (
      typeof habit.id !== "string" ||
      habit.id.length === 0 ||
      ids.has(habit.id) ||
      !name ||
      typeof habit.createdOn !== "string" ||
      !isDateKey(habit.createdOn)
    ) {
      return { ok: false, error: INVALID };
    }
    ids.add(habit.id);
    habits.push({
      id: habit.id,
      name,
      mark: isMarkId(habit.mark) ? habit.mark : "sage",
      createdOn: habit.createdOn,
    });
  }

  if (checksRaw == null) checksRaw = {};
  if (!checksRaw || typeof checksRaw !== "object" || Array.isArray(checksRaw)) return { ok: false, error: INVALID };
  const source = checksRaw as Record<string, unknown>;
  const checks: CheckMap = {};
  for (const id of ids) {
    if (!(id in source) || source[id] == null) continue;
    const dates = source[id];
    if (!Array.isArray(dates)) return { ok: false, error: INVALID };
    const unique = new Set<string>();
    for (const date of dates) {
      if (typeof date !== "string" || !isDateKey(date)) return { ok: false, error: INVALID };
      unique.add(date);
    }
    if (unique.size > 0) checks[id] = [...unique].sort();
  }

  return { ok: true, data: { habits, checks, times: keepTimes(timesRaw, checks) } };
}

export function saveFile(filename: string, contents: string, mime: string) {
  const bridge = (window as Window & { CadenciaAndroid?: AndroidBridge }).CadenciaAndroid;
  if (bridge && typeof bridge.saveText === "function") {
    bridge.saveText(filename, contents, mime);
    return;
  }
  const blob = new Blob([contents], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function openBackup(onText: (text: string) => void, onError: () => void, openWithInput: () => void) {
  const bridge = (window as Window & { CadenciaAndroid?: AndroidBridge }).CadenciaAndroid;
  if (bridge && typeof bridge.openText === "function") {
    const host = window as Window & { __cadenciaOpenResult?: (text: string | false | null) => void };
    host.__cadenciaOpenResult = (text) => {
      delete host.__cadenciaOpenResult;
      if (typeof text === "string") onText(text);
      else if (text === false) onError();
    };
    bridge.openText();
    return;
  }
  openWithInput();
}
