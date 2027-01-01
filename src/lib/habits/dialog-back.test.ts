import { describe, expect, it, vi } from "vitest";
import { attachDialogBack } from "./dialog-back";

function harness() {
  const stack: unknown[] = [null];
  const timers: Array<() => void> = [];
  const listeners = new Set<() => void>();
  const backs: Array<() => void> = [];
  const history = {
    get state() {
      return stack[stack.length - 1];
    },
    pushState(data: unknown) {
      stack.push(data);
    },
    replaceState(data: unknown) {
      stack[stack.length - 1] = data;
    },
    back() {
      backs.push(() => {
        if (stack.length > 1) stack.pop();
        for (const listener of [...listeners]) listener();
      });
    },
  };
  let next = 1;
  const ids = new Map<number, () => void>();
  function setTimeout(fn: () => void) {
    const id = next++;
    ids.set(id, fn);
    timers.push(fn);
    return id;
  }
  function clearTimeout(id: number) {
    const fn = ids.get(id);
    if (!fn) return;
    const index = timers.indexOf(fn);
    if (index >= 0) timers.splice(index, 1);
    ids.delete(id);
  }
  function flush() {
    const batch = timers.splice(0, timers.length);
    for (const fn of batch) fn();
    const pending = backs.splice(0, backs.length);
    for (const fn of pending) fn();
  }
  function attach(onClose: () => void) {
    return attachDialogBack({
      history,
      onClose,
      setTimeout,
      clearTimeout,
      addEventListener: (_type, fn) => listeners.add(fn),
      removeEventListener: (_type, fn) => listeners.delete(fn),
    });
  }
  return { attach, flush, history, stack };
}

describe("8 useDialogBack", () => {
  it("fechar e reabrir rápido não fecha a janela nova", () => {
    const env = harness();
    const closeA = vi.fn();
    const stopA = env.attach(closeA);
    env.flush();
    expect(env.history.state).toMatchObject({ cadenciaDialog: expect.any(Number) });
    stopA();
    const closeB = vi.fn();
    const stopB = env.attach(closeB);
    env.flush();
    expect(closeA).not.toHaveBeenCalled();
    expect(closeB).not.toHaveBeenCalled();
    expect(env.history.state).toMatchObject({ cadenciaDialog: expect.any(Number) });
    env.history.back();
    env.flush();
    expect(closeB).toHaveBeenCalledOnce();
    expect(closeA).not.toHaveBeenCalled();
    stopB();
  });
});
