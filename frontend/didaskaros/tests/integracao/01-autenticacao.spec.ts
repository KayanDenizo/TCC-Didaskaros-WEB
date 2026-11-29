// autenticacao: a tela de login entra pela API, guarda o token e mostra os dados do banco
import { expect, test } from "@playwright/test";
import { anotarRequisicao, CONTA_EXEMPLO, conferir, entrarPelaTela, fecharAbertura, respostaDa, um } from "./apoio";

const CHAVE = "didaskaros.token";
const lerToken = (page: import("@playwright/test").Page) =>
  page.evaluate((k) => localStorage.getItem(k) ?? sessionStorage.getItem(k), CHAVE);

test("TI-001 · RF002 · entra pela tela de login e mostra a coordenadora do banco", async ({ page }) => {
  await page.goto("/painel");
  // sem sessao, o painel manda pro login
  await expect(page).toHaveURL(/\/login$/);
  const login = respostaDa(page, "POST", "/auth/login");
  const painel = respostaDa(page, "GET", "/painel");
  await entrarPelaTela(page);
  const rLogin = await login;
  anotarRequisicao("TI-001", "Entrar pela tela de login", rLogin, 200);
  expect(rLogin.status()).toBe(200);
  await page.waitForURL("**/painel");
  await fecharAbertura(page);
  const rPainel = await painel;
  anotarRequisicao("TI-001", "Carregar o painel", rPainel, 200);

  const coord = await um<{ nome: string }>("SELECT nome FROM coordenador WHERE email = ?", [CONTA_EXEMPLO.email]);
  const nomeNaTela = (await page.locator("aside.sidebar").getByText(coord.nome, { exact: true }).first().textContent())?.trim();
  await conferir("TI-001", "Nome da coordenadora no menu lateral", nomeNaTela, coord.nome);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(coord.nome.split(" ")[0]);
  expect(await lerToken(page), "token JWT guardado no navegador").toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
});

test("TI-002 · RNF005 · token inválido é recusado pela API e a tela pede login de novo", async ({ page }) => {
  // poe o token invalido antes do sistema carregar (so na primeira abertura da aba)
  await page.addInitScript((k) => {
    if (!sessionStorage.getItem("__teste_token")) { sessionStorage.setItem("__teste_token", "1"); sessionStorage.setItem(k, "token.invalido.123"); }
  }, CHAVE);
  const me = respostaDa(page, "GET", "/auth/me");
  await page.goto("/painel");
  const r = await me;
  anotarRequisicao("TI-002", "Abrir o painel com token inválido", r, 401);
  expect(r.status()).toBe(401);
  await expect(page).toHaveURL(/\/login$/);

  const novoLogin = respostaDa(page, "POST", "/auth/login");
  await entrarPelaTela(page);
  const rLogin = await novoLogin;
  anotarRequisicao("TI-002", "Novo login depois do token recusado", rLogin, 200);
  await fecharAbertura(page);
  await expect(page.locator("aside.sidebar")).toBeVisible();
  const token = await lerToken(page);
  expect(token, "token inválido substituído").not.toBe("token.invalido.123");
  expect(token).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
});

test("TI-024 · RF002 · senha errada mostra o motivo e não entra no sistema", async ({ page }) => {
  await page.goto("/login");
  const login = respostaDa(page, "POST", "/auth/login");
  await entrarPelaTela(page, { email: CONTA_EXEMPLO.email, senha: "senha-errada" });
  const r = await login;
  anotarRequisicao("TI-024", "Entrar com senha errada", r, 401);
  expect(r.status()).toBe(401);
  await expect(page.getByRole("alert")).toHaveText((await r.json()).erro);
  await expect(page).toHaveURL(/\/login$/);
  expect(await lerToken(page), "nenhum token guardado").toBeNull();
});
