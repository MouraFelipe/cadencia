import { describe, expect, it } from "vitest";
import manifest from "../../../android/app/src/main/AndroidManifest.xml?raw";
import activity from "../../../android/app/src/main/java/dev/cadencia/app/MainActivity.java?raw";
import styles from "../../../android/app/src/main/res/values/styles.xml?raw";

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
  });
});
