import { useSyncExternalStore } from "react";
import { msUntilNextMidnight, todayKey } from "./logic";

/** Chama `onChange` à meia-noite e quando a pessoa volta para o app. Devolve a função que encerra. */
export function watchDay(onChange: () => void): () => void {
  let timer = arm();
  function arm() {
    return window.setTimeout(() => {
      onChange();
      timer = arm();
    }, msUntilNextMidnight());
  }
  function onReturn() {
    if (document.visibilityState !== "hidden") onChange();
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
}

export function useToday(): string {
  return useSyncExternalStore(watchDay, () => todayKey());
}
