import { expect, test } from "@playwright/test";

test("8 fechar e reabrir uma janela rápido não fecha a nova", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Criar hábito" }).click();
  await page.getByLabel("Nome").fill("Ler");
  await page.getByRole("button", { name: "Salvar" }).click();
  await page.getByRole("button", { name: "Editar Ler" }).click();
  await page.waitForFunction(() => {
    const state = history.state as { cadenciaDialog?: unknown } | null;
    return state?.cadenciaDialog != null;
  });
  await page.evaluate(() => {
    (document.querySelector('[aria-label="Fechar"]') as HTMLButtonElement).click();
    window.setTimeout(() => {
      (document.querySelector('[aria-label="Editar Ler"]') as HTMLButtonElement | null)?.click();
    }, 0);
  });
  await page.waitForTimeout(200);
  await expect(page.getByRole("heading", { name: "Editar hábito" })).toBeVisible();
});
