import { describe, test } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { LimiteTentativas, cadastroSchema, cpfValido, emitirToken, lerSessao, loginSchema } from "./auth.js";
import { env } from "./env.js";
import { HttpError } from "./http.js";

// le o header Authorization igual o requireAuth. a parte q vai no banco (senha trocada) ta nos testes de api
const autenticar = (authorization?: string) => lerSessao(authorization);

const segundos = () => Math.floor(Date.now() / 1000);
const status401 = (msg: RegExp) => (e: unknown) => e instanceof HttpError && e.status === 401 && msg.test(e.message);

describe("Sessão com JWT (auth.ts)", () => {
  test("RF002 · token válido deixa passar e preenche a sessão", () => {
    const sessao = autenticar(`Bearer ${emitirToken({ id: 7, escola_id: 3 })}`);
    assert.equal(sessao.coordenadorId, 7);
    assert.equal(sessao.unidadeId, 3);
  });

  test("RF002 · sem token pede login (401)", () => {
    assert.throws(() => autenticar(), status401(/Faça login/));
  });

  test("RNF005 · token adulterado é recusado", () => {
    const [cab, , ass] = emitirToken({ id: 7, escola_id: 3 }).split(".");
    const outroCorpo = Buffer.from(JSON.stringify({ coordenadorId: 1, unidadeId: 1, exp: segundos() + 3600 })).toString("base64url");
    assert.throws(() => autenticar(`Bearer ${cab}.${outroCorpo}.${ass}`), status401(/Sessão expirada/));
  });

  test("RNF005 · token assinado com outra chave é recusado", () => {
    const falso = jwt.sign({ coordenadorId: 7, unidadeId: 3 }, "chave-de-outro-sistema");
    assert.throws(() => autenticar(`Bearer ${falso}`), status401(/Sessão expirada/));
  });

  test("RNF005 · token vencido é recusado", () => {
    const vencido = jwt.sign({ coordenadorId: 7, unidadeId: 3, exp: segundos() - 60 }, env.jwtSecret);
    assert.throws(() => autenticar(`Bearer ${vencido}`), status401(/Sessão expirada/));
  });

  test("RNF005 · sessão normal vale 8 horas", () => {
    const { iat, exp } = jwt.decode(emitirToken({ id: 1, escola_id: 1 })) as { iat: number; exp: number };
    assert.equal(exp - iat, 8 * 3600);
  });

  test("RF002 · \"manter conectado\" estende a sessão para 30 dias", () => {
    const { iat, exp } = jwt.decode(emitirToken({ id: 1, escola_id: 1 }, true)) as { iat: number; exp: number };
    assert.equal(exp - iat, 30 * 24 * 3600);
  });

  test("RNF007 · o token guarda só os ids do coordenador e da unidade", () => {
    const payload = jwt.decode(emitirToken({ id: 1, escola_id: 2 })) as Record<string, unknown>;
    assert.deepEqual(Object.keys(payload).sort(), ["coordenadorId", "exp", "iat", "unidadeId"]);
  });
});

const cadastroValido = {
  nomeCompleto: "Maria Aparecida Costa",
  cpf: "529.982.247-25",
  dataNascimento: "1985-04-12",
  telefone: "(11) 99999-0000",
  emailInstitucional: "maria.costa@etec.sp.gov.br",
  emailPessoal: "",
  senha: "Coord2026!",
  tipoInstituicao: "ETEC",
  unidade: "Uirapuru",
  municipio: "São Paulo",
  curso: "Desenvolvimento de Sistemas",
  turnosResponsavel: ["MANHA"],
  registroFuncional: "1234567",
  categoriaFuncional: "Professor coordenador",
  dataInicio: "2024-02-01",
  nivelAcesso: "COORDENADOR",
};
const cadastro = (mudanca: Record<string, unknown>) => cadastroSchema.safeParse({ ...cadastroValido, ...mudanca });

describe("Cadastro e login do coordenador (auth.ts)", () => {
  test("RF001 · cadastro completo é aceito e o CPF é guardado só com números", () => {
    const r = cadastroSchema.safeParse(cadastroValido);
    assert.equal(r.success, true);
    assert.equal(r.data?.cpf, "52998224725");
  });

  test("RF001 · CPF sem 11 dígitos é recusado", () => {
    const r = cadastro({ cpf: "123.456.789" });
    assert.equal(r.success, false);
    assert.equal(r.error?.issues[0].message, "CPF inválido.");
  });

  test("RNF005 · senha com menos de 8 caracteres é recusada", () => {
    const r = cadastro({ senha: "abc1234" });
    assert.equal(r.success, false);
    assert.equal(r.error?.issues[0].message, "A senha deve ter no mínimo 8 caracteres.");
  });

  test("RF001 · registro funcional precisa ter de 6 a 8 dígitos", () => {
    assert.equal(cadastro({ registroFuncional: "12345" }).success, false);
    assert.equal(cadastro({ registroFuncional: "12345A" }).success, false);
    assert.equal(cadastro({ registroFuncional: "123456" }).success, true);
  });

  test("RF001 · e-mail pessoal é opcional, mas se vier precisa ser válido", () => {
    assert.equal(cadastro({ emailPessoal: undefined }).success, true);
    assert.equal(cadastro({ emailPessoal: "maria@" }).success, false);
  });

  test("RNF005 · nível de acesso só pode ser COORDENADOR ou ADMIN", () => {
    assert.equal(cadastro({ nivelAcesso: "ADMIN" }).success, true);
    assert.equal(cadastro({ nivelAcesso: "PROFESSOR" }).success, false);
  });

  test("RF001 · precisa de pelo menos um turno sob responsabilidade", () => {
    assert.equal(cadastro({ turnosResponsavel: [] }).success, false);
  });

  test("RF001 · CPF com dígito verificador errado é recusado", () => {
    assert.equal(cpfValido("52998224725"), true);
    assert.equal(cpfValido("52998224724"), false);
    assert.equal(cpfValido("11111111111"), false, "todos os dígitos iguais");
    assert.equal(cadastro({ cpf: "529.982.247-24" }).error?.issues[0].message, "CPF inválido.");
  });

  test("RF001 · coordenador com menos de 18 anos é recusado", () => {
    const hoje = new Date();
    const dezessete = `${hoje.getFullYear() - 17}-01-01`;
    assert.equal(cadastro({ dataNascimento: dezessete }).error?.issues[0].message, "O coordenador precisa ter pelo menos 18 anos.");
  });

  test("RF001 · data de início na função não pode estar no futuro", () => {
    const ano = new Date().getFullYear() + 1;
    assert.equal(cadastro({ dataInicio: `${ano}-02-01` }).error?.issues[0].message, "A data de início não pode estar no futuro.");
  });

  test("RNF009 · nome e senha respeitam o tamanho das colunas do banco", () => {
    assert.equal(cadastro({ nomeCompleto: "A".repeat(121) }).success, false);
    assert.equal(cadastro({ senha: "a".repeat(73) }).success, false);
    assert.equal(cadastro({ telefone: "(11) 9999" }).success, false);
  });

  test("RF002 · e-mail do login vira minúsculo e sem espaços", () => {
    assert.equal(loginSchema.parse({ email: " Maria.Costa@ETEC.sp.gov.br ", senha: "x" }).email, "maria.costa@etec.sp.gov.br");
  });

  test("RF002 · login exige e-mail válido e senha", () => {
    assert.equal(loginSchema.safeParse({ email: "maria.costa@etec.sp.gov.br", senha: "x" }).success, true);
    assert.equal(loginSchema.safeParse({ email: "maria", senha: "x" }).error?.issues[0].message, "E-mail inválido.");
    assert.equal(loginSchema.safeParse({ email: "maria.costa@etec.sp.gov.br", senha: "" }).error?.issues[0].message, "Informe a senha.");
  });
});

describe("Limite de tentativas de login (auth.ts)", () => {
  const MIN = 60_000;

  test("RNF005 · bloqueia depois de 5 senhas erradas seguidas", () => {
    const limite = new LimiteTentativas(5, 15 * MIN);
    for (let i = 0; i < 4; i++) limite.falhou("ip|maria", 0);
    assert.equal(limite.espera("ip|maria", 0), 0, "com 4 erros ainda pode tentar");
    limite.falhou("ip|maria", 0);
    assert.equal(limite.espera("ip|maria", 1 * MIN), 14 * MIN);
  });

  test("RNF005 · o bloqueio acaba quando passa a janela de 15 minutos", () => {
    const limite = new LimiteTentativas(5, 15 * MIN);
    for (let i = 0; i < 5; i++) limite.falhou("ip|maria", 0);
    assert.equal(limite.espera("ip|maria", 15 * MIN), 0);
  });

  test("RNF005 · acertar a senha zera a contagem", () => {
    const limite = new LimiteTentativas(5, 15 * MIN);
    for (let i = 0; i < 4; i++) limite.falhou("ip|maria", 0);
    limite.acertou("ip|maria");
    limite.falhou("ip|maria", 0);
    assert.equal(limite.espera("ip|maria", 0), 0);
  });

  test("RNF005 · errar a senha de um e-mail não bloqueia outro", () => {
    const limite = new LimiteTentativas(5, 15 * MIN);
    for (let i = 0; i < 5; i++) limite.falhou("ip|maria", 0);
    assert.equal(limite.espera("ip|joao", 0), 0);
  });
});
