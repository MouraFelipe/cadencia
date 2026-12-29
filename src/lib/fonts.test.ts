import { describe, expect, it } from "vitest";
import html from "../../index.html?raw";
import outfit from "../fonts/outfit-latin-400-normal.woff2?url";
import fraunces from "../fonts/fraunces-latin-600-normal.woff2?url";

describe("P2-5 fontes no projeto", () => {
  it("não pede as fontes no Google e embute as fontes locais", () => {
    expect(html).not.toContain("fonts.googleapis.com");
    expect(html).not.toContain("fonts.gstatic.com");
    expect(outfit).toMatch(/woff2/);
    expect(fraunces).toMatch(/woff2/);
  });
});
