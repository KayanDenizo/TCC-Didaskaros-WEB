// cadastro do coordenador (primeiro acesso): a tela cria o usuario na API e ja entra com ele
import { expect, test, type Page } from "@playwright/test";
import { anotarRequisicao, campo, conferir, contar, fecharAbertura, respostaDa, soDigitos, um } from "./apoio";

async function preencher(page: Page, d: { nome: string; cpf: string; email: string }) {
  await page.goto("/cadastro");
  await campo(page, "Nome completo").fill(d.nome);
  await campo(page, "CPF").fill(d.cpf);
  await campo(page, "Data de nascimento").fill("1988-03-14");
  await campo(page, "Telefone / WhatsApp").fill("11912345678");
  await campo(page, "E-mail institucional").fill(d.email);
  await campo(page, "Tipo de instituição").selectOption("ETEC");
  await campo(page, "Município").fill("São Paulo");
  await campo(page, "Nome da unidade").fill("Uirapuru");
  await campo(page, "Curso sob coordenação").selectOption("Informática para Internet");
  await page.getByRole("button", { name: "Noite", exact: true }).click();
  await campo(page, "Registro funcional (RF)").fill("87654321");
  await campo(page, "Início na função").fill("2024-02-01");
  await campo(page, "Categoria funcional").selectOption("Coordenador de Curso");
  await campo(page, "Senha de acesso").fill("Didaskaros@2026");
  await campo(page, "Confirmar senha").fill("Didaskaros@2026");
}

test.describe.serial("Cadastro de coordenador", () => {
  test("TI-020 · RF001 · RNF005 · cadastra coordenador pela tela, grava a senha criptografada e entra no sistema", async ({ page }) => {
    await preencher(page, { nome: "Rafael Moreira", cpf: "12345678909", email: "rafael.moreira@etec.sp.gov.br" });
    // o q a tela mostra no formulario antes de enviar
    const cpfNaTela = await campo(page, "CPF").inputValue();
    const cursoNaTela = await campo(page, "Curso sob coordenação").locator("option:checked").textContent();
    const turnosNaTela = await page.locator("[data-error]", { hasText: "Turnos sob responsabilidade" }).locator("button.bg-blue-600").allTextContents();
    const r = respostaDa(page, "POST", "/auth/cadastro");
    await page.getByRole("button", { name: "Cadastrar e entrar" }).click();
    anotarRequisicao("TI-020", "Cadastrar coordenador", await r, 201);
    await page.waitForURL("**/painel");
    await fecharAbertura(page);
    await expect(page.locator("aside.sidebar")).toContainText("Rafael Moreira");

    const c = await um<{ nome: string; cpf: string; senha_hash: string; turnos: string; curso: string; escola: string }>(
      `SELECT c.nome, c.cpf, c.senha_hash, c.turnos, cu.nome curso, CONCAT(e.tipo, ' ', e.nome) escola
       FROM coordenador c JOIN curso cu ON cu.id = c.curso_id JOIN escola e ON e.id = c.escola_id WHERE c.email = 'rafael.moreira@etec.sp.gov.br'`);
    await conferir("TI-020", "Nome no menu lateral (usuário logado)", (await page.locator("aside.sidebar").getByText("Rafael Moreira").first().textContent())!.trim(), c.nome);
    await conferir("TI-020", "CPF (tela com máscara × banco só com números)", cpfNaTela, c.cpf, soDigitos);
    await conferir("TI-020", "Curso sob coordenação", cursoNaTela?.trim(), c.curso);
    await conferir("TI-020", "Turnos marcados", turnosNaTela.join(","), c.turnos);
    await conferir("TI-020", "Unidade mostrada no menu lateral", (await page.locator("aside.sidebar").getByText(c.escola).first().textContent())!.trim(), c.escola);
    await conferir("TI-020", "Senha no banco", "criptografada (bcrypt)", /^\$2[aby]\$\d{2}\$/.test(c.senha_hash) && !c.senha_hash.includes("Didaskaros@2026") ? "criptografada (bcrypt)" : "texto puro");
  });

  test("TI-021 · RF001 · CPF já cadastrado: a API recusa e a tela mostra o motivo", async ({ page }) => {
    await preencher(page, { nome: "Outra Pessoa", cpf: "52998224725", email: "outra.pessoa@etec.sp.gov.br" });
    const r = respostaDa(page, "POST", "/auth/cadastro");
    await page.getByRole("button", { name: "Cadastrar e entrar" }).click();
    const resp = await r;
    anotarRequisicao("TI-021", "Cadastrar coordenador com CPF já usado", resp, 409);
    expect(resp.status()).toBe(409);
    await expect(page.getByText((await resp.json()).erro)).toBeVisible();
    await expect(page).toHaveURL(/\/cadastro$/);
    await conferir("TI-021", "Coordenadores com o CPF 529.982.247-25", await contar("SELECT COUNT(*) n FROM coordenador WHERE cpf = '52998224725'"), 1);
    await conferir("TI-021", "Cadastro com o e-mail da tentativa", await contar("SELECT COUNT(*) n FROM coordenador WHERE email = 'outra.pessoa@etec.sp.gov.br'"), 0);
  });
});
