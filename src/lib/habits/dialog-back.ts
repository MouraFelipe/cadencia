type DialogHistory = {
  readonly state: unknown;
  pushState(data: unknown, unused: string): void;
  replaceState(data: unknown, unused: string): void;
  back(): void;
};

type Timer = ReturnType<typeof setTimeout>;

let dialogSerial = 0;

export function attachDialogBack(options: {
  history: DialogHistory;
  onClose: () => void;
  setTimeout: (fn: () => void, ms: number) => Timer;
  clearTimeout: (id: Timer) => void;
  addEventListener: (type: "popstate", fn: () => void) => void;
  removeEventListener: (type: "popstate", fn: () => void) => void;
}): () => void {
  const id = ++dialogSerial;
  let pushed = false;
  const timer = options.setTimeout(() => {
    if (id !== dialogSerial) return;
    const current = options.history.state as { cadenciaDialog?: number } | null;
    if (typeof current?.cadenciaDialog === "number") options.history.replaceState({ cadenciaDialog: id }, "");
    else options.history.pushState({ cadenciaDialog: id }, "");
    pushed = true;
  }, 0);
  const onPop = () => {
    if (!pushed || id !== dialogSerial) return;
    pushed = false;
    options.onClose();
  };
  options.addEventListener("popstate", onPop);
  return () => {
    options.clearTimeout(timer);
    options.removeEventListener("popstate", onPop);
    if (!pushed) return;
    const leaving = id;
    pushed = false;
    options.setTimeout(() => {
      const state = options.history.state as { cadenciaDialog?: number } | null;
      if (state?.cadenciaDialog === leaving && leaving === dialogSerial) options.history.back();
    }, 0);
  };
}
