import { describe, expect, it } from "vitest";
import source from "../../../android/app/src/main/java/dev/cadencia/app/MainActivity.java?raw";

describe("6 Android grava o backup em wt", () => {
  it("abre o arquivo em wt e avisa se não conseguir salvar", () => {
    const writes = source.match(/openOutputStream\(uri, "wt"\)/g) ?? [];
    expect(writes.length).toBeGreaterThanOrEqual(2);
    expect(source).toContain("notifySave(false)");
  });
});
