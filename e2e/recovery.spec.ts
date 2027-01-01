import { expect, test } from "@playwright/test";

const readable = JSON.stringify({
  state: {
    habits: [{ id: "abc", name: "Ler", mark: "sage", createdOn: "2026-12-01" }],
    checks: { abc: ["2026-12-01"] },
  },
  version: 0,
});

test("2 JSON quebrado não oferece Restaurar cópia", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("cadencia-v1", "{");
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Não foi possível ler tudo" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Restaurar cópia" })).toHaveCount(0);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "O que você repete" })).toBeVisible();
});

test("2 Restaurar cópia só quando o arquivo abre de verdade", async ({ page }) => {
  await page.addInitScript((copy) => {
    if (sessionStorage.getItem("seeded") === "1") return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("cadencia-v1", "{");
    localStorage.setItem("cadencia-v1-recovery", copy);
  }, readable);
  await page.goto("/");
  await page.getByRole("button", { name: "Restaurar cópia" }).click();
  await expect(page.getByRole("button", { name: "Editar Ler" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Não foi possível ler tudo" })).toHaveCount(0);
});
