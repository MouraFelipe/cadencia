import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function createHabit(page: Page, name: string) {
  await page.getByRole("button", { name: "Criar hábito" }).click();
  await page.getByLabel("Nome").fill(name);
  await page.getByRole("button", { name: "Salvar" }).click();
}

test("P0-1 a meia-noite passa o dia que estava aberto para o novo dia", async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 28, 23, 59, 0) });
  await page.goto("/");
  await expect(page.getByTestId("today")).toHaveText("28");
  await createHabit(page, "Ler");
  await page.clock.fastForward("02:00");
  await expect(page.getByTestId("today")).toHaveText("29");
  await page.getByRole("button", { name: "Marcar Ler hoje" }).click();
  await expect(page.getByRole("button", { name: "Desmarcar Ler hoje" })).toBeVisible();
  const raw = await page.evaluate(() => localStorage.getItem("cadencia-v1"));
  const saved = JSON.parse(raw ?? "") as { state: { habits: { id: string; createdOn: string }[]; checks: Record<string, string[]> } };
  const habit = saved.state.habits[0]!;
  expect(habit.createdOn).toBe("2026-12-28");
  expect(saved.state.checks[habit.id]).toEqual(["2026-12-29"]);
});

test("P0-1 voltar para o app também atualiza o dia", async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 28, 21, 0, 0) });
  await page.goto("/");
  await expect(page.getByTestId("today")).toHaveText("28");
  await page.clock.setSystemTime(new Date(2026, 11, 29, 8, 0, 0));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByTestId("today")).toHaveText("29");
});

test("P0-1 quem está vendo outra semana permanece nela", async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 28, 23, 59, 0) });
  await page.goto("/");
  await createHabit(page, "Ler");
  await page.getByRole("button", { name: "Período anterior" }).click();
  await expect(page.getByRole("button", { name: "Voltar para hoje" })).toBeVisible();
  await page.clock.fastForward("02:00");
  await expect(page.getByTestId("today")).toHaveText("29");
  await expect(page.getByRole("button", { name: "Voltar para hoje" })).toBeVisible();
});

test("P0-3 a outra aba recebe o hábito gravado", async ({ context }) => {
  const first = await context.newPage();
  const second = await context.newPage();
  await first.goto("/");
  await second.goto("/");
  await createHabit(first, "Ler");
  await expect(second.getByRole("button", { name: "Editar Ler" })).toBeVisible();
});

test("P0-4 a tela avisa quando a gravação falha", async ({ page }) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function setItem(key: string, value: string) {
      if (key === "cadencia-v1") throw new DOMException("quota", "QuotaExceededError");
      return original.call(this, key, value);
    };
  });
  await page.goto("/");
  await createHabit(page, "Ler");
  await expect(page.getByRole("alert")).toHaveText("Não foi possível salvar neste aparelho.");
});

test("P0-5 JSON corrompido mostra a recuperação e continuar abre o app", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("cadencia-v1", "{");
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Não foi possível ler tudo" })).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar cópia" }).click();
  const download = await downloadPromise;
  expect(await readFile(await download.path(), "utf8")).toBe("{");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "O que você repete" })).toBeVisible();
  const kept = await page.evaluate(() => ({
    main: localStorage.getItem("cadencia-v1"),
    copy: localStorage.getItem("cadencia-v1-recovery"),
  }));
  expect(kept.copy).toBe("{");
  expect(kept.main).not.toBe("{");
  expect(JSON.parse(kept.main ?? "")).toMatchObject({ state: { habits: [] } });
  const again = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar cópia original" }).click();
  expect(await readFile(await (await again).path(), "utf8")).toBe("{");
});

test("P0-6 avançar Contar desde não apaga marcações já gravadas", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "cadencia-v1",
      JSON.stringify({
        state: {
          habits: [{ id: "abc", name: "Ler", mark: "sage", createdOn: "2026-12-01" }],
          checks: { abc: ["2026-12-01", "2026-12-02"] },
        },
        version: 0,
      }),
    );
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Editar Ler" }).click();
  await page.getByLabel("Contar desde").fill("2026-12-20");
  await page.getByRole("button", { name: "Salvar" }).click();
  const raw = await page.evaluate(() => localStorage.getItem("cadencia-v1"));
  expect(raw).toContain("2026-12-01");
  expect(raw).toContain("2026-12-02");
  await expect(page.getByText("sem sequência")).toBeVisible();
});
