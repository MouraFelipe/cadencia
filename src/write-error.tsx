import { useWriteError } from "./lib/habits/store";

export function WriteError() {
  const message = useWriteError();
  if (!message) return null;
  return (
    <p
      role="alert"
      className="sticky top-0 z-30 -mx-4 mb-4 bg-danger px-4 py-3 text-center text-sm font-medium text-ink"
    >
      {message}
    </p>
  );
}
