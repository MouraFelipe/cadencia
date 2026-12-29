import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Check, ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { cn } from "./lib/cn";
import {
  MARKS,
  MARK_LABEL,
  WEEKDAY_NARROW,
  addDays,
  addMonths,
  advanceClock,
  bestStreak,
  cap,
  currentStreak,
  dayScore,
  formatLong,
  formatMonthYear,
  formatWeekLabel,
  monthCells,
  monthEnd,
  monthStart,
  msUntilNextMidnight,
  parseKey,
  percent,
  periodPhrase,
  startOfWeek,
  streakCaption,
  tally,
  todayKey,
  todayPhrase,
  weekDays,
  weekdayIndexMonday,
  type Habit,
  type MarkId,
} from "./lib/habits/logic";
import { openBackup, parseBackup, saveFile, serializeBackup, type BackupData } from "./lib/habits/backup";
import { attachDialogBack } from "./lib/habits/dialog-back";
import { continueFromRecovery, readRecovery, recoveryCanBeRead, restoreRecovery, useHabits, useHabitsHydrated, useRecoveryPrompt, useRecoveryRaw, useWriteError } from "./lib/habits/store";

const MARK_CLASS: Record<MarkId, { bg: string; ring: string }> = {
  sage: { bg: "bg-mark-sage", ring: "ring-mark-sage" },
  sea: { bg: "bg-mark-sea", ring: "ring-mark-sea" },
  slate: { bg: "bg-mark-slate", ring: "ring-mark-slate" },
  clay: { bg: "bg-mark-clay", ring: "ring-mark-clay" },
  rose: { bg: "bg-mark-rose", ring: "ring-mark-rose" },
};

const GRID = "grid grid-cols-7 gap-1";

type EditorState = { kind: "create" } | { kind: "edit"; id: string } | null;
type View = "week" | "month";

export function Tracker() {
  const ready = useHabitsHydrated();
  const recovery = useRecoveryPrompt();
  if (!ready) return <Loading />;
  if (recovery) return <RecoveryScreen />;
  return <TrackerApp />;
}

function TrackerApp() {
  const habits = useHabits((state) => state.habits);
  const checks = useHabits((state) => state.checks);
  const toggle = useHabits((state) => state.toggle);
  const writeError = useWriteError();
  const [today, setToday] = useState(todayKey);
  const [view, setView] = useState<View>("week");
  const [anchor, setAnchor] = useState(today);
  const [editor, setEditor] = useState<EditorState>(null);
  const [day, setDay] = useState<string | null>(null);

  useEffect(() => {
    function sync(now = new Date()) {
      setToday((previous) => {
        const next = advanceClock(previous, anchor, now);
        if (next.anchor !== anchor) setAnchor(next.anchor);
        return next.today;
      });
    }
    function arm() {
      return window.setTimeout(() => {
        sync();
        timer = arm();
      }, msUntilNextMidnight());
    }
    let timer = arm();
    function onReturn() {
      if (document.visibilityState === "hidden") return;
      sync();
    }
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    window.addEventListener("pageshow", onReturn);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("pageshow", onReturn);
    };
  }, [anchor]);

  const weekStart = startOfWeek(anchor);
  const weekEnd = addDays(weekStart, 6);
  const mStart = monthStart(anchor);
  const mEnd = monthEnd(anchor);
  const periodStart = view === "week" ? weekStart : mStart;
  const periodEnd = view === "week" ? weekEnd : mEnd;
  const period = tally(habits, checks, periodStart, periodEnd, today);
  const todayScore = tally(habits, checks, today, today, today);
  const containsToday =
    view === "week" ? today >= weekStart && today <= weekEnd : today.slice(0, 7) === anchor.slice(0, 7);
  const nextStart = view === "week" ? addDays(weekStart, 7) : monthStart(addMonths(anchor, 1));
  const label = view === "week" ? formatWeekLabel(weekStart) : formatMonthYear(anchor);
  const phrase = periodPhrase(view, period.done, period.total, periodEnd <= today);
  const editing = editor?.kind === "edit" ? habits.find((habit) => habit.id === editor.id) : undefined;

  function shift(direction: -1 | 1) {
    setAnchor((current) =>
      view === "week" ? addDays(startOfWeek(current), direction * 7) : addMonths(current, direction),
    );
  }

  return (
    <Shell pad={habits.length > 0}>
      {writeError ? (
        <p
          role="alert"
          className="sticky top-0 z-30 -mx-4 mb-4 bg-danger px-4 py-3 text-center text-sm font-medium text-ink"
        >
          {writeError}
        </p>
      ) : null}
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-sm font-medium text-faint">Cadência</h1>
        <div className="flex rounded-full bg-surface p-1" role="group" aria-label="Período">
          <ViewButton pressed={view === "week"} onClick={() => setView("week")}>
            Semana
          </ViewButton>
          <ViewButton pressed={view === "month"} onClick={() => setView("month")}>
            Mês
          </ViewButton>
        </div>
      </header>

      <div className="mt-6">
        <p data-testid="today" className="font-display text-4xl leading-none tracking-tight tabular-nums">
          {parseKey(today).getDate()}
        </p>
        <p className="mt-2 text-sm text-muted">
          {cap(formatLong(today).split(",")[0] ?? "")} · {formatMonthYear(today)}
        </p>
      </div>

      {habits.length > 0 ? (
        <div className="mt-5">
          <p className="text-sm" aria-live="polite">
            <span className="font-medium">{todayPhrase(todayScore.done, todayScore.total)}</span>
            <span className="text-faint">
              {" "}
              · {todayScore.done}/{todayScore.total}
            </span>
          </p>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-raised" aria-hidden>
            <div
              className="bar h-full bg-accent"
              style={{ width: `${percent(todayScore.done, todayScore.total)}%` }}
            />
          </div>
        </div>
      ) : null}

      {habits.length === 0 ? (
        <Empty onCreate={() => setEditor({ kind: "create" })} />
      ) : (
        <>
          <div className="mt-8 flex items-center gap-2">
            <IconButton label="Período anterior" onClick={() => shift(-1)}>
              <ChevronLeft className="size-5" />
            </IconButton>
            <div className="min-w-0 flex-1 text-center">
              <p className="truncate text-sm font-medium">{label}</p>
              {phrase ? <p className="text-sm text-faint">{phrase}</p> : null}
              {!containsToday ? (
                <button
                  type="button"
                  onClick={() => setAnchor(today)}
                  className="press mt-1 h-11 px-3 text-sm font-medium"
                >
                  Voltar para hoje
                </button>
              ) : null}
            </div>
            <IconButton label="Próximo período" onClick={() => shift(1)} disabled={nextStart > today}>
              <ChevronRight className="size-5" />
            </IconButton>
          </div>

          {view === "week" ? (
            <WeekBoard
              days={weekDays(anchor)}
              today={today}
              habits={habits}
              checks={checks}
              onToggle={toggle}
              onEdit={(id) => setEditor({ kind: "edit", id })}
            />
          ) : (
            <MonthBoard
              anchor={anchor}
              today={today}
              habits={habits}
              checks={checks}
              onOpenDay={setDay}
              onEdit={(id) => setEditor({ kind: "edit", id })}
            />
          )}

          {writeError ? null : <p className="mt-4 text-sm text-faint">Salvo neste aparelho.</p>}
          <BackupActions />
        </>
      )}

      {habits.length > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-10">
          <div className="safe-bottom mx-auto max-w-xl border-t border-line bg-bg px-4 pt-3">
            <button
              type="button"
              onClick={() => setEditor({ kind: "create" })}
              className="press flex h-12 w-full items-center justify-center gap-2 rounded-full bg-accent font-medium text-accent-fg"
            >
              <Plus className="size-5" />
              Novo hábito
            </button>
          </div>
        </div>
      ) : null}

      {editor ? (
        <EditorDialog
          key={editor.kind === "edit" ? editor.id : "create"}
          habit={editor.kind === "edit" ? (editing ?? null) : null}
          dates={editor.kind === "edit" && editing ? (checks[editing.id] ?? []) : []}
          today={today}
          onClose={() => setEditor(null)}
        />
      ) : null}

      {day ? (
        <DayDialog
          date={day}
          today={today}
          habits={habits}
          checks={checks}
          onToggle={toggle}
          onClose={() => setDay(null)}
        />
      ) : null}
    </Shell>
  );
}

function Shell({ children, pad = false }: { children: ReactNode; pad?: boolean }) {
  return (
    <main className={cn("mx-auto min-h-dvh w-full max-w-xl px-4 pt-8", pad ? "pb-28" : "pb-10")}>
      {children}
    </main>
  );
}

function RecoveryScreen() {
  const raw = readRecovery();
  const canRestore = raw != null && recoveryCanBeRead(raw);
  return (
    <Shell>
      <h1 className="text-sm font-medium text-faint">Cadência</h1>
      <section className="mt-8 rounded-lg bg-surface p-4">
        <h2 className="font-display text-3xl leading-tight tracking-tight">Não foi possível ler tudo</h2>
        <p className="mt-3 text-sm text-muted">
          Guardamos uma cópia do que estava neste aparelho. Continuar fica com o que deu para aproveitar e a cópia original permanece aqui.
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              const copy = readRecovery();
              if (copy != null) saveFile("cadencia-original.json", copy, "application/json");
            }}
            className="press h-12 rounded-full border border-line font-medium"
          >
            Exportar cópia
          </button>
          {canRestore ? (
            <button
              type="button"
              onClick={() => {
                restoreRecovery();
                window.location.reload();
              }}
              className="press h-12 rounded-full bg-accent font-medium text-accent-fg"
            >
              Restaurar cópia
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => continueFromRecovery()}
            className="press h-12 rounded-full border border-line font-medium"
          >
            Continuar
          </button>
        </div>
      </section>
    </Shell>
  );
}

function Loading() {
  return (
    <Shell>
      <h1 className="text-sm font-medium text-faint">Cadência</h1>
      <div className="mt-6 h-10 w-16 rounded-md bg-surface" />
      <div className="mt-3 h-4 w-40 rounded-sm bg-surface" />
      <div className="mt-8 h-40 rounded-lg bg-surface" />
    </Shell>
  );
}

function Empty({ onCreate }: { onCreate: () => void }) {
  return (
    <section className="mt-8 rounded-lg bg-surface p-4">
      <h2 className="font-display text-3xl leading-tight tracking-tight">O que você repete</h2>
      <p className="mt-3 max-w-md text-sm text-muted">
        Crie um hábito, marque os dias e acompanhe a sequência. O histórico fica só neste aparelho.
      </p>
      <ol className="mt-6 space-y-3 text-sm">
        <li className="flex gap-3">
          <span className="w-6 shrink-0 tabular-nums text-faint">01</span>
          <span>Escolha um hábito e uma cor</span>
        </li>
        <li className="flex gap-3">
          <span className="w-6 shrink-0 tabular-nums text-faint">02</span>
          <span>Marque hoje — ou um dia que já passou</span>
        </li>
        <li className="flex gap-3">
          <span className="w-6 shrink-0 tabular-nums text-faint">03</span>
          <span>Veja a sequência e a taxa de cada um</span>
        </li>
      </ol>
      <button
        type="button"
        onClick={onCreate}
        className="press mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-accent px-5 font-medium text-accent-fg"
      >
        <Plus className="size-5" />
        Criar hábito
      </button>
      <BackupActions />
    </section>
  );
}

function ViewButton({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "press h-10 rounded-full px-4 text-sm font-medium",
        pressed ? "bg-accent text-accent-fg" : "text-muted",
      )}
    >
      {children}
    </button>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="press grid size-11 shrink-0 place-items-center rounded-full border border-line disabled:opacity-30"
    >
      {children}
    </button>
  );
}

function WeekBoard({
  days,
  today,
  habits,
  checks,
  onToggle,
  onEdit,
}: {
  days: string[];
  today: string;
  habits: Habit[];
  checks: Record<string, string[]>;
  onToggle: (id: string, date: string) => void;
  onEdit: (id: string) => void;
}) {
  return (
    <section className="mt-4" aria-label="Semana">
      <div className={cn(GRID, "px-3")}>
        {days.map((date) => {
          const current = date === today;
          return (
            <div
              key={date}
              className={cn("text-center text-xs", current ? "font-medium text-fg" : "text-faint")}
            >
              <div className="tabular-nums">{parseKey(date).getDate()}</div>
              <div>{WEEKDAY_NARROW[weekdayIndexMonday(date)]}</div>
            </div>
          );
        })}
      </div>
      <ul className="mt-3 flex flex-col gap-3">
        {habits.map((habit) => {
          const dates = checks[habit.id] ?? [];
          const set = new Set(dates);
          const streak = currentStreak(dates, today, habit.createdOn);
          const checkedToday = set.has(today) && habit.createdOn <= today;
          return (
            <li key={habit.id} className="rounded-lg bg-surface py-3">
              <div className="flex items-center gap-3 px-3">
                <button
                  type="button"
                  onClick={() => onEdit(habit.id)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  aria-label={`Editar ${habit.name}`}
                >
                  <span className={cn("size-2.5 shrink-0 rounded-full", MARK_CLASS[habit.mark].bg)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{habit.name}</span>
                    <span className="mt-1 block text-sm text-faint">
                      {streakCaption(streak, checkedToday)}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block font-display text-2xl leading-none tabular-nums">{streak}</span>
                    <span className="text-sm text-faint">{streak === 1 ? "dia" : "dias"}</span>
                  </span>
                </button>
                <button
                  type="button"
                  aria-pressed={checkedToday}
                  aria-label={checkedToday ? `Desmarcar ${habit.name} hoje` : `Marcar ${habit.name} hoje`}
                  disabled={habit.createdOn > today}
                  onClick={() => onToggle(habit.id, today)}
                  className={cn(
                    "press grid size-11 shrink-0 place-items-center rounded-full",
                    checkedToday
                      ? cn(MARK_CLASS[habit.mark].bg, "text-ink")
                      : cn("ring-2 ring-inset", MARK_CLASS[habit.mark].ring),
                  )}
                >
                  <Check className={cn("size-5", checkedToday ? "opacity-100" : "opacity-0")} strokeWidth={2.5} />
                </button>
              </div>
              <div className={cn(GRID, "mt-3 px-3")}>
                {days.map((date) => {
                  const eligible = date >= habit.createdOn && date <= today;
                  const on = set.has(date);
                  if (!eligible) {
                    return <div key={date} className="min-h-11 rounded-sm border border-line" aria-hidden />;
                  }
                  return (
                    <button
                      key={date}
                      type="button"
                      aria-pressed={on}
                      aria-label={`${habit.name} em ${formatLong(date)}: ${on ? "feito" : "não feito"}`}
                      onClick={() => onToggle(habit.id, date)}
                      className={cn(
                        "press grid min-h-11 w-full place-items-center rounded-sm",
                        on ? cn(MARK_CLASS[habit.mark].bg, "text-ink") : "bg-raised text-transparent",
                        !on && date === today && cn("ring-2 ring-inset", MARK_CLASS[habit.mark].ring),
                      )}
                    >
                      <Check className="size-4" strokeWidth={2.5} />
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm text-faint">Toque o nome para editar. Toque um dia para marcar.</p>
    </section>
  );
}

function MonthBoard({
  anchor,
  today,
  habits,
  checks,
  onOpenDay,
  onEdit,
}: {
  anchor: string;
  today: string;
  habits: Habit[];
  checks: Record<string, string[]>;
  onOpenDay: (date: string) => void;
  onEdit: (id: string) => void;
}) {
  const cells = monthCells(anchor);
  const from = monthStart(anchor);
  const to = monthEnd(anchor);

  return (
    <section className="mt-4" aria-label="Mês">
      <div className="rounded-lg bg-surface p-3">
        <div className={GRID}>
          {WEEKDAY_NARROW.map((label) => (
            <div key={label} className="pb-2 text-center text-xs text-faint">
              {label}
            </div>
          ))}
          {cells.map((date, index) => {
            if (!date) return <div key={`empty-${index}`} />;
            const score = dayScore(habits, checks, date, today);
            const ratio = score.total === 0 ? 0 : score.done / score.total;
            const isToday = date === today;
            const inactive = score.total === 0;
            return (
              <button
                key={date}
                type="button"
                disabled={inactive}
                onClick={() => onOpenDay(date)}
                aria-label={
                  inactive
                    ? formatLong(date)
                    : `${formatLong(date)}: ${score.done} de ${score.total}`
                }
                className={cn(
                  "press flex aspect-square flex-col items-center justify-center rounded-sm tabular-nums",
                  inactive && "text-faint",
                  !inactive && ratio === 0 && "bg-raised text-muted",
                  ratio > 0 && ratio < 0.34 && "bg-fg/15 text-fg",
                  ratio >= 0.34 && ratio < 0.67 && "bg-fg/30 text-fg",
                  ratio >= 0.67 && ratio < 1 && "bg-fg/55 text-fg",
                  ratio === 1 && "bg-accent font-medium text-accent-fg",
                  isToday && "ring-2 ring-inset ring-fg",
                )}
              >
                <span className="text-sm">{parseKey(date).getDate()}</span>
              </button>
            );
          })}
        </div>
      </div>

      <h2 className="mt-6 text-sm font-medium text-faint">Por hábito neste mês</h2>
      <ul className="mt-2 flex flex-col">
        {habits.map((habit) => {
          const dates = checks[habit.id] ?? [];
          const month = tally([habit], checks, from, to, today);
          const rate = percent(month.done, month.total);
          const streak = currentStreak(dates, today, habit.createdOn);
          return (
            <li key={habit.id}>
              <button
                type="button"
                onClick={() => onEdit(habit.id)}
                className="flex w-full items-center gap-3 rounded-md py-3 text-left"
                aria-label={`Editar ${habit.name}`}
              >
                <span className={cn("size-2.5 shrink-0 rounded-full", MARK_CLASS[habit.mark].bg)} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate font-medium">{habit.name}</span>
                    <span className="shrink-0 tabular-nums text-muted">
                      {month.total === 0 ? "—" : `${rate}%`}
                    </span>
                  </span>
                  <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-raised">
                    <span
                      className={cn("bar block h-full", MARK_CLASS[habit.mark].bg)}
                      style={{ width: `${month.total === 0 ? 0 : rate}%` }}
                    />
                  </span>
                </span>
                <span className="w-14 shrink-0 text-right">
                  <span className="block font-display text-xl leading-none tabular-nums">{streak}</span>
                  <span className="text-xs text-faint">sequência</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-sm text-faint">
        Quanto mais claro o dia, mais hábitos foram fechados.
      </p>
    </section>
  );
}

function useDialogBack(onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    return attachDialogBack({
      history,
      onClose: () => onCloseRef.current(),
      setTimeout: (fn, ms) => window.setTimeout(fn, ms),
      clearTimeout: (id) => window.clearTimeout(id),
      addEventListener: (type, fn) => window.addEventListener(type, fn),
      removeEventListener: (type, fn) => window.removeEventListener(type, fn),
    });
  }, []);
}

function DayDialog({
  date,
  today,
  habits,
  checks,
  onToggle,
  onClose,
}: {
  date: string;
  today: string;
  habits: Habit[];
  checks: Record<string, string[]>;
  onToggle: (id: string, date: string) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useDialogBack(onClose);
  const eligible = habits.filter((habit) => habit.createdOn <= date && date <= today);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby="day-title"
      onClose={onClose}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="panel rounded-xl border border-line bg-surface p-4">
        <div className="flex items-start justify-between gap-3">
          <h2 id="day-title" className="font-display text-2xl leading-tight tracking-tight">
            {cap(formatLong(date))}
          </h2>
          <button
            type="button"
            aria-label="Fechar"
            onClick={onClose}
            className="press grid size-11 shrink-0 place-items-center rounded-full"
          >
            <X className="size-5" />
          </button>
        </div>
        {eligible.length === 0 ? (
          <p className="mt-4 text-sm text-muted">Nenhum hábito existia neste dia.</p>
        ) : (
          <ul className="mt-4 flex flex-col">
            {eligible.map((habit) => {
              const on = (checks[habit.id] ?? []).includes(date);
              return (
                <li key={habit.id} className="flex items-center gap-3 border-t border-line py-2">
                  <span className={cn("size-2.5 shrink-0 rounded-full", MARK_CLASS[habit.mark].bg)} />
                  <span className="min-w-0 flex-1 truncate">{habit.name}</span>
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-label={on ? `Desmarcar ${habit.name}` : `Marcar ${habit.name}`}
                    onClick={() => onToggle(habit.id, date)}
                    className={cn(
                      "press grid size-11 place-items-center rounded-full",
                      on
                        ? cn(MARK_CLASS[habit.mark].bg, "text-ink")
                        : cn("ring-2 ring-inset", MARK_CLASS[habit.mark].ring),
                    )}
                  >
                    <Check className={cn("size-5", on ? "opacity-100" : "opacity-0")} strokeWidth={2.5} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </dialog>
  );
}

function EditorDialog({
  habit,
  dates,
  today,
  onClose,
}: {
  habit: Habit | null;
  dates: string[];
  today: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useDialogBack(onClose);
  const nameId = useId();
  const dateId = useId();
  const addHabit = useHabits((state) => state.addHabit);
  const updateHabit = useHabits((state) => state.updateHabit);
  const deleteHabit = useHabits((state) => state.deleteHabit);
  const [name, setName] = useState(habit?.name ?? "");
  const [mark, setMark] = useState<MarkId>(habit?.mark ?? "sage");
  const [createdOn, setCreatedOn] = useState(habit?.createdOn ?? today);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const creating = habit === null;
  const streak = currentStreak(dates, today, createdOn);
  const record = bestStreak(dates, createdOn);
  const all = habit ? tally([habit], { [habit.id]: dates }, habit.createdOn, today, today) : null;
  const last30 = habit ? tally([habit], { [habit.id]: dates }, addDays(today, -29), today, today) : null;
  const trimmed = name.trim();
  const startOk = /^\d{4}-\d{2}-\d{2}$/.test(createdOn) && createdOn <= today;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
  }, []);

  function save() {
    if (!trimmed || !startOk) return;
    if (habit) updateHabit(habit.id, { name: trimmed, mark, createdOn });
    else addHabit(trimmed, mark, createdOn);
    onClose();
  }

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby="editor-title"
      onClose={onClose}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="panel rounded-xl border border-line bg-surface p-4">
        <div className="flex items-start justify-between gap-3">
          <h2 id="editor-title" className="font-display text-2xl leading-tight tracking-tight">
            {creating ? "Novo hábito" : "Editar hábito"}
          </h2>
          <button
            type="button"
            aria-label="Fechar"
            onClick={onClose}
            className="press grid size-11 shrink-0 place-items-center rounded-full"
          >
            <X className="size-5" />
          </button>
        </div>

        {!creating && all && last30 ? (
          <dl className="mt-5 grid grid-cols-2 gap-3">
            <Stat label="Sequência atual" value={String(streak)} />
            <Stat label="Recorde" value={String(record)} />
            <Stat
              label="Últimos 30 dias"
              value={last30.total === 0 ? "—" : `${percent(last30.done, last30.total)}%`}
            />
            <Stat
              label="Desde o início"
              value={all.total === 0 ? "—" : `${percent(all.done, all.total)}%`}
            />
          </dl>
        ) : null}

        <form
          className="mt-5"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <label htmlFor={nameId} className="text-sm text-muted">
            Nome
          </label>
          <input
            id={nameId}
            value={name}
            autoFocus
            maxLength={48}
            autoComplete="off"
            placeholder="Caminhar 20 minutos"
            onChange={(event) => setName(event.target.value)}
            className="mt-2 h-12 w-full rounded-md border border-line bg-bg px-3 text-base text-fg placeholder:text-faint"
          />

          <div className="mt-5 flex items-center justify-between">
            <span className="text-sm text-muted">Cor</span>
            <span className="text-sm">{MARK_LABEL[mark]}</span>
          </div>
          <div className="mt-2 flex gap-2" role="group" aria-label="Cor do hábito">
            {MARKS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={mark === id}
                aria-label={MARK_LABEL[id]}
                onClick={() => setMark(id)}
                className={cn(
                  "press size-11 rounded-full",
                  MARK_CLASS[id].bg,
                  mark === id ? "ring-2 ring-fg ring-offset-2 ring-offset-surface" : "opacity-55",
                )}
              />
            ))}
          </div>

          <label htmlFor={dateId} className="mt-5 block text-sm text-muted">
            Contar desde
          </label>
          <input
            id={dateId}
            type="date"
            max={today}
            value={createdOn}
            onChange={(event) => setCreatedOn(event.target.value)}
            className="mt-2 h-12 w-full rounded-md border border-line bg-bg px-3 text-base text-fg"
          />
          <p className="mt-2 text-sm text-faint">Dias anteriores a esta data não entram na conta.</p>

          <div className="mt-6 flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="press h-12 flex-1 rounded-full border border-line font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!trimmed || !startOk}
              className="press h-12 flex-1 rounded-full bg-accent font-medium text-accent-fg disabled:opacity-40"
            >
              Salvar
            </button>
          </div>
        </form>

        {!creating && habit ? (
          <div className="mt-4 border-t border-line pt-4">
            {confirmDelete ? (
              <div>
                <p className="text-sm">
                  Apagar “{habit.name}”? O histórico deste hábito sai deste aparelho.
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="press h-12 flex-1 rounded-full border border-line font-medium"
                  >
                    Manter
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteHabit(habit.id);
                      onClose();
                    }}
                    className="press h-12 flex-1 rounded-full bg-danger font-medium text-ink"
                  >
                    Apagar
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="press h-12 w-full rounded-full text-sm font-medium text-danger"
              >
                Apagar hábito
              </button>
            )}
          </div>
        ) : null}
      </div>
    </dialog>
  );
}

function BackupActions() {
  const habits = useHabits((state) => state.habits);
  const checks = useHabits((state) => state.checks);
  const times = useHabits((state) => state.times);
  const replaceAll = useHabits((state) => state.replaceAll);
  const original = useRecoveryRaw();
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<BackupData | null>(null);

  function exportNow() {
    saveFile("cadencia.json", serializeBackup(habits, checks, times), "application/json");
  }

  function acceptBackup(text: string) {
    const parsed = parseBackup(text);
    if (!parsed.ok) {
      setError(parsed.error);
      setPending(null);
      return;
    }
    setError(null);
    setPending(parsed.data);
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    let text = "";
    try {
      text = await file.text();
    } catch {
      setError("Não foi possível ler o arquivo.");
      setPending(null);
      return;
    }
    acceptBackup(text);
  }

  function importNow() {
    openBackup(
      acceptBackup,
      () => {
        setError("Não foi possível ler o arquivo.");
        setPending(null);
      },
      () => fileRef.current?.click(),
    );
  }

  return (
    <div className="mt-4">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={exportNow}
          className="press h-11 rounded-full border border-line px-4 text-sm font-medium"
        >
          Exportar
        </button>
        <button
          type="button"
          onClick={importNow}
          className="press h-11 rounded-full border border-line px-4 text-sm font-medium"
        >
          Importar
        </button>
        {original ? (
          <button
            type="button"
            onClick={() => saveFile("cadencia-original.json", original, "application/json")}
            className="press h-11 rounded-full border border-line px-4 text-sm font-medium"
          >
            Exportar cópia original
          </button>
        ) : null}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        aria-label="Arquivo de backup"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void onFile(file);
        }}
      />
      {error ? (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      ) : null}
      {pending ? (
        <ImportDialog
          onCancel={() => setPending(null)}
          onConfirm={() => {
            replaceAll(pending.habits, pending.checks, pending.times);
            setPending(null);
          }}
        />
      ) : null}
    </div>
  );
}

function ImportDialog({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useDialogBack(onCancel);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby="import-title"
      onClose={onCancel}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div className="panel rounded-xl border border-line bg-surface p-4">
        <h2 id="import-title" className="font-display text-2xl leading-tight tracking-tight">
          Substituir os dados?
        </h2>
        <p className="mt-3 text-sm text-muted">
          O que está neste aparelho sai e entra só o que está no arquivo. Dá para cancelar.
        </p>
        <div className="mt-6 flex gap-2">
          <button type="button" onClick={onCancel} className="press h-12 flex-1 rounded-full border border-line font-medium">
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="press h-12 flex-1 rounded-full bg-accent font-medium text-accent-fg"
          >
            Substituir
          </button>
        </div>
      </div>
    </dialog>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-bg px-3 py-3">
      <dt className="text-xs text-faint">{label}</dt>
      <dd className="mt-1 font-display text-2xl leading-none tabular-nums">{value}</dd>
    </div>
  );
}
