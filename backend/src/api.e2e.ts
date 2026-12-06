// testes de integracao da api (caixa-preta): sobe o servidor de verdade e faz as requisicoes http.
// pra rodar: npm run test:api
// roda no banco didaskaros_teste, recriado do zero toda vez, entao o didaskaros de verdade fica quieto.
// a chave da IA e falsa, nenhum teste gasta credito da Anthropic
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createHash } from "node:crypto";
import { codigoDoEmail, iniciarSmtpFalso } from "./smtp-falso.js";

process.env.DB_NAME = process.env.DB_NAME_TESTE ?? "didaskaros_teste";
process.env.ANTHROPIC_API_KEY = "sk-ant-chave-falsa-para-testes";
if (process.env.DB_NAME === "didaskaros") throw new Error("Os testes não podem rodar no banco de verdade.");

/* eslint-disable @typescript-eslint/no-explicit-any */
type Resposta = { status: number; json: any; texto: string };

let server: Server;
let smtp: Awaited<ReturnType<typeof iniciarSmtpFalso>>;
let base = "";
let pool: typeof import("./db.js").pool;
let env: typeof import("./env.js").env;

const tempos: { rota: string; status: number; ms: number }[] = [];

let token = ""; // coordenadora da escola de exemplo (Maria Costa)
let tokenOutraEscola = ""; // coordenador criado no teste de cadastro

async function api(metodo: string, rota: string, opts: { corpo?: unknown; bruto?: string; token?: string | null } = {}): Promise<Resposta> {
  const headers: Record<string, string> = {};
  const tk = opts.token === undefined ? token : opts.token;
  if (tk) headers.Authorization = `Bearer ${tk}`;
  let body: string | undefined;
  if (opts.bruto !== undefined || opts.corpo !== undefined) {
    headers["Content-Type"] = "application/json";
    body = opts.bruto ?? JSON.stringify(opts.corpo);
  }
  const inicio = performance.now();
  const res = await fetch(base + rota, { method: metodo, headers, body });
  const texto = await res.text();
  const ms = performance.now() - inicio;
  const rotaNormalizada = rota.replace(/\?.*/, "").replace(/\/[0-9a-f-]{36}/, "/:jobId").replace(/\/\d+/g, "/:id");
  tempos.push({ rota: `${metodo} /api${rotaNormalizada}`, status: res.status, ms });
  let json: any = null;
  try { json = texto ? JSON.parse(texto) : null; } catch { /* nao veio json */ }
  return { status: res.status, json, texto };
}

async function sql<T = any>(query: string, params: unknown[] = []): Promise<T[]> {
  const [rows] = await pool.query(query, params);
  return rows as T[];
}

async function idDe(tabela: string, coluna: string, valor: string): Promise<number> {
  const [row] = await sql<{ id: number }>(`SELECT id FROM ${tabela} WHERE ${coluna} = ?`, [valor]);
  assert.ok(row, `${tabela} "${valor}" não encontrado no banco de teste`);
  return row.id;
}

const payloadJwt = (t: string) => JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString());

before(async () => {
  // os e-mails da recuperacao de senha vao pro SMTP falso, nao pra caixa de ninguem
  smtp = await iniciarSmtpFalso();
  Object.assign(process.env, { SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtp.porta), SMTP_USER: "", SMTP_PASS: "" });
  await import("./scripts/setup-db.js"); // recria o banco de teste com a escola de exemplo
  ({ pool } = await import("./db.js"));
  ({ env } = await import("./env.js"));
  const { app } = await import("./app.js");
  server = app.listen(0);
  await new Promise<void>((ok) => server.once("listening", () => ok()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

after(async () => {
  server?.closeAllConnections();
  await new Promise((ok) => server?.close(ok));
  await pool?.end();
  await smtp?.fechar();
  if (process.env.RELATORIO_API) writeFileSync(process.env.RELATORIO_API, JSON.stringify(tempos, null, 2));
});

describe("Saúde do servidor", () => {
  test("CT01 GET /health responde que a API está no ar", async () => {
    const r = await api("GET", "/health", { token: null });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { ok: true });
  });
});

describe("Autenticação (RF002, RNF005)", () => {
  const login = (corpo: unknown) => api("POST", "/auth/login", { corpo, token: null });

  test("CT02 login com e-mail e senha corretos devolve token e dados do usuário, sem a senha", async () => {
    const r = await login({ email: "maria.costa@etec.sp.gov.br", senha: "didaskaros123" });
    assert.equal(r.status, 200);
    assert.equal(typeof r.json.token, "string");
    assert.equal(r.json.usuario.nome, "Maria Costa");
    assert.equal(r.json.usuario.unidade, "ETEC Uirapuru");
    assert.ok(!/senha/i.test(JSON.stringify(r.json.usuario)), "a resposta não pode expor a senha");
    token = r.json.token;
  });

  test("CT03 login com senha incorreta é recusado (401)", async () => {
    const r = await login({ email: "maria.costa@etec.sp.gov.br", senha: "senhaErrada" });
    assert.equal(r.status, 401);
    assert.equal(r.json.erro, "E-mail ou senha incorretos.");
  });

  test("CT04 login com e-mail não cadastrado dá a mesma mensagem (não revela quem existe)", async () => {
    const r = await login({ email: "ninguem@etec.sp.gov.br", senha: "didaskaros123" });
    assert.equal(r.status, 401);
    assert.equal(r.json.erro, "E-mail ou senha incorretos.");
  });

  test("CT05 login com e-mail mal formatado é recusado na validação (400)", async () => {
    const r = await login({ email: "maria.costa", senha: "didaskaros123" });
    assert.equal(r.status, 400);
    assert.equal(r.json.erro, "email: E-mail inválido.");
  });

  test("CT06 login sem senha é recusado na validação (400)", async () => {
    const r = await login({ email: "maria.costa@etec.sp.gov.br", senha: "" });
    assert.equal(r.status, 400);
    assert.equal(r.json.erro, "senha: Informe a senha.");
  });

  test("CT07 tentativa de injeção de SQL no login não entra no sistema", async () => {
    const noEmail = await login({ email: "' OR '1'='1", senha: "x" });
    assert.equal(noEmail.status, 400);
    const naSenha = await login({ email: "maria.costa@etec.sp.gov.br", senha: "' OR '1'='1' -- " });
    assert.equal(naSenha.status, 401);
  });

  test("CT08 'manter conectado' estende a sessão de 8 horas para 30 dias", async () => {
    const curto = payloadJwt(token);
    const longo = payloadJwt((await login({ email: "maria.costa@etec.sp.gov.br", senha: "didaskaros123", manterConectado: true })).json.token);
    assert.equal(curto.exp - curto.iat, 8 * 3600);
    assert.equal(longo.exp - longo.iat, 30 * 24 * 3600);
  });

  test("CT09 GET /auth/me devolve o usuário do token", async () => {
    const r = await api("GET", "/auth/me");
    assert.equal(r.status, 200);
    assert.equal(r.json.email, "maria.costa@etec.sp.gov.br");
    assert.equal(r.json.nivelAcesso, "COORDENADOR");
  });

  test("CT10 rota protegida sem token é bloqueada (401)", async () => {
    const r = await api("GET", "/professores", { token: null });
    assert.equal(r.status, 401);
    assert.equal(r.json.erro, "Faça login para continuar.");
  });

  test("CT11 token com assinatura adulterada é bloqueado (401)", async () => {
    const r = await api("GET", "/professores", { token: token.slice(0, -4) + "AAAA" });
    assert.equal(r.status, 401);
  });

  test("CT12 token expirado é bloqueado (401)", async () => {
    const jwt = (await import("jsonwebtoken")).default;
    const vencido = jwt.sign({ coordenadorId: 1, unidadeId: 1, exp: Math.floor(Date.now() / 1000) - 60 }, env.jwtSecret);
    const r = await api("GET", "/professores", { token: vencido });
    assert.equal(r.status, 401);
    assert.equal(r.json.erro, "Sessão expirada. Faça login novamente.");
  });

  test("CT13 token assinado com outra chave é bloqueado (401)", async () => {
    const jwt = (await import("jsonwebtoken")).default;
    const falso = jwt.sign({ coordenadorId: 1, unidadeId: 1 }, "chave-de-um-invasor");
    assert.equal((await api("GET", "/professores", { token: falso })).status, 401);
  });

  const cadastro = {
    nomeCompleto: "Coordenador de Teste",
    cpf: "390.533.447-05",
    dataNascimento: "1990-05-20",
    telefone: "(11) 98888-7777",
    emailInstitucional: "Coord.Teste@etec.sp.gov.br",
    senha: "senhaSegura123",
    tipoInstituicao: "ETEC",
    unidade: "Teste Automatizado",
    municipio: "São Paulo",
    curso: "Desenvolvimento de Sistemas",
    turnosResponsavel: ["Manhã"],
    registroFuncional: "1234567",
    categoriaFuncional: "Coordenador de Curso",
    dataInicio: "2024-02-01",
    nivelAcesso: "COORDENADOR",
  };

  test("CT14 cadastro de coordenador cria a escola e já devolve a sessão (201)", async () => {
    const r = await api("POST", "/auth/cadastro", { corpo: cadastro, token: null });
    assert.equal(r.status, 201);
    assert.equal(r.json.usuario.unidade, "ETEC Teste Automatizado");
    assert.equal(r.json.usuario.email, "coord.teste@etec.sp.gov.br", "e-mail salvo em minúsculas");
    tokenOutraEscola = r.json.token;
    const [c] = await sql("SELECT cpf FROM coordenador WHERE email = ?", ["coord.teste@etec.sp.gov.br"]);
    assert.equal(c.cpf, "39053344705", "CPF salvo só com dígitos");
  });

  test("CT15 a senha é guardada criptografada (bcrypt), nunca em texto puro", async () => {
    const [c] = await sql("SELECT senha_hash FROM coordenador WHERE email = ?", ["coord.teste@etec.sp.gov.br"]);
    assert.match(c.senha_hash, /^\$2[aby]\$10\$/);
    assert.notEqual(c.senha_hash, cadastro.senha);
    const r = await api("POST", "/auth/login", { corpo: { email: "coord.teste@etec.sp.gov.br", senha: cadastro.senha }, token: null });
    assert.equal(r.status, 200);
  });

  test("CT16 cadastro com e-mail já usado é recusado (409)", async () => {
    const r = await api("POST", "/auth/cadastro", { corpo: { ...cadastro, cpf: "11144477735" }, token: null });
    assert.equal(r.status, 409);
    assert.equal(r.json.erro, "Já existe uma conta com este e-mail institucional.");
    assert.equal(r.json.campo, "emailInstitucional");
  });

  test("CT17 cadastro com senha de menos de 8 caracteres é recusado (400)", async () => {
    const r = await api("POST", "/auth/cadastro", { corpo: { ...cadastro, emailInstitucional: "outro@etec.sp.gov.br", senha: "1234567" }, token: null });
    assert.equal(r.status, 400);
    assert.equal(r.json.erro, "senha: A senha deve ter no mínimo 8 caracteres.");
  });

  test("CT18 cadastro com CPF incompleto é recusado (400)", async () => {
    const r = await api("POST", "/auth/cadastro", { corpo: { ...cadastro, emailInstitucional: "outro@etec.sp.gov.br", cpf: "123.456" }, token: null });
    assert.equal(r.status, 400);
    assert.equal(r.json.erro, "cpf: CPF inválido.");
  });

  test("CT19 cadastro com registro funcional fora do padrão é recusado (400)", async () => {
    const r = await api("POST", "/auth/cadastro", { corpo: { ...cadastro, emailInstitucional: "outro@etec.sp.gov.br", registroFuncional: "12A" }, token: null });
    assert.equal(r.status, 400);
    assert.equal(r.json.erro, "registroFuncional: RF deve ter de 6 a 8 dígitos.");
  });
});

describe("Painel", () => {
  test("CT20 GET /painel traz os totais da escola de exemplo", async () => {
    const r = await api("GET", "/painel");
    assert.equal(r.status, 200);
    assert.deepEqual(
      { ...r.json.totais },
      { professores: 10, turmas: 4, disciplinas: 12, salas: 6, grades: 0, publicadas: 0, rascunhos: 0, conflitos: 0 },
    );
    assert.equal(r.json.professores.length, 10);
  });
});

describe("Disciplinas (RF004)", () => {
  let id = 0;

  test("CT21 lista as 12 disciplinas da escola em ordem alfabética", async () => {
    const r = await api("GET", "/disciplinas");
    assert.equal(r.status, 200);
    assert.equal(r.json.length, 12);
    const nomes = r.json.map((d: any) => d.nome);
    assert.deepEqual(nomes, [...nomes].sort((a: string, b: string) => a.localeCompare(b, "pt-BR")));
    assert.equal(typeof r.json[0].exigeLaboratorio, "boolean");
  });

  test("CT22 cadastra uma disciplina nova (201)", async () => {
    const r = await api("POST", "/disciplinas", { corpo: { nome: "Robótica", sigla: "ROB", exigeLaboratorio: true } });
    assert.equal(r.status, 201);
    id = r.json.id;
    const lista = (await api("GET", "/disciplinas")).json;
    assert.ok(lista.some((d: any) => d.id === id && d.nome === "Robótica" && d.exigeLaboratorio === true));
  });

  test("CT23 não deixa cadastrar duas disciplinas com o mesmo nome (409)", async () => {
    const r = await api("POST", "/disciplinas", { corpo: { nome: "Robótica", sigla: "ROB2", exigeLaboratorio: false } });
    assert.equal(r.status, 409);
  });

  test("CT24 recusa dados inválidos: sigla longa demais e campo obrigatório faltando (400)", async () => {
    const longa = await api("POST", "/disciplinas", { corpo: { nome: "Teste", sigla: "SIGLAMUITOLONGA", exigeLaboratorio: false } });
    assert.equal(longa.status, 400);
    assert.match(longa.json.erro, /^sigla:/);
    const semCampo = await api("POST", "/disciplinas", { corpo: { nome: "Teste", sigla: "TS" } });
    assert.equal(semCampo.status, 400);
    assert.match(semCampo.json.erro, /^exigeLaboratorio:/);
  });

  test("CT25 edita uma disciplina (200)", async () => {
    const r = await api("PUT", `/disciplinas/${id}`, { corpo: { nome: "Robótica Educacional", sigla: "ROBE", exigeLaboratorio: false } });
    assert.equal(r.status, 200);
    const d = (await api("GET", "/disciplinas")).json.find((x: any) => x.id === id);
    assert.deepEqual(d, { id, nome: "Robótica Educacional", sigla: "ROBE", exigeLaboratorio: false });
  });

  test("CT26 editar disciplina inexistente dá 404", async () => {
    const r = await api("PUT", "/disciplinas/999999", { corpo: { nome: "Nada", sigla: "N", exigeLaboratorio: false } });
    assert.equal(r.status, 404);
    assert.equal(r.json.erro, "Registro não encontrado.");
  });

  test("CT27 id que não é número na URL dá 400", async () => {
    assert.equal((await api("DELETE", "/disciplinas/abc")).status, 400);
  });

  test("CT28 exclui a disciplina (204) e excluir de novo dá 404", async () => {
    assert.equal((await api("DELETE", `/disciplinas/${id}`)).status, 204);
    assert.equal((await api("DELETE", `/disciplinas/${id}`)).status, 404);
  });

  test("CT29 texto com comando SQL é salvo como texto comum (proteção contra injeção)", async () => {
    const nome = "Teste'); DROP TABLE disciplina; --";
    const r = await api("POST", "/disciplinas", { corpo: { nome, sigla: "SQL", exigeLaboratorio: false } });
    assert.equal(r.status, 201);
    const lista = (await api("GET", "/disciplinas")).json;
    assert.ok(lista.some((d: any) => d.nome === nome), "o nome volta exatamente como foi enviado");
    assert.equal(lista.length, 13, "a tabela continua inteira");
    await api("DELETE", `/disciplinas/${r.json.id}`);
  });
});

describe("Salas e laboratórios (RF006)", () => {
  let id = 0;

  test("CT30 cadastra um laboratório (201)", async () => {
    const r = await api("POST", "/salas", { corpo: { nome: "Lab. Robótica", tipo: "LABORATORIO", capacidade: 30 } });
    assert.equal(r.status, 201);
    id = r.json.id;
    assert.equal((await api("GET", "/salas")).json.length, 7);
  });

  test("CT31 recusa tipo de sala desconhecido e capacidade zero, negativa ou quebrada (400)", async () => {
    for (const corpo of [
      { nome: "Auditório", tipo: "AUDITORIO", capacidade: 100 },
      { nome: "Sala X", tipo: "SALA", capacidade: 0 },
      { nome: "Sala X", tipo: "SALA", capacidade: -5 },
      { nome: "Sala X", tipo: "SALA", capacidade: 10.5 },
    ]) {
      assert.equal((await api("POST", "/salas", { corpo })).status, 400, JSON.stringify(corpo));
    }
  });

  test("CT32 edita (200) e exclui (204) a sala", async () => {
    const r = await api("PUT", `/salas/${id}`, { corpo: { nome: "Lab. Robótica", tipo: "LABORATORIO", capacidade: 35 } });
    assert.equal(r.status, 200);
    assert.equal((await api("GET", "/salas")).json.find((s: any) => s.id === id).capacidade, 35);
    assert.equal((await api("DELETE", `/salas/${id}`)).status, 204);
  });
});

describe("Professores, disponibilidade e restrições (RF003, RF007)", () => {
  let id = 0;
  let mat = 0;
  let fis = 0;
  const base = () => ({
    nome: "Professor de Teste",
    email: "Prof.Teste@etec.sp.gov.br",
    telefone: "(11) 97777-6666",
    pontuacaoCps: 77.5,
    contrato: "DETERMINADO",
    disciplinaIds: [mat, fis],
    indisponibilidades: [{ turno: "MANHA", dia: 0, ordem: 0 }],
    preferencias: [
      { turno: "MANHA", dia: 2, ordem: 1, tipo: "PREFERE" },
      { turno: "MANHA", dia: 0, ordem: 0, tipo: "PREFERE" }, // mesmo horário da indisponibilidade
    ],
    compromissosExternos: [{ dia: 4, inicio: "19:00", fim: "22:30", descricao: "aulas em outra unidade" }],
  });

  test("CT33 cadastra professor com habilitações, indisponibilidade, preferências e compromisso externo (201)", async () => {
    mat = await idDe("disciplina", "sigla", "MAT");
    fis = await idDe("disciplina", "sigla", "FIS");
    const r = await api("POST", "/professores", { corpo: base() });
    assert.equal(r.status, 201);
    id = r.json.id;
    const p = (await api("GET", "/professores")).json.find((x: any) => x.id === id);
    assert.equal(p.email, "prof.teste@etec.sp.gov.br");
    assert.equal(p.contrato, "DETERMINADO");
    assert.equal(p.pontuacaoCps, 77.5);
    assert.deepEqual([...p.disciplinaIds].sort(), [mat, fis].sort());
    assert.deepEqual(p.indisponibilidades, [{ turno: "MANHA", dia: 0, ordem: 0 }]);
    assert.deepEqual(p.compromissosExternos, [{ dia: 4, inicio: "19:00", fim: "22:30", descricao: "aulas em outra unidade" }]);
  });

  test("CT34 preferência em horário indisponível é descartada (a indisponibilidade vence)", async () => {
    const p = (await api("GET", "/professores")).json.find((x: any) => x.id === id);
    assert.deepEqual(p.preferencias, [{ turno: "MANHA", dia: 2, ordem: 1, tipo: "PREFERE" }]);
  });

  test("CT35 compromisso que termina antes de começar é recusado (400)", async () => {
    const corpo = { ...base(), email: "x1@etec.sp.gov.br", compromissosExternos: [{ dia: 1, inicio: "15:00", fim: "13:00" }] };
    const r = await api("POST", "/professores", { corpo });
    assert.equal(r.status, 400);
    assert.equal(r.json.erro, "compromissosExternos.0: O compromisso precisa terminar depois de começar.");
  });

  test("CT36 hora em formato inválido é recusada (400)", async () => {
    const corpo = { ...base(), email: "x2@etec.sp.gov.br", compromissosExternos: [{ dia: 1, inicio: "25:00", fim: "26:00" }] };
    const r = await api("POST", "/professores", { corpo });
    assert.equal(r.status, 400);
    assert.match(r.json.erro, /Hora inválida \(use HH:MM\)\./);
  });

  test("CT37 disciplina inexistente é recusada e nada fica salvo pela metade (transação)", async () => {
    const antes = (await api("GET", "/professores")).json.length;
    const r = await api("POST", "/professores", { corpo: { ...base(), email: "x3@etec.sp.gov.br", disciplinaIds: [999999] } });
    assert.equal(r.status, 400);
    assert.equal(r.json.erro, "Há disciplinas inválidas na requisição.");
    assert.equal((await api("GET", "/professores")).json.length, antes);
  });

  test("CT38 dois professores com o mesmo e-mail na escola são recusados (409)", async () => {
    assert.equal((await api("POST", "/professores", { corpo: base() })).status, 409);
  });

  test("CT39 horário fora da semana letiva (sábado) é recusado (400)", async () => {
    const corpo = { ...base(), email: "x4@etec.sp.gov.br", indisponibilidades: [{ turno: "MANHA", dia: 5, ordem: 0 }] };
    assert.equal((await api("POST", "/professores", { corpo })).status, 400);
  });

  test("CT40 editar substitui todos os vínculos (200); professor inexistente dá 404", async () => {
    const r = await api("PUT", `/professores/${id}`, { corpo: { ...base(), disciplinaIds: [mat], indisponibilidades: [], preferencias: [], compromissosExternos: [] } });
    assert.equal(r.status, 200);
    const p = (await api("GET", "/professores")).json.find((x: any) => x.id === id);
    assert.deepEqual(p.disciplinaIds, [mat]);
    assert.deepEqual([p.indisponibilidades, p.preferencias, p.compromissosExternos], [[], [], []]);
    assert.equal((await api("PUT", "/professores/999999", { corpo: base() })).status, 404);
  });

  test("CT41 excluir o professor (204) apaga também as habilitações dele", async () => {
    assert.equal((await api("DELETE", `/professores/${id}`)).status, 204);
    const [{ n }] = await sql("SELECT COUNT(*) AS n FROM habilitacao WHERE professor_id = ?", [id]);
    assert.equal(n, 0);
  });
});

describe("Turmas e carga horária (RF005)", () => {
  let id = 0;
  let mat = 0;
  let pw = 0;
  let lucas = 0;

  test("CT42 cadastra turma com carga horária; código vira maiúsculo e o curso novo é criado (201)", async () => {
    mat = await idDe("disciplina", "sigla", "MAT");
    pw = await idDe("disciplina", "sigla", "PW");
    lucas = await idDe("professor", "nome", "Lucas Ramos");
    const r = await api("POST", "/turmas", {
      corpo: {
        codigo: "9teste", curso: "Curso de Teste Automatizado", turno: "TARDE", qtdAlunos: 32,
        cargas: [{ disciplinaId: mat, aulasSemanais: 4, professorId: null }, { disciplinaId: pw, aulasSemanais: 2, professorId: lucas }],
      },
    });
    assert.equal(r.status, 201);
    id = r.json.id;
    const t = (await api("GET", "/turmas")).json.find((x: any) => x.id === id);
    assert.equal(t.codigo, "9TESTE");
    assert.equal(t.curso, "Curso de Teste Automatizado");
    assert.equal(t.cargas.length, 2);
    assert.ok(t.cargas.some((c: any) => c.disciplinaId === pw && c.professorId === lucas && c.aulasSemanais === 2));
  });

  test("CT43 carga semanal de 0 ou mais de 20 aulas é recusada (400)", async () => {
    for (const aulasSemanais of [0, 21]) {
      const corpo = { codigo: "9X", curso: "Teste", turno: "TARDE", qtdAlunos: 30, cargas: [{ disciplinaId: mat, aulasSemanais, professorId: null }] };
      assert.equal((await api("POST", "/turmas", { corpo })).status, 400);
    }
  });

  test("CT44 turno inexistente é recusado (400)", async () => {
    const r = await api("POST", "/turmas", { corpo: { codigo: "9X", curso: "Teste", turno: "MADRUGADA", qtdAlunos: 30 } });
    assert.equal(r.status, 400);
    assert.match(r.json.erro, /^turno:/);
  });

  test("CT45 professor inexistente na carga horária é recusado (400)", async () => {
    const corpo = { codigo: "9X", curso: "Teste", turno: "TARDE", qtdAlunos: 30, cargas: [{ disciplinaId: mat, aulasSemanais: 2, professorId: 999999 }] };
    const r = await api("POST", "/turmas", { corpo });
    assert.equal(r.status, 400);
    assert.equal(r.json.erro, "Há professores inválidos na requisição.");
  });

  test("CT46 código de turma repetido na escola é recusado (409)", async () => {
    const r = await api("POST", "/turmas", { corpo: { codigo: "1ds", curso: "Desenvolvimento de Sistemas", turno: "MANHA", qtdAlunos: 30 } });
    assert.equal(r.status, 409);
  });

  test("CT47 edita a turma (200) e, ao excluir (204), a carga horária vai junto", async () => {
    const r = await api("PUT", `/turmas/${id}`, { corpo: { codigo: "9TESTE", curso: "Curso de Teste Automatizado", turno: "TARDE", qtdAlunos: 28, cargas: [] } });
    assert.equal(r.status, 200);
    assert.equal((await api("GET", "/turmas")).json.find((x: any) => x.id === id).qtdAlunos, 28);
    assert.equal((await api("DELETE", `/turmas/${id}`)).status, 204);
    const [{ n }] = await sql("SELECT COUNT(*) AS n FROM turma_disciplina_professor WHERE turma_id = ?", [id]);
    assert.equal(n, 0);
    assert.equal((await api("PUT", "/turmas/999999", { corpo: { codigo: "X", curso: "Teste", turno: "TARDE", qtdAlunos: 1 } })).status, 404);
  });
});

describe("Alunos e matrícula nas turmas (RF001)", () => {
  let id = 0;
  let t1 = 0;
  let t2 = 0;
  before(async () => {
    t1 = await idDe("turma", "codigo", "1DS");
    t2 = await idDe("turma", "codigo", "2INFO");
  });

  test("CT89 cadastra aluno em duas turmas (201): o CPF fica só com números e as turmas vão pra turma_aluno", async () => {
    const r = await api("POST", "/alunos", { corpo: { rm: "24077", cpf: "284.715.903-79", nome: "Bruna Teixeira", email: "Bruna.Teixeira@etec.sp.gov.br", turmaIds: [t1, t2] } });
    assert.equal(r.status, 201);
    id = r.json.id;
    const [a] = await sql("SELECT cpf, email FROM aluno WHERE id = ?", [id]);
    assert.equal(a.cpf, "28471590379");
    assert.equal(a.email, "bruna.teixeira@etec.sp.gov.br");
    const turmas = await sql("SELECT turma_id FROM turma_aluno WHERE aluno_id = ? ORDER BY turma_id", [id]);
    assert.deepEqual(turmas.map((x: any) => x.turma_id), [t1, t2].sort((a, b) => a - b));
    const lista = (await api("GET", "/alunos")).json;
    assert.deepEqual(lista.find((x: any) => x.id === id).turmaIds.sort(), [t1, t2].sort());
  });

  test("CT90 RM com letra, CPF com dígito errado e e-mail inválido são recusados (400)", async () => {
    const base = { rm: "24078", cpf: "61302748580", nome: "Caio Prado", email: "caio.prado@etec.sp.gov.br", turmaIds: [] };
    assert.equal((await api("POST", "/alunos", { corpo: { ...base, rm: "24A78" } })).status, 400);
    assert.equal((await api("POST", "/alunos", { corpo: { ...base, rm: "240780" } })).status, 400);
    assert.equal((await api("POST", "/alunos", { corpo: { ...base, cpf: "61302748581" } })).status, 400);
    assert.equal((await api("POST", "/alunos", { corpo: { ...base, email: "caio" } })).status, 400);
    const [{ n }] = await sql("SELECT COUNT(*) AS n FROM aluno WHERE rm IN ('24A78', '240780', '24078')");
    assert.equal(n, 0);
  });

  test("CT91 RM ou CPF já cadastrado é recusado (409) com o motivo", async () => {
    const rm = await api("POST", "/alunos", { corpo: { rm: "24077", cpf: "61302748580", nome: "Outro Aluno", email: "outro.aluno@etec.sp.gov.br" } });
    assert.equal(rm.status, 409);
    assert.equal(rm.json.erro, "Já existe um aluno com esse RM nesta unidade.");
    const cpf = await api("POST", "/alunos", { corpo: { rm: "24079", cpf: "28471590379", nome: "Outro Aluno", email: "outro.aluno@etec.sp.gov.br" } });
    assert.equal(cpf.status, 409);
    assert.equal(cpf.json.erro, "Já existe um aluno com esse CPF.");
  });

  test("CT92 turma que não existe na escola é recusada (400) e nada é gravado", async () => {
    const r = await api("POST", "/alunos", { corpo: { rm: "24080", cpf: "47031825644", nome: "Davi Lopes", email: "davi.lopes@etec.sp.gov.br", turmaIds: [999999] } });
    assert.equal(r.status, 400);
    assert.equal(r.json.erro, "Há turmas inválidas na requisição.");
    const [{ n }] = await sql("SELECT COUNT(*) AS n FROM aluno WHERE rm = '24080'");
    assert.equal(n, 0);
  });

  test("CT93 troca as turmas do aluno (200) e, ao excluir (204), as matrículas vão junto", async () => {
    const r = await api("PUT", `/alunos/${id}`, { corpo: { rm: "24077", cpf: "28471590379", nome: "Bruna Teixeira", email: "bruna.teixeira@etec.sp.gov.br", turmaIds: [t2] } });
    assert.equal(r.status, 200);
    assert.deepEqual((await sql("SELECT turma_id FROM turma_aluno WHERE aluno_id = ?", [id])).map((x: any) => x.turma_id), [t2]);
    assert.equal((await api("DELETE", `/alunos/${id}`)).status, 204);
    const [{ n }] = await sql("SELECT COUNT(*) AS n FROM turma_aluno WHERE aluno_id = ?", [id]);
    assert.equal(n, 0);
    assert.equal((await api("DELETE", `/alunos/${id}`)).status, 404);
  });
});

describe("Geração automática da grade (RF008)", () => {
  test("CT48 diagnóstico do turno da manhã não aponta impedimentos; turno vazio aponta", async () => {
    const manha = await api("GET", "/grades/diagnostico?turno=MANHA&aulasPorDia=5");
    assert.equal(manha.status, 200);
    assert.deepEqual(manha.json.problemas, []);
    assert.ok(Array.isArray(manha.json.avisos));
    const tarde = await api("GET", "/grades/diagnostico?turno=TARDE");
    assert.ok(tarde.json.problemas.includes("Não há turmas cadastradas neste turno."));
  });

  test("CT49 diagnóstico com turno inválido dá 400", async () => {
    assert.equal((await api("GET", "/grades/diagnostico?turno=SABADO")).status, 400);
  });

  test("CT50 pedido de geração com parâmetros inválidos é recusado (400)", async () => {
    for (const corpo of [
      { turno: "MANHA", ano: 2026, semestre: 3, aulasPorDia: 5 },
      { turno: "MANHA", ano: 2026, semestre: 1, aulasPorDia: 9 },
      { turno: "MANHA", ano: 1999, semestre: 1, aulasPorDia: 5 },
    ]) {
      assert.equal((await api("POST", "/grades/gerar", { corpo })).status, 400, JSON.stringify(corpo));
    }
  });

  test("CT51 sem a chave da IA configurada, a geração avisa o que falta (503)", async () => {
    const chave = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    try {
      const r = await api("POST", "/grades/gerar", { corpo: { turno: "MANHA", ano: 2026, semestre: 2, aulasPorDia: 5 } });
      assert.equal(r.status, 503);
      assert.match(r.json.erro, /ANTHROPIC_API_KEY/);
    } finally {
      process.env.ANTHROPIC_API_KEY = chave;
    }
  });

  test("CT52 turno sem turmas não chega a chamar a IA: devolve os impedimentos (422)", async () => {
    const r = await api("POST", "/grades/gerar", { corpo: { turno: "TARDE", ano: 2026, semestre: 2, aulasPorDia: 5 } });
    assert.equal(r.status, 422);
    assert.ok(r.json.problemas.includes("Não há turmas cadastradas neste turno."));
  });

  test("CT53 geração roda em segundo plano: responde 202 na hora e o andamento é consultado pelo job", async () => {
    const r = await api("POST", "/grades/gerar", { corpo: { turno: "MANHA", ano: 2026, semestre: 2, aulasPorDia: 5 } });
    assert.equal(r.status, 202);
    assert.match(r.json.jobId, /^[0-9a-f-]{36}$/);
    // com a chave falsa a IA recusa a conexao: o job tem q terminar em "erro" sem derrubar o servidor
    let job: any;
    for (let i = 0; i < 120; i++) {
      job = (await api("GET", `/grades/jobs/${r.json.jobId}`)).json;
      if (job.status !== "executando") break;
      await new Promise((ok) => setTimeout(ok, 500));
    }
    assert.equal(job.status, "erro");
    assert.equal(typeof job.erro, "string");
    assert.equal((await sql("SELECT id FROM grade")).length, 0, "nenhuma grade é salva quando a IA falha");
    assert.equal((await api("GET", "/health")).status, 200, "o servidor continua no ar");
  });

  test("CT54 consultar job inexistente dá 404", async () => {
    assert.equal((await api("GET", "/grades/jobs/00000000-0000-0000-0000-000000000000")).status, 404);
  });
});

// pra testar consulta, publicacao e validacao sem depender da IA, o teste grava direto no banco
// tres grades do jeito q a IA gravaria: A e B sem conflito, C com um conflito
describe("Consulta, validação e publicação da grade (RF010, RF012, RF017)", () => {
  const g = { A: 0, B: 0, C: 0 };
  let mat = 0;

  before(async () => {
    const escola = await idDe("escola", "nome", "Uirapuru");
    const turma = await idDe("turma", "codigo", "1DS");
    mat = await idDe("disciplina", "sigla", "MAT");
    const por = await idDe("disciplina", "sigla", "POR");
    const joao = await idDe("professor", "nome", "João Silva");
    const maria = await idDe("professor", "nome", "Maria Santos");
    const sala = await idDe("sala", "nome", "Sala 101");
    const conflito = JSON.stringify([{ regra: "conflito-professor", mensagem: "João Silva em duas turmas ao mesmo tempo." }]);
    for (const [nome, violacoes] of [["A", "[]"], ["B", "[]"], ["C", conflito]] as const) {
      const [r]: any = await pool.query(
        `INSERT INTO grade (escola_id, turno, ano, semestre, aulas_por_dia, restricoes, violacoes, modelo, tentativas, criado_por)
         VALUES (?, 'MANHA', 2026, 2, 5, '[]', ?, 'teste', 1, 1)`, [escola, violacoes],
      );
      g[nome] = r.insertId;
      await pool.query("INSERT INTO grade_aula (grade_id, turma_id, disciplina_id, professor_id, sala_id, dia, ordem) VALUES ?", [[
        [r.insertId, turma, mat, joao, sala, 1, 0],
        [r.insertId, turma, por, maria, sala, 1, 1],
      ]]);
    }
  });

  test("CT55 lista as grades da escola com total de aulas e de conflitos", async () => {
    const r = await api("GET", "/grades");
    assert.equal(r.status, 200);
    assert.equal(r.json.length, 3);
    const c = r.json.find((x: any) => x.id === g.C);
    assert.equal(c.conflitos, 1);
    assert.equal(c.totalAulas, 2);
    assert.equal(c.status, "RASCUNHO");
  });

  test("CT56 detalhe da grade traz aulas, horários, nomes de turmas/professores/salas e métricas", async () => {
    const r = await api("GET", `/grades/${g.A}`);
    assert.equal(r.status, 200);
    assert.equal(r.json.aulas.length, 2);
    assert.equal(r.json.horarios.length, 5);
    assert.equal(r.json.intervalos.length, 5);
    assert.match(r.json.intervalos[0].inicio, /^\d\d:\d\d$/);
    assert.deepEqual(r.json.turmas.map((t: any) => t.codigo), ["1DS"]);
    assert.deepEqual(r.json.professores.map((p: any) => p.nome), ["João Silva", "Maria Santos"]);
    assert.deepEqual(r.json.salas.map((s: any) => s.nome), ["Sala 101"]);
    assert.ok(r.json.metricas && typeof r.json.metricas === "object");
  });

  test("CT57 grade inexistente dá 404", async () => {
    assert.equal((await api("GET", "/grades/999999")).status, 404);
  });

  test("CT58 publica uma grade sem conflitos (rascunho → publicada)", async () => {
    const r = await api("PATCH", `/grades/${g.A}/status`, { corpo: { status: "PUBLICADA" } });
    assert.equal(r.status, 200);
    const [row] = await sql("SELECT status FROM grade WHERE id = ?", [g.A]);
    assert.equal(row.status, "PUBLICADA");
  });

  test("CT59 publicar outra grade do mesmo turno e semestre arquiva a anterior", async () => {
    assert.equal((await api("PATCH", `/grades/${g.B}/status`, { corpo: { status: "PUBLICADA" } })).status, 200);
    const linhas = await sql("SELECT id, status FROM grade WHERE id IN (?) ORDER BY id", [[g.A, g.B]]);
    assert.deepEqual(linhas.map((l) => l.status), ["ARQUIVADA", "PUBLICADA"]);
  });

  test("CT60 grade com conflitos não pode ser publicada (409)", async () => {
    const r = await api("PATCH", `/grades/${g.C}/status`, { corpo: { status: "PUBLICADA" } });
    assert.equal(r.status, 409);
    assert.equal(r.json.erro, "Grade com conflitos não pode ser publicada. Gere novamente.");
  });

  test("CT61 status desconhecido é recusado (400)", async () => {
    assert.equal((await api("PATCH", `/grades/${g.C}/status`, { corpo: { status: "APROVADA" } })).status, 400);
  });

  test("CT62 revalidar a grade com o validador detecta a carga horária incompleta e grava os conflitos", async () => {
    const r = await api("POST", `/grades/${g.A}/validar`);
    assert.equal(r.status, 200);
    assert.ok(r.json.violacoes.some((v: any) => v.regra === "carga"));
    const [row] = await sql("SELECT JSON_LENGTH(violacoes) AS n FROM grade WHERE id = ?", [g.A]);
    assert.equal(row.n, r.json.violacoes.length);
  });

  test("CT63 o painel reflete as grades publicadas, os rascunhos e os conflitos", async () => {
    const t = (await api("GET", "/painel")).json.totais;
    assert.deepEqual([t.grades, t.publicadas, t.rascunhos, t.conflitos], [3, 1, 1, 1]);
  });

  test("CT64 não deixa excluir disciplina que está numa grade gerada (409)", async () => {
    const r = await api("DELETE", `/disciplinas/${mat}`);
    assert.equal(r.status, 409);
    assert.match(r.json.erro, /em uso/);
  });

  test("CT65 pedido de ajuste pela IA valida a mensagem (400) e a grade (404)", async () => {
    assert.equal((await api("POST", `/grades/${g.C}/ajustar`, { corpo: { mensagem: "" } })).status, 400);
    assert.equal((await api("POST", "/grades/999999/ajustar", { corpo: { mensagem: "Tire as aulas de sexta." } })).status, 404);
  });

  test("CT66 exclui a grade (204) e as aulas dela vão junto", async () => {
    assert.equal((await api("DELETE", `/grades/${g.C}`)).status, 204);
    const [{ n }] = await sql("SELECT COUNT(*) AS n FROM grade_aula WHERE grade_id = ?", [g.C]);
    assert.equal(n, 0);
    assert.equal((await api("DELETE", `/grades/${g.C}`)).status, 404);
  });
});

describe("App do professor: login, grade e disponibilidade (RF019, RF020)", () => {
  // o app chama /api/app sem o token do coordenador (o login dele e no backend do app)
  const app = (metodo: string, rota: string, corpo?: unknown) => api(metodo, `/app${rota}`, { corpo, token: null });
  // terca, 08:00: o joao ja tem a grade B publicada com MAT na 1a aula de terca
  const TERCA_8H = "agora=2026-12-08T08:00";
  let joao = 0;
  let prof = 0;
  const corpo = (extra: object = {}) => ({ nome: "Professora do App", email: "prof.app@etec.sp.gov.br", rm: "2001", senha: "segredo1", ...extra });

  before(async () => {
    joao = await idDe("professor", "nome", "João Silva");
  });

  test("CT94 cadastra professor com RM e senha do app: no banco a senha fica só como hash e a API nunca devolve ela", async () => {
    const r = await api("POST", "/professores", { corpo: corpo() });
    assert.equal(r.status, 201);
    prof = r.json.id;
    assert.equal(r.json.temSenha, true);
    assert.ok(!("senha" in r.json), "a resposta não pode ter a senha");
    const [p] = await sql("SELECT cod_professor, senha_hash FROM professor WHERE id = ?", [prof]);
    assert.equal(p.cod_professor, "2001");
    assert.match(p.senha_hash, /^\$2[aby]\$10\$/);
    const lista = (await api("GET", "/professores")).json.find((x: any) => x.id === prof);
    assert.deepEqual([lista.rm, lista.temSenha], ["2001", true]);
    assert.ok(!/senha_hash|segredo1/.test(JSON.stringify(lista)));
  });

  test("CT95 editar com a senha em branco mantém a senha; com senha nova troca o hash", async () => {
    const [antes] = await sql("SELECT senha_hash FROM professor WHERE id = ?", [prof]);
    assert.equal((await api("PUT", `/professores/${prof}`, { corpo: corpo({ senha: "" }) })).status, 200);
    const [igual] = await sql("SELECT senha_hash FROM professor WHERE id = ?", [prof]);
    assert.equal(igual.senha_hash, antes.senha_hash);
    assert.equal((await api("PUT", `/professores/${prof}`, { corpo: corpo({ senha: "outra123" }) })).status, 200);
    const [nova] = await sql("SELECT senha_hash FROM professor WHERE id = ?", [prof]);
    assert.notEqual(nova.senha_hash, antes.senha_hash);
  });

  test("CT96 RM com letra ou senha curta é recusado (400); RM repetido na escola dá 409", async () => {
    const letra = await api("POST", "/professores", { corpo: corpo({ email: "x5@etec.sp.gov.br", rm: "20A1" }) });
    assert.equal(letra.status, 400);
    assert.equal(letra.json.erro, "rm: O RM tem só números.");
    const curta = await api("POST", "/professores", { corpo: corpo({ email: "x6@etec.sp.gov.br", rm: "2002", senha: "123" }) });
    assert.equal(curta.status, 400);
    assert.equal(curta.json.erro, "senha: A senha do app precisa ter pelo menos 6 caracteres.");
    const repetido = await api("POST", "/professores", { corpo: corpo({ email: "x7@etec.sp.gov.br", rm: "1001" }) });
    assert.equal(repetido.status, 409);
    assert.equal(repetido.json.erro, "Já existe um professor com esse RM nesta unidade.");
  });

  test("CT97 tela inicial do app traz as aulas de hoje da grade publicada, a carga e os horários livres", async () => {
    const r = await app("GET", `/professores/${joao}/inicio?${TERCA_8H}`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.professor, { id: joao, nome: "João Silva" });
    assert.equal(r.json.hoje, "Terça");
    assert.equal(r.json.aulasDoDia.length, 1);
    const aula = r.json.aulasDoDia[0];
    assert.deepEqual([aula.materia, aula.inicio, aula.fim, aula.turma, aula.sala, aula.passada], ["Matemática", "7:30", "8:20", "1DS", "Sala 101", false]);
    assert.match(aula.cor, /^#[0-9a-f]{6}$/);
    assert.deepEqual([r.json.cargaCumprida, r.json.cargaSemanal], [0, 1]);
    assert.deepEqual(r.json.quantidadeAulas.map((d: any) => d.total), [0, 1, 0, 0, 0]);
    // grade da manha com 5 aulas por dia: terca tem uma ocupada
    assert.deepEqual(r.json.horariosLivres.map((d: any) => d.horarios.length), [5, 4, 5, 5, 5]);
    assert.ok(!r.json.horariosLivres[1].horarios.includes("7:30"));
  });

  test("CT98 depois do horário da aula ela aparece como passada e conta na carga cumprida", async () => {
    const r = await app("GET", `/professores/${joao}/inicio?agora=2026-12-08T09:00`);
    assert.equal(r.json.aulasDoDia[0].passada, true);
    assert.equal(r.json.cargaCumprida, 1);
  });

  test("CT99 aba Grade do app traz a semana do professor dia a dia, só com a grade publicada", async () => {
    const r = await app("GET", `/professores/${joao}/grade`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.dias.map((d: any) => d.curto), ["Seg", "Ter", "Qua", "Qui", "Sex"]);
    assert.deepEqual(r.json.dias.map((d: any) => d.aulas.length), [0, 1, 0, 0, 0]);
    const [aula] = r.json.dias[1].aulas;
    assert.deepEqual([aula.turno, aula.ordem, aula.sigla, aula.turma, aula.sala], ["MANHA", 0, "MAT", "1DS", "Sala 101"]);
  });

  test("CT100 professor sem grade publicada recebe tudo vazio; inexistente dá 404 e id inválido dá 400", async () => {
    const r = await app("GET", `/professores/${prof}/inicio?${TERCA_8H}`);
    assert.equal(r.status, 200);
    assert.deepEqual([r.json.aulasDoDia, r.json.cargaSemanal], [[], 0]);
    assert.equal((await app("GET", "/professores/999999/grade")).status, 404);
    assert.equal((await app("GET", "/professores/abc/inicio")).status, 400);
  });

  test("CT101 disponibilidade no app é o contrário da indisponibilidade guardada no banco", async () => {
    const lucas = await idDe("professor", "nome", "Lucas Ramos"); // indisponivel na quarta de manha (seed)
    const r = await app("GET", `/professores/${lucas}/disponibilidade`);
    assert.equal(r.status, 200);
    assert.equal(r.json.indisponiveis.length, 5);
    assert.ok(r.json.indisponiveis.every((s: any) => s.turno === "MANHA" && s.dia === 2));
    assert.equal(r.json.disponiveis.length, 3 * 5 * 6 - 5);
    assert.deepEqual(r.json.horarios.MANHA[0], { ordem: 0, inicio: "7:30", fim: "8:20" });
  });

  test("CT102 professor muda a disponibilidade no app e o web já lê a mudança no cadastro dele", async () => {
    // so a segunda de manha livre: o resto da semana vira indisponivel
    const livres = [0, 1, 2, 3, 4, 5].map((ordem) => ({ turno: "MANHA", dia: 0, ordem }));
    const r = await app("PUT", `/professores/${prof}/disponibilidade`, { disponiveis: livres });
    assert.equal(r.status, 200);
    assert.equal(r.json.indisponiveis.length, 3 * 5 * 6 - 6);
    const [{ n }] = await sql("SELECT COUNT(*) AS n FROM indisponibilidade WHERE professor_id = ?", [prof]);
    assert.equal(n, 84);
    const noWeb = (await api("GET", "/professores")).json.find((x: any) => x.id === prof);
    assert.equal(noWeb.indisponibilidades.length, 84);
    assert.ok(!noWeb.indisponibilidades.some((s: any) => s.turno === "MANHA" && s.dia === 0));
  });

  test("CT103 preferência num horário que ficou indisponível pelo app é apagada", async () => {
    const maria = await idDe("professor", "nome", "Maria Santos"); // prefere terca e quinta de manha (seed)
    const r = await app("PUT", `/professores/${maria}/disponibilidade`, { indisponiveis: [{ turno: "MANHA", dia: 1, ordem: 0 }] });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.indisponiveis, [{ turno: "MANHA", dia: 1, ordem: 0 }]);
    assert.equal(r.json.preferencias.length, 9);
    assert.ok(!r.json.preferencias.some((p: any) => p.dia === 1 && p.ordem === 0));
  });

  test("CT104 o app pode mandar as próprias marcações da tela Informações (selecoes) e recebe elas de volta", async () => {
    // segunda de manha, 1a e 2a aula
    const r = await app("PUT", `/professores/${prof}/disponibilidade`, { selecoes: ["segunda", "manhaS", "Is", "IIs", "Terça"] });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.disponiveis, [{ turno: "MANHA", dia: 0, ordem: 0 }, { turno: "MANHA", dia: 0, ordem: 1 }]);
    assert.deepEqual([...r.json.selecoes].sort(), ["Is", "IIs", "manhaS", "segunda"].sort());
    const [{ n }] = await sql("SELECT COUNT(*) AS n FROM indisponibilidade WHERE professor_id = ?", [prof]);
    assert.equal(n, 3 * 5 * 6 - 2);
  });

  test("CT105 horário fora da semana, turno desconhecido ou corpo misturado é recusado (400) e nada muda", async () => {
    const antes = (await app("GET", `/professores/${prof}/disponibilidade`)).json.indisponiveis;
    for (const corpoRuim of [
      { disponiveis: [{ turno: "MANHA", dia: 5, ordem: 0 }] },
      { disponiveis: [{ turno: "MADRUGADA", dia: 0, ordem: 0 }] },
      { disponiveis: [], indisponiveis: [] },
      {},
    ]) {
      assert.equal((await app("PUT", `/professores/${prof}/disponibilidade`, corpoRuim)).status, 400, JSON.stringify(corpoRuim));
    }
    assert.deepEqual((await app("GET", `/professores/${prof}/disponibilidade`)).json.indisponiveis, antes);
    assert.equal((await app("PUT", "/professores/999999/disponibilidade", { disponiveis: [] })).status, 404);
  });
});

// aqui a grade B (publicada la em cima) tem o Joao e a Maria Santos dando aula no 1DS
describe("Notificações para o app (RF016, RF023)", () => {
  const app = (metodo: string, rota: string, corpo?: unknown) => api(metodo, `/app${rota}`, { corpo, token: null });
  const enviar = (corpo: object) => api("POST", "/notificacoes", { corpo: { titulo: "Aviso", mensagem: "Texto do aviso", ...corpo } });
  let turma1DS = 0;
  let joao = 0;
  let mariaSantos = 0;
  let lucas = 0;
  let enviada = 0;

  before(async () => {
    turma1DS = await idDe("turma", "codigo", "1DS");
    joao = await idDe("professor", "nome", "João Silva");
    mariaSantos = await idDe("professor", "nome", "Maria Santos");
    lucas = await idDe("professor", "nome", "Lucas Ramos");
  });

  test("CT106 mandar pra uma turma chega em quem dá aula nela na grade publicada", async () => {
    const opcoes = (await api("GET", "/notificacoes/destinatarios")).json;
    const t = opcoes.PROFESSOR.turmas.find((x: any) => x.id === turma1DS);
    assert.deepEqual([...t.pessoaIds].sort(), [joao, mariaSantos].sort());

    const r = await enviar({ publico: "PROFESSOR", turmaIds: [turma1DS], titulo: "Reunião pedagógica na quinta" });
    assert.equal(r.status, 201);
    assert.equal(r.json.destinatarios, 2);
    assert.equal(r.json.alvo, "1DS");
    enviada = r.json.id;
    const dest = await sql("SELECT professor_id FROM notificacao_destinatario WHERE notificacao_id = ? ORDER BY professor_id", [enviada]);
    assert.deepEqual(dest.map((d) => d.professor_id), [joao, mariaSantos].sort((a, b) => a - b));
  });

  test("CT107 sem destinatário, sem título, turma de fora ou turma sem ninguém é recusado (400) e nada é gravado", async () => {
    const [{ antes }] = await sql("SELECT COUNT(*) AS antes FROM notificacao");
    const turmaSemProfessor = await idDe("turma", "codigo", "2INFO");
    for (const [corpo, campo] of [
      [{ publico: "PROFESSOR" }, "destinatarios"],
      [{ publico: "PROFESSOR", todos: true, titulo: "  " }, "titulo"],
      [{ publico: "PROFESSOR", turmaIds: [999999] }, "destinatarios"],
      [{ publico: "PROFESSOR", turmaIds: [turmaSemProfessor] }, "destinatarios"],
      [{ publico: "PROFESSOR", pessoaIds: [999999] }, "destinatarios"],
      [{ publico: "PROFESSOR", todos: true, enviarEm: Date.now() - 1000 }, "enviarEm"],
    ] as const) {
      const r = await enviar(corpo);
      assert.equal(r.status, 400, JSON.stringify(corpo));
      assert.equal(r.json.campo, campo, JSON.stringify(corpo));
    }
    const [{ depois }] = await sql("SELECT COUNT(*) AS depois FROM notificacao");
    assert.equal(depois, antes);
  });

  test("CT108 o app do professor recebe com data, autor e cargo; quem não é da turma não recebe", async () => {
    const r = await app("GET", `/professores/${joao}/notificacoes`);
    assert.equal(r.status, 200);
    assert.equal(r.json.naoLidas, 1);
    const n = r.json.notificacoes[0];
    assert.equal(n.titulo, "Reunião pedagógica na quinta");
    assert.match(n.data, /^\d{2}\/\d{2}\/\d{4}$/);
    assert.deepEqual(n.autor, { nome: "Maria Costa", cargo: "Coordenação" });
    assert.equal(n.lida, false);
    assert.equal((await app("GET", `/professores/${lucas}/notificacoes`)).json.notificacoes.length, 0);
    assert.equal((await app("GET", "/professores/999999/notificacoes")).status, 404);
  });

  test("CT109 abrir no app marca como lida e o web passa a contar quem leu", async () => {
    const r = await app("PUT", `/professores/${joao}/notificacoes/lidas`, {});
    assert.equal(r.status, 200);
    assert.equal(r.json.naoLidas, 0);
    const lista = (await api("GET", "/notificacoes")).json;
    const n = lista.find((x: any) => x.id === enviada);
    assert.deepEqual([n.lidas, n.destinatarios, n.agendada], [1, 2, false]);
    // a da Maria Santos continua sem ler
    assert.equal((await app("GET", `/professores/${mariaSantos}/notificacoes`)).json.naoLidas, 1);
  });

  test("CT110 agendada não chega no app antes da hora e pode ser cancelada; a que já saiu não (409)", async () => {
    const r = await enviar({ publico: "PROFESSOR", pessoaIds: [lucas], titulo: "Conselho de classe", enviarEm: Date.now() + 3600_000 });
    assert.equal(r.status, 201);
    assert.equal(r.json.agendada, true);
    assert.equal((await app("GET", `/professores/${lucas}/notificacoes`)).json.notificacoes.length, 0);
    assert.equal((await api("GET", "/notificacoes")).json.find((x: any) => x.id === r.json.id).agendada, true);
    assert.equal((await api("DELETE", `/notificacoes/${r.json.id}`)).status, 204);
    assert.equal((await api("DELETE", `/notificacoes/${enviada}`)).status, 409);
  });

  test("CT111 aviso pra todos os alunos chega no app do aluno; aluno que não existe dá 404", async () => {
    const r = await enviar({ publico: "ALUNO", todos: true, titulo: "Sem aula na sexta" });
    assert.equal(r.status, 201);
    const [{ total }] = await sql("SELECT COUNT(*) AS total FROM aluno WHERE escola_id = (SELECT escola_id FROM turma WHERE id = ?)", [turma1DS]);
    assert.equal(r.json.destinatarios, total);
    const gabriel = await idDe("aluno", "nome", "Gabriel Souza");
    const caixa = (await app("GET", `/alunos/${gabriel}/notificacoes`)).json;
    assert.equal(caixa.notificacoes[0].titulo, "Sem aula na sexta");
    assert.equal((await app("GET", `/professores/${joao}/notificacoes`)).json.notificacoes.some((n: any) => n.titulo === "Sem aula na sexta"), false);
    assert.equal((await app("GET", "/alunos/999999/notificacoes")).status, 404);
  });

  test("CT112 coordenador de outra escola não vê, não cancela e não manda pra turma daqui", async () => {
    const opts = { token: tokenOutraEscola };
    assert.deepEqual((await api("GET", "/notificacoes", opts)).json, []);
    assert.equal((await api("DELETE", `/notificacoes/${enviada}`, opts)).status, 404);
    const r = await api("POST", "/notificacoes", { ...opts, corpo: { publico: "PROFESSOR", turmaIds: [turma1DS], titulo: "x", mensagem: "y" } });
    assert.equal(r.status, 400);
    assert.equal((await api("GET", "/notificacoes", { token: null })).status, 401);
  });
});

// o spring do app so conhece professor, entao o login do aluno e a grade dele vem daqui
describe("App do aluno: login, início e grade da turma (RF002, RF022)", () => {
  const app = (metodo: string, rota: string, corpo?: unknown) => api(metodo, `/app${rota}`, { corpo, token: null });
  const entrar = (corpo: object) => app("POST", "/alunos/login", { codEscola: "263", rm: "24001", email: "gabriel.souza@etec.sp.gov.br", senha: "didaskaros123", ...corpo });
  let gabriel = 0;
  let turma1DS = 0;

  before(async () => {
    gabriel = await idDe("aluno", "nome", "Gabriel Souza");
    turma1DS = await idDe("turma", "codigo", "1DS");
  });

  test("CT113 aluno entra com código da escola, RM, e-mail e senha (200); o e-mail pode vir com maiúscula e espaço", async () => {
    const r = await entrar({});
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { id: gabriel, nome: "Gabriel Souza" });
    assert.equal((await entrar({ email: "  Gabriel.Souza@ETEC.sp.gov.br " })).status, 200);
  });

  test("CT114 senha errada, outra escola, RM de outro aluno ou aluno sem senha dão 401 com a mesma mensagem; campo vazio dá 400", async () => {
    const semSenha = await api("POST", "/alunos", { corpo: { rm: "24091", cpf: "47031825644", nome: "Lia Prado", email: "lia.prado@etec.sp.gov.br" } });
    assert.equal(semSenha.status, 201);
    assert.equal(semSenha.json.temSenha, false);
    for (const corpo of [
      { senha: "senhaErrada" },
      { codEscola: "999" },
      { rm: "24002" },
      { rm: "24091", email: "lia.prado@etec.sp.gov.br" },
    ]) {
      const r = await entrar(corpo);
      assert.equal(r.status, 401, JSON.stringify(corpo));
      assert.equal(r.json.erro, "Dados de acesso inválidos.");
    }
    assert.equal((await entrar({ rm: "" })).status, 400);
    assert.equal((await api("DELETE", `/alunos/${semSenha.json.id}`)).status, 204);
  });

  test("CT115 o início traz nome, turma, escola e matérias da turma; aluno que não existe dá 404", async () => {
    const r = await app("GET", `/alunos/${gabriel}/inicio`);
    assert.equal(r.status, 200);
    const a = r.json.aluno;
    assert.equal(a.nome, "Gabriel Souza");
    assert.equal(a.turma, "1DS · Desenvolvimento de Sistemas");
    assert.equal(a.instituicao, "ETEC Uirapuru");
    assert.deepEqual([a.rm, a.codigoEscola], ["24001", "263"]);
    assert.ok(a.materias.length > 0);
    assert.ok(Array.isArray(r.json.aulasDoDia));
    assert.ok(!/senha/i.test(JSON.stringify(r.json)), "a resposta não pode expor a senha");
    assert.equal((await app("GET", "/alunos/999999/inicio")).status, 404);
  });

  test("CT116 a grade é só a publicada da turma, com aulas seguidas da mesma matéria juntas num bloco", async () => {
    const r = await app("GET", `/alunos/${gabriel}/grade`);
    assert.equal(r.status, 200);
    assert.equal(r.json.turma, "1DS · Desenvolvimento de Sistemas");
    assert.equal(r.json.horarios[0], "07:30");
    const [{ aulas }] = await sql(
      "SELECT COUNT(*) AS aulas FROM grade_aula ga JOIN grade g ON g.id = ga.grade_id WHERE g.status = 'PUBLICADA' AND ga.turma_id = ?", [turma1DS]);
    assert.ok(aulas > 0, "o 1DS precisa ter grade publicada nesse ponto dos testes");
    // cada aula da grade publicada aparece uma vez, somando a duracao dos blocos
    assert.equal(r.json.blocos.reduce((s: number, b: any) => s + b.duracao, 0), aulas);
    for (const b of r.json.blocos) {
      assert.ok(b.dia >= 0 && b.dia <= 4 && b.linhaInicial >= 0 && b.linhaInicial + b.duracao <= r.json.horarios.length, JSON.stringify(b));
      assert.match(b.professor, /^Prof\. /);
    }
    assert.equal((await app("GET", "/alunos/999999/grade")).status, 404);
  });

  test("CT117 a coordenação define a senha do app no cadastro do aluno; em branco mantém, curta é recusada (400)", async () => {
    const corpo = { rm: "24092", cpf: "61302748580", nome: "Caio Prado", email: "caio.prado@etec.sp.gov.br", turmaIds: [turma1DS] };
    assert.equal((await api("POST", "/alunos", { corpo: { ...corpo, senha: "12345" } })).status, 400);
    const r = await api("POST", "/alunos", { corpo: { ...corpo, senha: "senhaDoCaio" } });
    assert.equal(r.status, 201);
    assert.equal(r.json.temSenha, true);
    assert.ok(!("senha" in r.json), "a resposta não pode devolver a senha");
    const caio = { rm: "24092", email: "caio.prado@etec.sp.gov.br", senha: "senhaDoCaio" };
    assert.equal((await entrar(caio)).status, 200);
    assert.equal((await api("PUT", `/alunos/${r.json.id}`, { corpo: { ...corpo, senha: "" } })).status, 200);
    assert.equal((await entrar(caio)).status, 200);
    const lista = (await api("GET", "/alunos")).json;
    assert.equal(lista.find((x: any) => x.id === r.json.id).temSenha, true);
    assert.equal((await api("DELETE", `/alunos/${r.json.id}`)).status, 204);
    assert.equal((await entrar(caio)).status, 401);
  });
});

describe("Isolamento entre escolas (RNF005, RNF007)", () => {
  test("CT67 coordenador de outra escola começa com tudo vazio", async () => {
    const opts = { token: tokenOutraEscola };
    assert.deepEqual((await api("GET", "/professores", opts)).json, []);
    assert.deepEqual((await api("GET", "/disciplinas", opts)).json, []);
    assert.deepEqual((await api("GET", "/grades", opts)).json, []);
    const t = (await api("GET", "/painel", opts)).json.totais;
    assert.deepEqual([t.professores, t.turmas, t.disciplinas, t.salas], [0, 0, 0, 0]);
  });

  test("CT68 não consegue editar nem excluir disciplina de outra escola (404)", async () => {
    const mat = await idDe("disciplina", "sigla", "MAT");
    const opts = { token: tokenOutraEscola };
    assert.equal((await api("PUT", `/disciplinas/${mat}`, { ...opts, corpo: { nome: "Invadida", sigla: "X", exigeLaboratorio: false } })).status, 404);
    assert.equal((await api("DELETE", `/disciplinas/${mat}`, opts)).status, 404);
    const [d] = await sql("SELECT nome FROM disciplina WHERE id = ?", [mat]);
    assert.equal(d.nome, "Matemática");
  });

  test("CT69 não consegue ver nem publicar grade de outra escola (404)", async () => {
    const [grade] = await sql("SELECT id FROM grade LIMIT 1");
    const opts = { token: tokenOutraEscola };
    assert.equal((await api("GET", `/grades/${grade.id}`, opts)).status, 404);
    assert.equal((await api("PATCH", `/grades/${grade.id}/status`, { ...opts, corpo: { status: "ARQUIVADA" } })).status, 404);
  });

  test("CT70 não consegue usar disciplina de outra escola no cadastro de professor (400)", async () => {
    const mat = await idDe("disciplina", "sigla", "MAT");
    const r = await api("POST", "/professores", { token: tokenOutraEscola, corpo: { nome: "Prof. Outra Escola", email: "p@outra.sp.gov.br", disciplinaIds: [mat] } });
    assert.equal(r.status, 400);
  });

  test("CT71 escolas diferentes podem ter disciplinas com o mesmo nome (201)", async () => {
    const r = await api("POST", "/disciplinas", { token: tokenOutraEscola, corpo: { nome: "Matemática", sigla: "MAT", exigeLaboratorio: false } });
    assert.equal(r.status, 201);
  });
});

describe("Tratamento de erros gerais", () => {
  test("CT72 rota inexistente dá 404", async () => {
    assert.equal((await api("GET", "/rota-que-nao-existe", { token: null })).status, 404);
  });

  test("CT73 corpo com JSON mal formado dá 400 com mensagem, não erro interno", async () => {
    const r = await api("POST", "/auth/login", { bruto: '{"email": "maria.costa@etec.sp.gov.br", "senha": ', token: null });
    assert.equal(r.status, 400);
    assert.equal(typeof r.json?.erro, "string");
  });

  test("CT74 corpo maior que o limite de 1 MB dá 413 com mensagem, não erro interno", async () => {
    const r = await api("POST", "/disciplinas", { corpo: { nome: "x".repeat(1_100_000), sigla: "X", exigeLaboratorio: false } });
    assert.equal(r.status, 413);
    assert.equal(typeof r.json?.erro, "string");
  });
});

// fica antes do CT75 pra essas requisicoes tb entrarem na conta do tempo de resposta.
// troca a senha de uma conta criada aqui, a da Maria so ganha um codigo bloqueado (o token dela continua valendo)
describe("Recuperação de senha (RF014, RNF005)", () => {
  const pedir = (email: string) => api("POST", "/auth/recuperar-senha", { corpo: { email }, token: null });
  const conferirCodigo = (email: string, codigo: string) => api("POST", "/auth/recuperar-senha/codigo", { corpo: { email, codigo }, token: null });
  const trocar = (tokenTroca: string, senha: string) => api("POST", "/auth/recuperar-senha/nova-senha", { corpo: { token: tokenTroca, senha }, token: null });
  const entrar = (email: string, senha: string) => api("POST", "/auth/login", { corpo: { email, senha }, token: null });

  const conta = { email: "rec.teste@etec.sp.gov.br", pessoal: "rec.pessoal@gmail.com", senha: "senhaAntiga123", nova: "Nova2026senha" };
  let sessaoAntiga = "";
  let codigo = "";
  let tokenTroca = "";

  before(async () => {
    const r = await api("POST", "/auth/cadastro", {
      token: null,
      corpo: {
        nomeCompleto: "Regina Recupera", cpf: "453.178.287-91", dataNascimento: "1988-03-10", telefone: "(11) 97777-6666",
        emailInstitucional: conta.email, emailPessoal: conta.pessoal, senha: conta.senha, tipoInstituicao: "ETEC",
        unidade: "Uirapuru", municipio: "São Paulo", curso: "Desenvolvimento de Sistemas", turnosResponsavel: ["Manhã"],
        registroFuncional: "7654321", categoriaFuncional: "Coordenador de Curso", dataInicio: "2023-02-01", nivelAcesso: "COORDENADOR",
      },
    });
    assert.equal(r.status, 201);
    sessaoAntiga = r.json.token;
  });

  test("CT76 e-mail sem conta recebe a mesma resposta, mas nenhum e-mail sai nem nada é gravado", async () => {
    const r = await pedir("ninguem.aqui@etec.sp.gov.br");
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { expiraEmMinutos: 15, reenviarEmSegundos: 60 });
    await new Promise((ok) => setTimeout(ok, 300));
    assert.ok(!smtp.caixa.some((e) => e.para.includes("ninguem.aqui@etec.sp.gov.br")));
    const [{ n }] = await sql("SELECT COUNT(*) AS n FROM recuperacao_senha");
    assert.equal(n, 0);
  });

  test("CT77 pedido de código manda 6 dígitos pro e-mail institucional e pro pessoal; o banco guarda só o hash", async () => {
    const r = await pedir(" REC.Teste@etec.sp.gov.br ");
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { expiraEmMinutos: 15, reenviarEmSegundos: 60 });
    const email = await smtp.esperar(conta.email);
    assert.deepEqual(email.para, [conta.email, conta.pessoal]);
    assert.equal(email.assunto, "Código para redefinir sua senha no Didáskaros");
    codigo = codigoDoEmail(email);
    assert.match(codigo, /^\d{6}$/);
    const [p] = await sql(
      `SELECT r.codigo_hash, r.tentativas, TIMESTAMPDIFF(SECOND, NOW(), r.expira_em) AS resta
       FROM recuperacao_senha r JOIN coordenador c ON c.id = r.coordenador_id WHERE c.email = ?`, [conta.email]);
    assert.match(p.codigo_hash, /^[0-9a-f]{64}$/);
    assert.ok(!p.codigo_hash.includes(codigo), "o código não pode ficar salvo puro");
    assert.equal(p.tentativas, 0);
    assert.ok(p.resta > 14 * 60 && p.resta <= 15 * 60, `vence em 15 min (resta ${p.resta}s)`);
  });

  test("CT78 pedir de novo antes de 1 minuto dá 429, com ou sem conta (não entrega quem existe)", async () => {
    const comConta = await pedir(conta.email);
    const semConta = await pedir("ninguem.aqui@etec.sp.gov.br");
    assert.equal(comConta.status, 429);
    assert.equal(semConta.status, 429);
    assert.match(comConta.json.erro, /^Espere \d+ segundos para pedir outro código\.$/);
  });

  test("CT79 código errado é recusado (400) e conta a tentativa", async () => {
    const errado = codigo === "000000" ? "111111" : "000000";
    const r = await conferirCodigo(conta.email, errado);
    assert.equal(r.status, 400);
    assert.equal(r.json.erro, "Código incorreto. Restam 4 tentativas.");
    assert.equal(r.json.campo, "codigo");
    const [p] = await sql("SELECT tentativas FROM recuperacao_senha r JOIN coordenador c ON c.id = r.coordenador_id WHERE c.email = ?", [conta.email]);
    assert.equal(p.tentativas, 1);
  });

  test("CT80 código vencido não vale, mesmo certo (400)", async () => {
    const mudarValidade = (sinal: "-" | "+") => sql(
      `UPDATE recuperacao_senha r JOIN coordenador c ON c.id = r.coordenador_id
       SET r.expira_em = NOW() ${sinal} INTERVAL 1 MINUTE WHERE c.email = ?`, [conta.email]);
    await mudarValidade("-"); // simula os 15 minutos passando
    const r = await conferirCodigo(conta.email, codigo);
    await mudarValidade("+");
    assert.equal(r.status, 400);
    assert.equal(r.json.erro, "Esse código venceu ou não vale mais. Peça um novo.");
  });

  test("CT81 código certo (pode vir com espaço) devolve o token de troca; no banco fica só o hash dele", async () => {
    const r = await conferirCodigo(conta.email, `${codigo.slice(0, 3)} ${codigo.slice(3)}`);
    assert.equal(r.status, 200);
    tokenTroca = r.json.token;
    assert.match(tokenTroca, /^[\w-]{43}$/);
    const [p] = await sql("SELECT token_hash, verificado_em FROM recuperacao_senha WHERE token_hash IS NOT NULL");
    assert.equal(p.token_hash, createHash("sha256").update(tokenTroca).digest("hex"));
    assert.ok(p.verificado_em);
  });

  test("CT82 o mesmo código não serve duas vezes (400)", async () => {
    const r = await conferirCodigo(conta.email, codigo);
    assert.equal(r.status, 400);
    assert.equal(r.json.erro, "Esse código venceu ou não vale mais. Peça um novo.");
  });

  test("CT83 senha nova com menos de 8 caracteres ou igual à atual é recusada (400)", async () => {
    const curta = await trocar(tokenTroca, "1234567");
    assert.equal(curta.status, 400);
    assert.equal(curta.json.erro, "senha: A senha deve ter no mínimo 8 caracteres.");
    const igual = await trocar(tokenTroca, conta.senha);
    assert.equal(igual.status, 400);
    assert.equal(igual.json.erro, "A senha nova precisa ser diferente da atual.");
  });

  test("CT84 troca a senha (204): a antiga para de entrar, a nova entra e chega o aviso por e-mail", async () => {
    // o iat do jwt e em segundos: garante q a sessao antiga (do cadastro) e de um segundo antes da troca
    await new Promise((ok) => setTimeout(ok, 1100));
    const r = await trocar(tokenTroca, conta.nova);
    assert.equal(r.status, 204);
    assert.equal((await entrar(conta.email, conta.senha)).status, 401);
    assert.equal((await entrar(conta.email, conta.nova)).status, 200);
    const [c] = await sql("SELECT senha_hash, senha_alterada_em FROM coordenador WHERE email = ?", [conta.email]);
    assert.match(c.senha_hash, /^\$2[aby]\$10\$/);
    assert.ok(c.senha_alterada_em);
    const aviso = await smtp.esperar(conta.email, (e) => e.assunto === "Sua senha do Didáskaros foi alterada");
    assert.match(aviso.texto, /foi alterada em \d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}/);
  });

  test("CT85 sessão aberta antes da troca de senha cai (401); a nova funciona", async () => {
    const antiga = await api("GET", "/auth/me", { token: sessaoAntiga });
    assert.equal(antiga.status, 401);
    assert.equal(antiga.json.erro, "Sua senha foi alterada. Entre de novo com a senha nova.");
    const nova = (await entrar(conta.email, conta.nova)).json.token;
    assert.equal((await api("GET", "/auth/me", { token: nova })).status, 200);
  });

  test("CT86 token de troca usado ou inventado não troca a senha (400)", async () => {
    const usado = await trocar(tokenTroca, "OutraSenha2026");
    assert.equal(usado.status, 400);
    assert.equal(usado.json.erro, "O tempo para criar a senha nova acabou. Peça outro código.");
    assert.equal((await trocar("x".repeat(43), "OutraSenha2026")).status, 400);
    assert.equal((await entrar(conta.email, conta.nova)).status, 200, "a senha continua a da troca");
  });

  test("CT87 cinco códigos errados bloqueiam o pedido, nem o certo passa depois", async () => {
    const maria = "maria.costa@etec.sp.gov.br";
    assert.equal((await pedir(maria)).status, 200);
    const certo = codigoDoEmail(await smtp.esperar(maria));
    const errado = certo === "000000" ? "111111" : "000000";
    const respostas = [];
    for (let i = 0; i < 5; i++) respostas.push((await conferirCodigo(maria, errado)).json.erro);
    assert.equal(respostas[3], "Código incorreto. Resta 1 tentativa.");
    assert.equal(respostas[4], "Código incorreto. Esse código foi bloqueado, peça um novo.");
    const depois = await conferirCodigo(maria, certo);
    assert.equal(depois.status, 400);
    assert.equal(depois.json.erro, "Esse código foi bloqueado depois de 5 tentativas erradas. Peça um novo.");
    assert.equal((await entrar(maria, "didaskaros123")).status, 200, "a senha da Maria não mudou");
  });

  test("CT88 dados mal formados são recusados na validação (400)", async () => {
    assert.equal((await pedir("nao-e-email")).status, 400);
    assert.equal((await conferirCodigo(conta.email, "12ab")).json.erro, "codigo: O código tem 6 números.");
    assert.equal((await api("POST", "/auth/recuperar-senha/nova-senha", { corpo: { senha: "12345678" }, token: null })).status, 400);
  });
});

describe("Desempenho (RNF010)", () => {
  test("CT75 todas as requisições feitas nos testes responderam em menos de 2 segundos", () => {
    const lentas = tempos.filter((t) => t.ms >= 2000);
    assert.deepEqual(lentas, []);
  });
});
