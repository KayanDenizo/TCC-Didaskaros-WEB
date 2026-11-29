// tempo de resposta da tela (RNF010: ate 2 s) e o q acontece qnd a api cai
import { expect, test, type Locator, type Page } from "@playwright/test";
import { abrir, conferir, registrar, respostaDa } from "./apoio";

const LIMITE_MS = 2000;

const telas: { nome: string; link: string; api: string | RegExp; pronto: (p: Page) => Locator }[] = [
  { nome: "Professores", link: "Professores", api: "/professores", pronto: (p) => p.locator("tbody tr").first() },
  { nome: "Turmas", link: "Turmas", api: "/turmas", pronto: (p) => p.locator("tbody tr").first() },
  { nome: "Disciplinas", link: "Disciplinas", api: "/disciplinas", pronto: (p) => p.locator("tbody tr").first() },
  { nome: "Salas", link: "Salas", api: "/salas", pronto: (p) => p.locator("tbody tr").first() },
  { nome: "Grades horárias", link: "Grades Horárias", api: /^\/grades(\/\d+)?$/, pronto: (p) => p.locator("main table tbody tr").first() },
  { nome: "Gerar grade", link: "Gerar Grade", api: "/turmas", pronto: (p) => p.getByText("Turmas do turno").first() },
  { nome: "Painel principal", link: "Painel Principal", api: "/painel", pronto: (p) => p.locator(".painel-cartao").first() },
];

test("TI-022 · RNF010 · cada tela mostra os dados do banco em até 2 segundos", async ({ page }) => {
  await abrir(page, "/painel");
  for (const t of telas) {
    const resp = respostaDa(page, "GET", t.api);
    const inicio = Date.now();
    // o logo do menu tb leva pro painel, vale o item do menu
    await page.locator("aside.sidebar nav").getByRole("link", { name: t.link }).first().click();
    const r = await resp;
    await expect(t.pronto(page)).toBeVisible();
    const total = Date.now() - inicio;
    const tm = r.request().timing();
    const api = Math.round(tm.responseEnd > 0 ? tm.responseEnd - tm.requestStart : -1);
    registrar("tempo", { caso: "TI-022", tela: t.nome, requisicao: `GET ${new URL(r.url()).pathname}`, apiMs: api, telaMs: total, limiteMs: LIMITE_MS, ok: total <= LIMITE_MS });
    expect(total, `${t.nome}: tempo até os dados aparecerem`).toBeLessThanOrEqual(LIMITE_MS);
  }
});

test("TI-023 · RNF002 · sem resposta da API a tela avisa o problema e volta ao normal depois", async ({ page }) => {
  await abrir(page, "/painel");
  await page.route("**/api/**", (rota) => rota.abort("connectionrefused"));
  await page.locator("aside.sidebar").getByRole("link", { name: "Professores" }).click();
  const aviso = page.getByText("Não foi possível falar com o servidor. O backend está rodando?");
  await expect(aviso).toBeVisible();
  await conferir("TI-023", "Mensagem na tela com a API fora do ar", (await aviso.textContent())!.trim(), "Não foi possível falar com o servidor. O backend está rodando?");
  await conferir("TI-023", "Menu continua disponível (a tela não quebrou)", await page.locator("aside.sidebar").isVisible() ? "sim" : "não", "sim");

  await page.unroute("**/api/**");
  const r = respostaDa(page, "GET", "/disciplinas");
  await page.locator("aside.sidebar").getByRole("link", { name: "Disciplinas" }).click();
  await r;
  await expect(page.locator("tbody tr").first()).toBeVisible();
  await conferir("TI-023", "Dados voltam quando a API responde de novo", await page.locator("tbody tr").count() > 0 ? "sim" : "não", "sim");
});
