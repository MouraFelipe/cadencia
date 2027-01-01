import { expect, test } from "@playwright/test";

test("3 o aviso de gravação fica na tela com quatro hábitos", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await page.addInitScript(() => {
    const habits = [1, 2, 3, 4].map((index) => ({
      id: `h${index}`,
      name: `Hábito ${index}`,
      mark: "sage",
      createdOn: "2026-12-01",
    }));
    localStorage.setItem(
      "cadencia-v1",
      JSON.stringify({ state: { habits, checks: {} }, version: 1 }),
    );
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Marcar Hábito 4 hoje" })).toBeVisible();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key === "cadencia-v1") throw new DOMException("quota", "QuotaExceededError");
      return original.call(this, key, value);
    };
  });
  await page.getByRole("button", { name: "Marcar Hábito 1 hoje" }).click();
  const alert = page.getByRole("alert");
  await expect(alert).toHaveText("Não foi possível salvar neste aparelho.");
  const box = await alert.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(640);
});
