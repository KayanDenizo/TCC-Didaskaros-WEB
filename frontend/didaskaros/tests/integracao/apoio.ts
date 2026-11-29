// coisas q os testes de integracao usam: acesso direto ao banco de teste, achar campo de formulario
// e guardar as comparacoes (tela x banco, tempo de resposta) q vao pras tabelas do relatorio
import { appendFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, type Page, type Response } from "@playwright/test";
import mysql from "mysql2/promise";
import { BANCO_TESTE } from "./ambiente";

let pool: mysql.Pool | null = null;
export function banco() {
  pool ??= mysql.createPool({
    host: process.env.DB_HOST ?? "127.0.0.1",
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASSWORD ?? "",
    database: BANCO_TESTE,
    connectionLimit: 2,
  });
  return pool;
}

export async function sql<T = Record<string, unknown>>(consulta: string, params: unknown[] = []): Promise<T[]> {
  const [linhas] = await banco().query(consulta, params);
  return linhas as T[];
}

export async function um<T = Record<string, unknown>>(consulta: string, params: unknown[] = []): Promise<T> {
  const [linha] = await sql<T>(consulta, params);
  return linha;
}

export async function contar(consulta: string, params: unknown[] = []) {
  const linha = await um<{ n: number }>(consulta, params);
  return Number(linha?.n ?? 0);
}

/** campo de formulario pelo rotulo (procura dentro do bloco [data-error] do Field) */
export function campo(page: Page, rotulo: string) {
  const re = new RegExp(`^\\s*${rotulo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\*?\\s*$`, "i");
  return page.locator("[data-error]").filter({ has: page.locator("label").filter({ hasText: re }) }).locator("input, select, textarea").first();
}

/** espera a resposta da api pra esse metodo e caminho */
export function respostaDa(page: Page, metodo: string, caminho: string | RegExp): Promise<Response> {
  return page.waitForResponse((r) => {
    const url = new URL(r.url());
    if (!url.pathname.startsWith("/api")) return false;
    const p = url.pathname.slice(4);
    return r.request().method() === metodo && (typeof caminho === "string" ? p === caminho : caminho.test(p));
  });
}

/** guarda uma linha pras tabelas comparativas do relatorio */
export function registrar(tabela: "tela_banco" | "tempo" | "requisicoes", linha: Record<string, unknown>) {
  const arq = fileURLToPath(new URL("../../test-results/integracao-tabelas.jsonl", import.meta.url));
  mkdirSync(fileURLToPath(new URL("../../test-results/", import.meta.url)), { recursive: true });
  appendFileSync(arq, JSON.stringify({ tabela, ...linha }) + "\n");
}

/**
 * compara um valor da tela com o do banco, registra e falha se forem diferentes.
 * `normalizar` e pra qnd a tela mostra formatado (tipo CPF com mascara) e o banco guarda sem
 */
export async function conferir(caso: string, informacao: string, naTela: unknown, noBanco: unknown, normalizar = (v: string) => v) {
  const ok = normalizar(String(naTela)) === normalizar(String(noBanco));
  registrar("tela_banco", { caso, informacao, naTela: String(naTela), noBanco: String(noBanco), ok });
  expect(normalizar(String(naTela)), `${informacao}: tela x banco`).toBe(normalizar(String(noBanco)));
}

export const soDigitos = (v: string) => v.replace(/\D/g, "");

/** registra a requisicao feita pela tela (metodo, caminho e status) */
export function anotarRequisicao(caso: string, acao: string, r: Response, esperado: number) {
  const url = new URL(r.url());
  registrar("requisicoes", { caso, acao, requisicao: `${r.request().method()} ${url.pathname}`, esperado, obtido: r.status(), ok: r.status() === esperado });
}

/** coordenadora criada pelo setup-db no banco de teste */
export const CONTA_EXEMPLO = { email: "maria.costa@etec.sp.gov.br", senha: "didaskaros123" };

/** preenche a tela de login e clica em Entrar */
export async function entrarPelaTela(page: Page, conta = CONTA_EXEMPLO) {
  await page.getByLabel("E-mail institucional").fill(conta.email);
  await page.getByLabel("Senha", { exact: true }).fill(conta.senha);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}

/** abre uma rota do sistema ja logado: sem sessao o sistema manda pro login, e o teste entra com a coordenadora de exemplo */
export async function abrir(page: Page, rota: string) {
  await page.goto(rota);
  await page.locator("aside.sidebar, #login-email").first().waitFor();
  if (await page.locator("#login-email").isVisible()) await entrarPelaTela(page);
  await fecharAbertura(page);
  await expect(page.locator("aside.sidebar")).toBeVisible();
}

/** a abertura (logo + relogio) aparece dps do login, um clique fecha */
export async function fecharAbertura(page: Page) {
  const abertura = page.locator(".abertura");
  try { await abertura.waitFor({ state: "visible", timeout: 2500 }); } catch { return; }
  await abertura.click();
  await expect(abertura).toBeHidden();
}
