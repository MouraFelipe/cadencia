import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const PKG = "dev.cadencia.app";
const steps = [];

function adb(args, opts = {}) {
  try {
    return execFileSync("adb", args, {
      encoding: "utf8",
      timeout: opts.timeout ?? 30000,
      maxBuffer: 8 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    const stderr = error.stderr?.toString?.() ?? "";
    const stdout = error.stdout?.toString?.() ?? "";
    throw new Error(`adb ${args.join(" ")} falhou\n${stdout}\n${stderr}`);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function note(message) {
  steps.push(message);
  console.log(`== ${message}`);
}

function currentFocus() {
  const activity = adb(["shell", "dumpsys", "activity", "activities"], { timeout: 8000 });
  const resumed = activity.split("\n").find((line) => /mResumedActivity|topResumedActivity/.test(line));
  if (resumed) return resumed;
  const dump = adb(["shell", "dumpsys", "window"], { timeout: 8000 });
  return dump.split("\n").find((line) => /mCurrentFocus|mFocusedApp/.test(line)) ?? "";
}

function dumpUi() {
  try {
    adb(["shell", "rm", "-f", "/sdcard/ui.xml"], { timeout: 5000 });
  } catch {
    /* a primeira leitura ainda não tem arquivo */
  }
  try {
    adb(["shell", "timeout", "15", "uiautomator", "dump", "/sdcard/ui.xml"], { timeout: 20000 });
  } catch {
    /* o processo grava o xml e mesmo assim sai com erro, ou o timeout o encerra */
  }
  let xml = "";
  try {
    xml = adb(["exec-out", "cat", "/sdcard/ui.xml"], { timeout: 8000 });
  } catch {
    xml = "";
  }
  if (!xml.includes("<hierarchy")) throw new Error("tela sem hierarquia");
  return xml;
}

function nodes(xml) {
  const found = [];
  for (const match of xml.matchAll(/<node\b[^>]*>/g)) {
    const attrs = {};
    for (const attr of match[0].matchAll(/([\w:-]+)="([^"]*)"/g)) attrs[attr[1]] = attr[2];
    found.push(attrs);
  }
  return found;
}

function labelOf(node) {
  return `${node.text ?? ""} ${node["content-desc"] ?? ""}`.replace(/\s+/g, " ").trim();
}

function summarize(xml) {
  return nodes(xml)
    .map((item) => labelOf(item) || item["resource-id"] || "")
    .filter(Boolean)
    .slice(0, 25)
    .join(" | ");
}

function centerOf(node) {
  const bounds = node.bounds ?? "";
  const match = bounds.match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
  if (!match) throw new Error(`nó sem bounds: ${labelOf(node)}`);
  return {
    x: Math.round((Number(match[1]) + Number(match[3])) / 2),
    y: Math.round((Number(match[2]) + Number(match[4])) / 2),
  };
}

function tap(node) {
  const point = centerOf(node);
  adb(["shell", "input", "tap", String(point.x), String(point.y)]);
}

function tapMatching(xml, pattern) {
  const list = nodes(xml).filter((item) => pattern.test(`${labelOf(item)} ${item["resource-id"] ?? ""}`));
  const node = list.find((item) => item.clickable === "true") ?? list[0];
  if (!node) return false;
  note(`toque em ${labelOf(node) || node["resource-id"]}`);
  tap(node);
  return true;
}

async function waitFocus(predicate, label) {
  let last = "";
  for (let attempt = 0; attempt < 40; attempt += 1) {
    last = currentFocus();
    if (predicate(last)) return last;
    await sleep(400);
  }
  throw new Error(`a tela não ficou ${label}. foco: ${last.trim()}`);
}

async function connect() {
  let last = "";
  for (let attempt = 0; attempt < 45; attempt += 1) {
    const sockets = adb(["shell", "cat", "/proc/net/unix"]);
    const names = [...sockets.matchAll(/@(webview_devtools_remote_\d+)/g)].map((match) => match[1]);
    for (const name of names) {
      try {
        adb(["forward", "--remove", "tcp:9222"]);
      } catch {
        /* a porta ainda não estava encaminhada */
      }
      adb(["forward", "tcp:9222", `localabstract:${name}`]);
      try {
        const pages = await fetch("http://127.0.0.1:9222/json/list").then((response) => response.json());
        const page = pages.find(
          (item) => item.type === "page" && typeof item.url === "string" && item.url.includes("appassets.androidplatform.net"),
        );
        if (page?.webSocketDebuggerUrl) {
          const opened = openPage(page.webSocketDebuggerUrl);
          await opened.arm();
          return opened;
        }
        last = JSON.stringify(pages.map((item) => ({ type: item.type, url: item.url })));
      } catch (error) {
        last = error instanceof Error ? error.message : String(error);
      }
    }
    if (names.length === 0) last = "sem socket do WebView";
    await sleep(1000);
  }
  throw new Error(`a página do app não abriu o depurador\n${last}`);
}

function openPage(url) {
  const ws = new WebSocket(url);
  let next = 0;
  const pending = new Map();
  const logs = [];
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.method === "Runtime.exceptionThrown") {
      const details = message.params?.exceptionDetails;
      logs.push(details?.exception?.description || details?.text || "exception");
    }
    if (message.method === "Runtime.consoleAPICalled") {
      const args = message.params?.args ?? [];
      logs.push(args.map((arg) => arg.value ?? arg.description ?? arg.type).join(" "));
    }
    const resolve = pending.get(message.id);
    if (!resolve) return;
    pending.delete(message.id);
    resolve(message);
  });
  const ready = new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", () => reject(new Error("websocket do WebView falhou")), { once: true });
  });
  async function send(method, params = {}) {
    await ready;
    const id = ++next;
    return new Promise((resolve) => {
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });
  }
  return {
    logs,
    async arm() {
      await send("Runtime.enable");
    },
    async evaluate(expression) {
      const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (result.result?.exceptionDetails) {
        throw new Error(JSON.stringify(result.result.exceptionDetails));
      }
      return result.result?.result?.value;
    },
    async tap(x, y) {
      await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
      await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    },
    close() {
      ws.close();
    },
  };
}

async function pageText(page) {
  return page.evaluate("document.body ? document.body.innerText : ''");
}

async function waitLabel(page, name) {
  let last = "";
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const found = await page.evaluate(`(() => {
      const name = ${JSON.stringify(name)};
      return [...document.querySelectorAll("button,h1,h2")].some((item) => {
        const label = item.getAttribute("aria-label") || item.textContent || "";
        return label.replace(/\\s+/g, " ").trim() === name;
      });
    })()`);
    if (found) return;
    last = await pageText(page);
    await sleep(400);
  }
  throw new Error(`não apareceu "${name}" na tela.\n${last.slice(0, 500)}`);
}

async function waitText(page, text) {
  let last = "";
  for (let attempt = 0; attempt < 40; attempt += 1) {
    last = await pageText(page);
    if (last.includes(text)) return last;
    await sleep(400);
  }
  const info = await page.evaluate(
    `JSON.stringify({ href: location.href, title: document.title, html: (document.documentElement && document.documentElement.outerHTML || "").slice(0, 700) })`,
  );
  throw new Error(`não apareceu "${text}" na tela.\n${last.slice(0, 500)}\n${info}\n${(page.logs ?? []).slice(-8).join("\n")}`);
}

async function clickButton(page, name, gesture = false) {
  const box = await page.evaluate(`(() => {
    const name = ${JSON.stringify(name)};
    const button = [...document.querySelectorAll("button")].find((item) => {
      const label = item.getAttribute("aria-label") || item.textContent || "";
      return label.replace(/\\s+/g, " ").trim() === name;
    });
    if (!button) return null;
    if (${gesture ? "false" : "true"}) button.click();
    button.scrollIntoView({ block: "center" });
    const rect = button.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, clicked: ${gesture ? "false" : "true"} };
  })()`);
  if (!box) throw new Error(`não achei o botão ${name}`);
  if (!box.clicked) await page.tap(box.x, box.y);
}

async function createHabit(page) {
  await clickButton(page, "Criar hábito");
  await waitText(page, "Novo hábito");
  const saved = await page.evaluate(`(async () => {
    const input = [...document.querySelectorAll("input")].find((item) => item.type === "text");
    if (!input) return "sem campo";
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(input, "Ler");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    const button = [...document.querySelectorAll("button")].find((item) => item.textContent.trim() === "Salvar");
    if (!button || button.disabled) return "salvar indisponível";
    button.click();
    return "ok";
  })()`);
  if (saved !== "ok") throw new Error(String(saved));
  await waitLabel(page, "Editar Ler");
}

async function relaunch() {
  adb(["shell", "input", "keyevent", "3"]);
  await sleep(1500);
  adb(["shell", "am", "force-stop", PKG]);
  adb(["shell", "am", "start", "-W", "-n", `${PKG}/.MainActivity`]);
}

async function pickSave() {
  await waitFocus((focus) => !focus.includes(PKG), "no seletor de arquivo");
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const xml = dumpUi();
    if (tapMatching(xml, /(^|\s)(Save|Salvar)(\s|$)|menu_save|action_menu_save/i)) return;
    await sleep(500);
  }
  const xml = dumpUi();
  writeFileSync("android/emulator-ui.xml", xml);
  throw new Error(`não achei o botão de salvar o arquivo\n${summarize(xml)}`);
}

function isBackupName(value) {
  return /^cadencia.*\.json(\b|,|$)/i.test((value ?? "").trim());
}

function chooseImportFile(xml) {
  const all = nodes(xml);
  const row = all.find((item) => {
    if (item.clickable !== "true") return false;
    if (/preview/i.test(item["content-desc"] ?? "") || /preview_icon/.test(item["resource-id"] ?? "")) return false;
    return isBackupName(item.text) || isBackupName(item["content-desc"]);
  });
  if (row) return { node: row, kind: "file" };
  const list = all.find(
    (item) => /sub_menu_list/.test(item["resource-id"] ?? "") || (item["content-desc"] ?? "") === "List view",
  );
  if (list) return { node: list, kind: "list" };
  const title = all.find(
    (item) => (item["resource-id"] ?? "").endsWith("/title") && isBackupName(item.text),
  );
  if (title?.bounds) return { node: title, kind: "file" };
  return null;
}

async function pickImport() {
  await waitFocus((focus) => !focus.includes(PKG), "no seletor para importar");
  note(currentFocus().trim());
  for (let attempt = 0; attempt < 8; attempt += 1) {
    if (currentFocus().includes(PKG)) return;
    let xml = "";
    try {
      xml = dumpUi();
    } catch (error) {
      note(`sem hierarquia: ${error instanceof Error ? error.message.split("\n")[0] : "erro"}`);
    }
    const choice = xml ? chooseImportFile(xml) : null;
    if (choice) {
      if (choice.kind === "list") {
        note("toque em lista");
        tap(choice.node);
        await sleep(700);
        continue;
      }
      const point = centerOf(choice.node);
      note(`pressiona o arquivo ${choice.node.text || labelOf(choice.node)} ${point.x},${point.y}`);
      adb(["shell", "input", "swipe", String(point.x), String(point.y), String(point.x), String(point.y), "300"]);
      await sleep(400);
      adb(["shell", "input", "keyevent", "66"]);
      await sleep(400);
      adb(["shell", "input", "keyevent", "23"]);
      await sleep(700);
      if (currentFocus().includes(PKG)) return;
      let again = "";
      try {
        again = dumpUi();
      } catch {
        again = "";
      }
      if (again && tapMatching(again, /(^|\s)(Select|Open|Choose|Done|OK|Selecionar|Abrir)(\s|$)/i)) {
        await sleep(800);
        if (currentFocus().includes(PKG)) return;
      }
      continue;
    }
    if (xml && tapMatching(xml, /^(Downloads|Download|Recent|Recents|Files|Arquivos|Open|Select|Abrir|Selecionar)$/)) {
      await sleep(600);
      continue;
    }
    if (xml) note(summarize(xml));
    await sleep(400);
  }
  let xml = "";
  try {
    xml = dumpUi();
    writeFileSync("android/emulator-ui.xml", xml);
  } catch {
    /* a tela não respondeu */
  }
  throw new Error(`não achei cadencia.json para importar\n${currentFocus()}\n${xml ? summarize(xml) : ""}`);
}

async function exportedFile() {
  const places = [
    "/storage/emulated/0/Download",
    "/sdcard/Download",
    "/storage/emulated/0/Documents",
    "/sdcard/Documents",
  ];
  let listing = "";
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const lines = [];
    for (const place of places) {
      try {
        lines.push(adb(["shell", "ls", "-la", place]));
      } catch (error) {
        lines.push(`${place}: ${error instanceof Error ? error.message.split("\n")[0] : "erro"}`);
      }
    }
    listing = lines.join("\n");
    const path = listing
      .split("\n")
      .map((line) => line.trim().split(/\s+/).pop() ?? "")
      .find((name) => /^cadencia.*\.json$/.test(name));
    if (path) {
      const full = places
        .map((place) => `${place}/${path}`)
        .find((candidate) => {
          try {
            adb(["shell", "ls", candidate]);
            return true;
          } catch {
            return false;
          }
        });
      if (full) {
        const raw = adb(["exec-out", "cat", full]);
        if (raw.includes("Ler")) return raw;
      }
    }
    await sleep(500);
  }
  throw new Error(`o arquivo exportado não apareceu.\n${listing}`);
}

async function main() {
  note("instalar e abrir");
  await connect().then(async (page) => {
    await waitText(page, "Criar hábito");
    note("criar hábito");
    await createHabit(page);
    await clickButton(page, "Marcar Ler hoje");
    await waitLabel(page, "Desmarcar Ler hoje");
    const stored = await page.evaluate("localStorage.getItem('cadencia-v1')");
    if (!stored || !stored.includes("Ler")) throw new Error("o hábito não foi gravado neste aparelho");
    page.close();
  });

  note("fechar e reabrir");
  await relaunch();
  const reopened = await connect();
  await waitLabel(reopened, "Editar Ler");
  await waitLabel(reopened, "Desmarcar Ler hoje");

  note("exportar");
  await clickButton(reopened, "Exportar");
  await pickSave();
  await waitFocus((focus) => focus.includes(PKG), "de volta no app");
  const raw = await exportedFile();
  if (!raw.includes("Ler")) throw new Error("o arquivo exportado não contém o hábito");
  note("arquivo exportado contém Ler");
  reopened.close();

  note("apagar e importar");
  const afterExport = await connect();
  await clickButton(afterExport, "Editar Ler");
  await waitText(afterExport, "Apagar hábito");
  await clickButton(afterExport, "Apagar hábito");
  await waitText(afterExport, "sai deste aparelho");
  await clickButton(afterExport, "Apagar");
  await waitText(afterExport, "O que você repete");
  await clickButton(afterExport, "Importar");
  afterExport.close();
  await pickImport();
  const imported = await connect();
  await waitText(imported, "Substituir os dados?");
  await clickButton(imported, "Substituir");
  await waitLabel(imported, "Editar Ler");
  const restored = await imported.evaluate("localStorage.getItem('cadencia-v1')");
  if (!restored || !restored.includes("Ler")) throw new Error("a importação não gravou o hábito");

  note("voltar fecha a janela e o app continua");
  await clickButton(imported, "Editar Ler");
  await imported.evaluate(`new Promise((resolve, reject) => {
    const started = Date.now();
    const check = () => {
      const state = history.state;
      if (state && state.cadenciaDialog != null) resolve(true);
      else if (Date.now() - started > 5000) reject(new Error("a janela não entrou no histórico"));
      else setTimeout(check, 20);
    };
    check();
  })`);
  adb(["shell", "input", "keyevent", "4"]);
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const text = await pageText(imported);
    if (!text.includes("Editar hábito") && text.includes("Ler")) break;
    if (attempt === 14) throw new Error(`o voltar não fechou a janela ou saiu do app.\n${text.slice(0, 400)}`);
    await sleep(300);
  }
  const pid = adb(["shell", "pidof", PKG]).trim();
  if (!pid) throw new Error("o processo do app morreu no voltar");
  imported.close();

  note("modo avião");
  try {
    adb(["shell", "cmd", "connectivity", "airplane-mode", "enable"]);
  } catch {
    adb(["shell", "settings", "put", "global", "airplane_mode_on", "1"]);
    adb(["shell", "am", "broadcast", "-a", "android.intent.action.AIRPLANE_MODE", "--ez", "state", "true"]);
  }
  const airplane = adb(["shell", "settings", "get", "global", "airplane_mode_on"]).trim();
  if (airplane !== "1") throw new Error(`modo avião não ligou: ${airplane}`);
  await relaunch();
  const offline = await connect();
  await waitLabel(offline, "Editar Ler");
  offline.close();
  try {
    adb(["shell", "cmd", "connectivity", "airplane-mode", "disable"]);
  } catch {
    adb(["shell", "settings", "put", "global", "airplane_mode_on", "0"]);
  }
  note("passou: instalar, criar, reabrir, exportar, importar, voltar e modo avião");
}

main().catch(async (error) => {
  console.error(error instanceof Error ? error.stack : error);
  try {
    writeFileSync("android/emulator-failure.png", execFileSync("adb", ["exec-out", "screencap", "-p"]));
  } catch {
    /* sem tela */
  }
  try {
    writeFileSync("android/emulator-ui.xml", dumpUi());
  } catch {
    /* sem hierarquia */
  }
  console.error(steps.join("\n"));
  process.exit(1);
});
