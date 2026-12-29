# Cadência

Rastreador de hábitos no navegador: verificação diária, calendário de sequência e estatísticas por hábito.

Os dados ficam só neste aparelho (`localStorage`). Nada é enviado a um servidor.

## Usar

```bash
npm install
npm run dev
```

Abra o endereço que o Vite mostrar.

## Testes

```bash
npm test
npm run test:e2e
```

O GitHub Actions roda os testes, o build web e o APK em cada pull request.

## Android

O app do celular é uma WebView em `android/`. O pacote continua `dev.cadencia.app` e a origem continua `https://appassets.androidplatform.net`, para os hábitos da v1.0.0 permanecerem no aparelho. `versionCode` deste código é 2.

Para gerar o APK:

```bash
npm install
npm run build
cd android
./gradlew :app:assembleRelease
```

A assinatura usa a mesma chave da v1.0.0, só por variáveis de ambiente, nunca gravada no repositório:

- `CADENCIA_KEYSTORE` — caminho do arquivo `.jks` ou `.keystore`
- `CADENCIA_KEYSTORE_PASSWORD`
- `CADENCIA_KEY_ALIAS`
- `CADENCIA_KEY_PASSWORD`

No GitHub Actions os secrets equivalentes são `CADENCIA_KEYSTORE_BASE64`, `CADENCIA_KEYSTORE_PASSWORD`, `CADENCIA_KEY_ALIAS` e `CADENCIA_KEY_PASSWORD`. Sem esses secrets o workflow compila um APK sem assinatura. Esse arquivo **não** instala por cima da v1.0.0. Não crie outra chave: o Android exigiria desinstalar o app e o histórico local se perderia.

Com a chave original, instale o APK novo por cima. Exportar e importar passam pelo seletor de arquivos do Android (`CadenciaAndroid.saveText` e `onShowFileChooser`).

## O que dá para fazer

- Criar, editar e apagar hábitos
- Escolher uma cor e a data em que a contagem começa
- Marcar o dia de hoje ou um dia que já passou
- Ver a semana em colunas ou o mês como calendário
- Acompanhar a sequência atual, o recorde e a taxa dos últimos 30 dias
- Exportar e importar um arquivo JSON neste aparelho
