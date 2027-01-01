import { expect, test, type Page } from "@playwright/test";

const saved = JSON.stringify({
  state: { habits: [{ id: "abc", name: "Ler", mark: "sage", createdOn: "2026-12-01" }], checks: {} },
  version: 1,
});

async function openWidget(page: Page, stored = saved) {
  await page.addInitScript((value) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("cadencia-v1", value);
  }, stored);
  await page.goto("/#widget");
}

test("marca o dia novo depois da meia-noite, com a tela compacta aberta", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-28T23:59:50") });
  await openWidget(page);
  await page.getByRole("button", { name: "Marcar Ler" }).click();
  await page.clock.fastForward("00:30");
  await page.getByRole("button", { name: "Marcar Ler" }).click();
  const dates = await page.evaluate(() => JSON.parse(localStorage.getItem("cadencia-v1")!).state.checks.abc);
  expect(dates).toEqual(["2026-12-28", "2026-12-29"]);
});

test("abre o app completo pelo link da tela compacta", async ({ page }) => {
  await openWidget(page);
  await page.getByRole("link", { name: "Abrir app completo" }).click();
  await expect(page.getByRole("button", { name: "Novo hábito" })).toBeVisible();
});

test("avisa na tela compacta quando não consegue gravar", async ({ page }) => {
  await openWidget(page);
  await expect(page.getByRole("button", { name: "Marcar Ler" })).toBeVisible();
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("quota", "QuotaExceededError");
    };
  });
  await page.getByRole("button", { name: "Marcar Ler" }).click();
  await expect(page.getByRole("alert")).toHaveText("Não foi possível salvar neste aparelho.");
});

test("mostra a tela de recuperação também na tela compacta", async ({ page }) => {
  await openWidget(page, "{");
  await expect(page.getByRole("heading", { name: "Não foi possível ler tudo" })).toBeVisible();
});
