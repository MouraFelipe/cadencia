import { expect, test } from "@playwright/test";

test("6 o Android avisa quando o backup não pode ser salvo", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    const report = (window as Window & { __cadenciaSaveResult?: (ok: boolean) => void }).__cadenciaSaveResult;
    report?.(false);
  });
  await expect(page.getByRole("alert")).toHaveText("Não foi possível salvar o arquivo.");
});
