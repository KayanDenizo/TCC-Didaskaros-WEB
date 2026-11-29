// recuperacao de senha: pede o codigo pela tela, le o codigo no e-mail q chegou no SMTP falso,
// cria a senha nova e entra com ela. usa uma conta criada aqui pra senha da Maria continuar a mesma
import { expect, test, type Page } from "@playwright/test";
import { PORTAS } from "./ambiente";
import { anotarRequisicao, conferir, entrarPelaTela, fecharAbertura, respostaDa, um } from "./apoio";

const CONTA = { nome: "Renata Lopes", email: "renata.lopes@etec.sp.gov.br", senha: "SenhaAntiga2026", nova: "GradeNova2026" };

type Email = { para: string[]; assunto: string; texto: string };

async function esperarEmail(para: string, assunto: string) {
  let achou: Email | undefined;
  await expect.poll(async () => {
    const caixa: Email[] = await (await fetch(`http://localhost:${PORTAS.emails}/emails`)).json();
    achou = caixa.findLast((e) => e.para.includes(para) && e.assunto === assunto);
    return !!achou;
  }, { message: `e-mail "${assunto}" para ${para}`, timeout: 5000 }).toBe(true);
  return achou!;
}

const print = async (page: Page, nome: string) => test.info().attach(nome, { body: await page.screenshot(), contentType: "image/png" });

test("TI-025 · RF014 · RNF005 · recupera a senha pelo código do e-mail e entra com a senha nova", async ({ page, request }) => {
  const cadastro = await request.post(`http://localhost:${PORTAS.api}/api/auth/cadastro`, {
    data: {
      nomeCompleto: CONTA.nome, cpf: "714.602.380-01", dataNascimento: "1986-07-22", telefone: "(11) 96666-5555",
      emailInstitucional: CONTA.email, senha: CONTA.senha, tipoInstituicao: "ETEC", unidade: "Uirapuru", municipio: "São Paulo",
      curso: "Desenvolvimento de Sistemas", turnosResponsavel: ["Manhã"], registroFuncional: "5544332",
      categoriaFuncional: "Coordenador de Curso", dataInicio: "2022-02-01", nivelAcesso: "COORDENADOR",
    },
  });
  expect(cadastro.status()).toBe(201);

  // o e-mail digitado no login ja vem preenchido na recuperacao
  await page.goto("/login");
  await page.getByLabel("E-mail institucional").fill(CONTA.email);
  await page.getByRole("link", { name: "Esqueci minha senha" }).click();
  await expect(page).toHaveURL(/\/recuperar-senha$/);
  await expect(page.getByLabel("E-mail institucional")).toHaveValue(CONTA.email);
  await print(page, "1-email");

  const pedido = respostaDa(page, "POST", "/auth/recuperar-senha");
  await page.getByRole("button", { name: "Enviar código" }).click();
  anotarRequisicao("TI-025", "Pedir o código", await pedido, 200);
  await expect(page.getByRole("heading", { name: "Confira seu e-mail" })).toBeVisible();
  const email = await esperarEmail(CONTA.email, "Código para redefinir sua senha no Didáskaros");
  const codigo = email.texto.match(/\b(\d{3}) (\d{3})\b/)!.slice(1).join("");

  // codigo errado: a tela diz quantas tentativas sobram e o banco conta a tentativa
  const errado = codigo === "000000" ? "111111" : "000000";
  const tentativa = respostaDa(page, "POST", "/auth/recuperar-senha/codigo");
  await page.getByLabel("Código de verificação").fill(errado);
  anotarRequisicao("TI-025", "Conferir um código errado", await tentativa, 400);
  await expect(page.getByText("Código incorreto. Restam 4 tentativas.")).toBeVisible();
  const pedidoNoBanco = await um<{ tentativas: number }>(
    "SELECT r.tentativas FROM recuperacao_senha r JOIN coordenador c ON c.id = r.coordenador_id WHERE c.email = ?", [CONTA.email]);
  await conferir("TI-025", "Tentativas erradas do código", "1", pedidoNoBanco.tentativas);
  await print(page, "2-codigo-errado");

  // codigo certo: confere sozinho qnd completa os 6 digitos
  const certo = respostaDa(page, "POST", "/auth/recuperar-senha/codigo");
  await page.getByLabel("Código de verificação").fill(codigo);
  anotarRequisicao("TI-025", "Conferir o código certo", await certo, 200);
  await expect(page.getByRole("heading", { name: "Crie uma nova senha" })).toBeVisible();

  await page.getByLabel("Nova senha", { exact: true }).fill(CONTA.nova);
  await page.getByLabel("Repita a nova senha").fill(CONTA.nova);
  await expect(page.getByText("As senhas são iguais")).toBeVisible();
  await print(page, "3-senha-nova");
  const troca = respostaDa(page, "POST", "/auth/recuperar-senha/nova-senha");
  await page.getByRole("button", { name: "Salvar nova senha" }).click();
  anotarRequisicao("TI-025", "Salvar a senha nova", await troca, 204);
  await expect(page.getByRole("heading", { name: "Senha alterada" })).toBeVisible();
  await print(page, "4-pronto");

  const conta = await um<{ alterada: string | null; usados: number }>(
    `SELECT c.senha_alterada_em AS alterada,
       (SELECT COUNT(*) FROM recuperacao_senha r WHERE r.coordenador_id = c.id AND r.usado_em IS NOT NULL) AS usados
     FROM coordenador c WHERE c.email = ?`, [CONTA.email]);
  expect(conta.alterada, "data da troca gravada").not.toBeNull();
  await conferir("TI-025", "Pedido de recuperação marcado como usado", "1", conta.usados);
  await esperarEmail(CONTA.email, "Sua senha do Didáskaros foi alterada");

  // volta pro login com o e-mail preenchido e entra com a senha nova
  await page.getByRole("button", { name: "Ir para o login" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText("Senha alterada. Entre com a senha nova.")).toBeVisible();
  await expect(page.getByLabel("E-mail institucional")).toHaveValue(CONTA.email);
  await print(page, "5-login");
  const login = respostaDa(page, "POST", "/auth/login");
  await entrarPelaTela(page, { email: CONTA.email, senha: CONTA.nova });
  anotarRequisicao("TI-025", "Entrar com a senha nova", await login, 200);
  await page.waitForURL("**/painel");
  await fecharAbertura(page);
  await expect(page.locator("aside.sidebar")).toContainText(CONTA.nome);
});
