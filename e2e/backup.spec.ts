import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("P0-7 exportar, apagar e importar devolve o mesmo hábito", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Criar hábito" }).click();
  await page.getByLabel("Nome").fill("Ler");
  await page.getByRole("button", { name: "Salvar" }).click();
  await page.getByRole("button", { name: "Marcar Ler hoje" }).click();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Exportar" }).click(),
  ]);
  const raw = await readFile(await download.path(), "utf8");
  const exported = JSON.parse(raw) as {
    checks: Record<string, string[]>;
    times: Record<string, Record<string, string>>;
  };
  const habitId = Object.keys(exported.times)[0];
  expect(habitId).toBeTruthy();
  const markedOn = Object.keys(exported.times[habitId!] ?? {})[0];
  expect(exported.checks[habitId!]).toContain(markedOn);
  expect(exported.times[habitId!]![markedOn!]).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);

  await page.getByRole("button", { name: "Editar Ler" }).click();
  await page.getByRole("button", { name: "Apagar hábito" }).click();
  await page.getByRole("button", { name: "Apagar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "O que você repete" })).toBeVisible();

  await page.getByLabel("Arquivo de backup").setInputFiles({
    name: "cadencia.json",
    mimeType: "application/json",
    buffer: Buffer.from(raw),
  });
  await page.getByRole("button", { name: "Substituir" }).click();
  await expect(page.getByRole("button", { name: "Desmarcar Ler hoje" })).toBeVisible();
  const restored = await page.evaluate(() => localStorage.getItem("cadencia-v1"));
  const saved = JSON.parse(restored!) as { state: { times: Record<string, Record<string, string>> } };
  expect(saved.state.times[habitId!]![markedOn!]).toBe(exported.times[habitId!]![markedOn!]);
});

test("P0-7 arquivo inválido não substitui e a troca pede confirmação", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Criar hábito" }).click();
  await page.getByLabel("Nome").fill("Ler");
  await page.getByRole("button", { name: "Salvar" }).click();

  await page.getByLabel("Arquivo de backup").setInputFiles({
    name: "ruim.json",
    mimeType: "application/json",
    buffer: Buffer.from("{"),
  });
  await expect(page.getByRole("alert")).toHaveText("Este arquivo não é um backup do Cadência.");
  await expect(page.getByRole("button", { name: "Editar Ler" })).toBeVisible();

  const good = JSON.stringify({
    app: "cadencia",
    version: 1,
    habits: [{ id: "z", name: "Correr", mark: "sea", createdOn: "2026-12-01" }],
    checks: { z: ["2026-12-01"] },
  });
  await page.getByLabel("Arquivo de backup").setInputFiles({
    name: "cadencia.json",
    mimeType: "application/json",
    buffer: Buffer.from(good),
  });
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("button", { name: "Editar Ler" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Editar Correr" })).toHaveCount(0);

  await page.getByLabel("Arquivo de backup").setInputFiles({
    name: "cadencia.json",
    mimeType: "application/json",
    buffer: Buffer.from(good),
  });
  await page.getByRole("button", { name: "Substituir" }).click();
  await expect(page.getByRole("button", { name: "Editar Correr" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Editar Ler" })).toHaveCount(0);
});
