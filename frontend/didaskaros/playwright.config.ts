import { defineConfig } from "@playwright/test";
import { BANCO_TESTE, PORTAS } from "./tests/integracao/ambiente";

// testes de integracao da web: chrome -> vite -> api -> mysql, tudo junto.
// sobe tudo em outras portas e usa o banco didaskaros_teste, entao nao atrapalha o npm run dev nem o banco de verdade.
// no lugar da IA tem um servidor local (tests/integracao/ia-falsa.ts) q monta grade valida sem gastar nada

export default defineConfig({
  testDir: "./tests/integracao",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  globalSetup: "./tests/integracao/preparar-banco.ts",
  reporter: [["list"], ["json", { outputFile: "test-results/integracao.json" }]],
  use: {
    baseURL: `http://localhost:${PORTAS.web}`,
    channel: "chrome",
    viewport: { width: 1366, height: 768 },
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
    // print no fim de cada caso, vira a evidencia EV-TI-xxx do relatorio
    screenshot: "on",
  },
  webServer: [
    {
      command: "npx tsx tests/integracao/ia-falsa.ts",
      port: PORTAS.ia,
      env: { PORTA_IA: String(PORTAS.ia) },
      reuseExistingServer: false,
    },
    {
      command: "npx tsx tests/integracao/caixa-de-emails.ts",
      port: PORTAS.emails,
      reuseExistingServer: false,
    },
    {
      command: "npx tsx src/server.ts",
      cwd: "../../backend",
      port: PORTAS.api,
      env: {
        PORT: String(PORTAS.api),
        DB_NAME: BANCO_TESTE,
        ANTHROPIC_API_KEY: "chave-falsa-integracao",
        ANTHROPIC_BASE_URL: `http://localhost:${PORTAS.ia}`,
        // e-mail da recuperacao de senha vai pro SMTP falso (tests/integracao/caixa-de-emails.ts)
        SMTP_HOST: "127.0.0.1",
        SMTP_PORT: String(PORTAS.smtp),
        SMTP_USER: "",
        SMTP_PASS: "",
      },
      reuseExistingServer: false,
    },
    {
      command: `npx vite --port ${PORTAS.web} --strictPort`,
      port: PORTAS.web,
      env: { API_URL: `http://localhost:${PORTAS.api}`, SEM_NAVEGADOR: "1" },
      reuseExistingServer: false,
    },
  ],
});
