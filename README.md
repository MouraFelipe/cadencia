# Cadência

Acompanhamento diário de hábitos, no navegador e no Android: marque o dia, veja a semana ou o mês e acompanhe a sequência de cada hábito.

Os dados ficam só no aparelho (`localStorage`). Nada é enviado a um servidor.

## O que dá para fazer

- Criar, editar e apagar hábitos, cada um com sua cor e data de início
- Marcar hoje ou um dia que já passou
- Ver a semana em colunas ou o mês como calendário
- Acompanhar a sequência atual, o recorde e a taxa dos últimos 30 dias
- Exportar e importar um arquivo com tudo
- Marcar rápido numa tela compacta, só com os hábitos de hoje: abra o endereço com `#widget` no final

Se algo guardado não puder ser lido, o app guarda uma cópia do original e avisa antes de continuar.

## Rodar

```bash
npm install
npm run dev
```

Abra o endereço que o Vite mostrar.

## Testes

```bash
npm test           # regras
npm run test:e2e   # telas, num navegador de verdade
```

A cada envio, o GitHub Actions roda os dois, gera o APK e testa o app num Android simulado.

## Android

O app do celular fica em `android/` e mostra a mesma página numa WebView. Para gerar o APK:

```bash
npm install
npm run build
cd android
./gradlew :app:assembleRelease
```

O pacote `dev.cadencia.app` e a origem `https://appassets.androidplatform.net` não podem mudar: é por eles que os hábitos da v1.0.0 continuam no aparelho.

### Assinatura

O APK novo só instala por cima da v1.0.0 com a mesma chave dela. Com outra chave, o Android exige desinstalar o app, e o histórico se perde.

A chave entra por variáveis de ambiente, nunca pelo repositório:

- `CADENCIA_KEYSTORE`: caminho do arquivo `.jks` ou `.keystore`
- `CADENCIA_KEYSTORE_PASSWORD`
- `CADENCIA_KEY_ALIAS`
- `CADENCIA_KEY_PASSWORD`

No GitHub Actions, os secrets têm os mesmos nomes, e o arquivo vai em `CADENCIA_KEYSTORE_BASE64`. Sem eles, o APK sai sem assinatura e não é publicado.
