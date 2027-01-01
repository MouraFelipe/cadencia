import { expect, test } from "@playwright/test";

test("P1-9 voltar fecha a janela e o app continua aberto", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Criar hábito" }).click();
  await page.getByLabel("Nome").fill("Ler");
  await page.getByRole("button", { name: "Salvar" }).click();
  await page.getByRole("button", { name: "Editar Ler" }).click();
  await expect(page.getByRole("heading", { name: "Editar hábito" })).toBeVisible();
  await page.waitForFunction(() => Boolean((history.state as { cadenciaDialog?: boolean } | null)?.cadenciaDialog));
  await page.evaluate(() => history.back());
  await expect(page.getByRole("heading", { name: "Editar hábito" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Editar Ler" })).toBeVisible();
  await expect(page.getByTestId("today")).toBeVisible();
});
