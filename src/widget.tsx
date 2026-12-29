import { Check } from "lucide-react";
import { cn } from "./lib/cn";
import { todayKey, todayPhrase, type Habit, type MarkId } from "./lib/habits/logic";
import { useHabits, useHabitsHydrated } from "./lib/habits/store";

const MARK_CLASS: Record<MarkId, string> = {
  sage: "bg-mark-sage",
  sea: "bg-mark-sea",
  slate: "bg-mark-slate",
  clay: "bg-mark-clay",
  rose: "bg-mark-rose",
};

export function Widget() {
  const ready = useHabitsHydrated();
  if (!ready) return <div className="p-4 text-sm text-faint">Carregando…</div>;
  return <WidgetView />;
}

function WidgetView() {
  const habits = useHabits((s) => s.habits);
  const checks = useHabits((s) => s.checks);
  const toggle = useHabits((s) => s.toggle);
  const today = todayKey();

  const due = habits.filter((h) => h.createdOn <= today);
  const done = due.filter((h) => (checks[h.id] ?? []).includes(today)).length;

  return (
    <div className="min-h-dvh bg-bg p-4 text-fg">
      <header className="mb-4 flex items-baseline justify-between">
        <h1 className="text-sm font-medium text-faint">Cadência</h1>
        <p className="text-sm tabular-nums">
          {done}/{due.length}
        </p>
      </header>

      {due.length === 0 ? (
        <p className="text-sm text-muted">Nenhum hábito para hoje.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {due.map((habit) => (
            <HabitRow key={habit.id} habit={habit} today={today} checked={(checks[habit.id] ?? []).includes(today)} onToggle={toggle} />
          ))}
        </ul>
      )}

      <p className="mt-6 text-xs text-faint">{todayPhrase(done, due.length)}</p>
      <a href="#" className="mt-4 inline-block text-sm text-accent underline">
        Abrir app completo
      </a>
    </div>
  );
}

function HabitRow({
  habit,
  today,
  checked,
  onToggle,
}: {
  habit: Habit;
  today: string;
  checked: boolean;
  onToggle: (id: string, date: string) => void;
}) {
  return (
    <li className="flex items-center gap-3 rounded-lg bg-surface px-3 py-2">
      <span className={cn("size-2.5 shrink-0 rounded-full", MARK_CLASS[habit.mark])} />
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{habit.name}</span>
      <button
        type="button"
        aria-pressed={checked}
        aria-label={checked ? `Desmarcar ${habit.name}` : `Marcar ${habit.name}`}
        onClick={() => onToggle(habit.id, today)}
        className={cn(
          "press grid size-10 shrink-0 place-items-center rounded-full",
          checked ? cn(MARK_CLASS[habit.mark], "text-ink") : "ring-2 ring-inset ring-line",
        )}
      >
        <Check className={cn("size-5", checked ? "opacity-100" : "opacity-0")} strokeWidth={2.5} />
      </button>
    </li>
  );
}
