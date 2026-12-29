import { describe, expect, it } from "vitest";
import manifest from "../../../android/app/src/main/AndroidManifest.xml?raw";
import activity from "../../../android/app/src/main/java/dev/cadencia/app/MainActivity.java?raw";
import styles from "../../../android/app/src/main/res/values/styles.xml?raw";
import workflow from "../../../.github/workflows/android.yml?raw";
import viteConfig from "../../../vite.config.ts?raw";
import drive from "../../../android/emulator-drive.mjs?raw";

describe("7 Android 15 e atributos da v1.0.0", () => {
  it("volta singleTask, adjustResize e os configChanges da v1.0.0", () => {
    expect(manifest).toContain('android:launchMode="singleTask"');
    expect(manifest).toContain('android:windowSoftInputMode="adjustResize"');
    expect(manifest).toContain(
      'android:configChanges="keyboard|keyboardHidden|orientation|screenLayout|uiMode|screenSize|smallestScreenSize"',
    );
  });

  it("não deixa o conteúdo embaixo das barras do sistema", () => {
    expect(styles).toContain("android:windowOptOutEdgeToEdgeEnforcement");
    expect(activity).toContain("WindowInsets.Type.systemBars()");
    expect(activity).toContain("setPadding");
    expect(activity).toContain("Access-Control-Allow-Origin");
    expect(activity).toContain("webView.onPause()");
    expect(activity).toContain("webView.pauseTimers()");
  });

  it("só liga o depurador do WebView no APK de debug", () => {
    expect(activity).toContain("ApplicationInfo.FLAG_DEBUGGABLE");
    expect(activity).toContain("WebView.setWebContentsDebuggingEnabled(true)");
    const enabled = activity.indexOf("WebView.setWebContentsDebuggingEnabled(true)");
    const guard = activity.lastIndexOf("FLAG_DEBUGGABLE", enabled);
    expect(guard).toBeGreaterThan(-1);
    expect(enabled - guard).toBeLessThan(180);
  });
});

describe("10 Android simulado", () => {
  it("instala um APK de debug e não cria chave de assinatura", () => {
    expect(workflow).toContain("assembleDebug");
    expect(workflow).toContain("android/emulator-test.sh");
    expect(workflow).toContain("api-level: 30");
    expect(viteConfig).toContain('target: "chrome83"');
    expect(workflow).not.toContain("keytool");
    expect(workflow).not.toMatch(/upload-artifact[\s\S]*app-debug/);
    expect(activity).toContain("void openText()");
    expect(activity).toContain("ACTION_GET_CONTENT");
    expect(activity).toContain("JSONObject.quote");
  });

  it("lê a hierarquia mesmo se o uiautomator não termina com código zero", () => {
    const dump = drive.slice(drive.indexOf("function dumpUi"), drive.indexOf("function nodes"));
    expect(dump).toContain('timeout", "15"');
    expect(dump).toContain("uiautomator");
    expect(dump).toContain("catch");
    expect(dump).toContain('exec-out", "cat"');
    expect(dump).toContain("<hierarchy");
  });

  it("escolhe o arquivo pelo nome, não pelo botão de pré-visualizar", () => {
    const choose = drive.slice(drive.indexOf("function chooseImportFile"), drive.indexOf("async function pickImport"));
    expect(choose).toContain("sub_menu_list");
    expect(choose).toContain("preview_icon");
    expect(choose).toContain("/title");
    expect(choose).not.toContain("540");
  });

  it("abre o arquivo do seletor com um toque longo e o teclado", () => {
    const pick = drive.slice(drive.indexOf("async function pickImport"), drive.indexOf("async function exportedFile"));
    expect(pick).toContain("swipe");
    expect(pick).toContain('keyevent", "66"');
    expect(pick).toContain('keyevent", "23"');
  });

  it("o voltar do Android fecha a janela pelo histórico da página", () => {
    const back = activity.slice(activity.indexOf("void handleBack"), activity.indexOf("void onBackPressed"));
    expect(back).toContain("cadenciaDialog");
    expect(back).toContain("history.back");
    expect(back).toContain("canGoBack");
    expect(back).toContain("finish");
  });
});
