import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { GeracaoError, ajustarComClaude, gerarComClaude } from "./claude.js";
import type { Aula, DadosGeracao } from "./tipos.js";

/*
  a api da Anthropic nunca e chamada aqui: o SDK aponta (ANTHROPIC_BASE_URL) pra um servidor
  local q responde no mesmo formato (stream SSE). cada teste diz o q cada tentativa devolve.
*/

type Resposta = { texto: string; stop?: string } | { status: number; erro: object };
let roteiro: Resposta[] = [];
let pedidos: { body: { messages: { role: string; content: unknown }[]; output_config?: { format?: { type: string } } } }[] = [];
let servidor: Server;

function sse(res: ServerResponse, texto: string, stop: string) {
  res.writeHead(200, { "content-type": "text/event-stream" });
  const ev = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  ev("message_start", { message: { id: "msg_teste", type: "message", role: "assistant", model: "claude-teste", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
  ev("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
  if (texto) ev("content_block_delta", { index: 0, delta: { type: "text_delta", text: texto } });
  ev("content_block_stop", { index: 0 });
  ev("message_delta", { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 1 } });
  ev("message_stop", {});
  res.end();
}

before(async () => {
  servidor = createServer((req, res) => {
    let corpo = "";
    req.on("data", (c) => (corpo += c));
    req.on("end", () => {
      pedidos.push({ body: JSON.parse(corpo) });
      const r = roteiro.shift();
      if (!r) { res.writeHead(500).end(); return; }
      if ("status" in r) {
        res.writeHead(r.status, { "content-type": "application/json" }).end(JSON.stringify({ type: "error", error: r.erro }));
        return;
      }
      sse(res, r.texto, r.stop ?? "end_turn");
    });
  });
  await new Promise<void>((ok) => servidor.listen(0, "127.0.0.1", ok));
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  process.env.ANTHROPIC_API_KEY = "sk-ant-chave-falsa-para-testes";
});

after(() => servidor.close());

beforeEach(() => {
  roteiro = [];
  pedidos = [];
});

// uma turma com 2 aulas de matematica por semana, um professor e uma sala
const dados: DadosGeracao = {
  turno: "MANHA",
  aulasPorDia: 2,
  turmas: [{ id: 1, codigo: "1DS", qtdAlunos: 30, cargas: [{ disciplinaId: 10, aulasSemanais: 2, professorId: null }] }],
  disciplinas: [{ id: 10, nome: "Matemática", exigeLaboratorio: false }],
  professores: [{
    id: 100, nome: "João", pontuacaoCps: 10, contrato: "INDETERMINADO", disciplinaIds: [10],
    indisponiveis: [], preferidos: [], evitar: [], ocupacoes: [], aulasEmOutrosTurnos: 0,
  }],
  salas: [{ id: 1000, nome: "Sala 101", tipo: "SALA", capacidade: 40 }],
  preferencias: [],
};

const aula = (dia: number, ordem: number): Aula => ({ turmaId: 1, disciplinaId: 10, professorId: 100, salaId: 1000, dia, ordem });
const certa = JSON.stringify({ aulas: [aula(0, 0), aula(1, 0)], observacoes: "Matemática na segunda e na terça." });
// as duas aulas no mesmo horario: conflito de turma, professor e sala
const comConflito = JSON.stringify({ aulas: [aula(0, 0), aula(0, 0)], observacoes: "" });
// so uma aula: falta carga horaria
const incompleta = JSON.stringify({ aulas: [aula(0, 0)], observacoes: "" });

const semProgresso = () => {};
const textoDoPedido = (i: number) => JSON.stringify(pedidos[i].body.messages.at(-1)?.content);

describe("Geração da grade pela IA (grade/claude.ts)", () => {
  test("RF008 · grade sem conflitos é aceita na primeira tentativa", async () => {
    roteiro = [{ texto: certa }];
    const etapas: string[] = [];
    const r = await gerarComClaude(dados, (etapa) => etapas.push(etapa));
    assert.equal(r.tentativas, 1);
    assert.deepEqual(r.violacoes, []);
    assert.equal(r.aulas.length, 2);
    assert.equal(r.modelo, "claude-teste");
    assert.deepEqual(etapas, ["Montando a grade", "Validando conflitos"]);
  });

  test("RF008 · pede a resposta no formato JSON da grade (saída estruturada)", async () => {
    roteiro = [{ texto: certa }];
    await gerarComClaude(dados, semProgresso);
    assert.equal(pedidos[0].body.output_config?.format?.type, "json_schema");
    assert.match(textoDoPedido(0), /Monte a grade deste turno/);
  });

  test("RF012 · conflitos encontrados pelo validador voltam para a IA corrigir", async () => {
    roteiro = [{ texto: comConflito }, { texto: certa }];
    const r = await gerarComClaude(dados, semProgresso);
    assert.equal(r.tentativas, 2);
    assert.deepEqual(r.violacoes, []);
    assert.match(textoDoPedido(1), /O validador automático encontrou \d+ violação/);
    assert.match(textoDoPedido(1), /1DS tem duas aulas ao mesmo tempo/);
  });

  test("RF008 · depois de 3 tentativas fica com a grade de menos conflitos", async () => {
    roteiro = [{ texto: comConflito }, { texto: incompleta }, { texto: comConflito }];
    const r = await gerarComClaude(dados, semProgresso);
    assert.equal(pedidos.length, 3);
    assert.equal(r.tentativas, 2);
    assert.deepEqual(r.violacoes.map((v) => v.regra), ["carga"]);
  });

  test("RF008 · resposta que não é JSON válido é pedida de novo", async () => {
    roteiro = [{ texto: "Aqui está a grade: segunda e terça." }, { texto: certa }];
    const r = await gerarComClaude(dados, semProgresso);
    assert.equal(r.tentativas, 2);
    assert.match(textoDoPedido(1), /não era um JSON válido/);
  });

  test("RNF002 · resposta cortada por tamanho vira mensagem clara", async () => {
    roteiro = [{ texto: '{"aulas":[{"turmaId":1,"discipl', stop: "max_tokens" }];
    await assert.rejects(gerarComClaude(dados, semProgresso), (e: Error) =>
      e instanceof GeracaoError && /cortada por tamanho/.test(e.message));
  });

  test("RNF002 · recusa da IA vira mensagem clara", async () => {
    roteiro = [{ texto: "", stop: "refusal" }];
    await assert.rejects(gerarComClaude(dados, semProgresso), (e: Error) =>
      e instanceof GeracaoError && /recusou/.test(e.message));
  });

  test("RNF002 · chave da API inválida vira mensagem clara", async () => {
    roteiro = [{ status: 401, erro: { type: "authentication_error", message: "invalid x-api-key" } }];
    await assert.rejects(gerarComClaude(dados, semProgresso), (e: Error) =>
      e instanceof GeracaoError && /Chave da API de IA inválida/.test(e.message));
  });
});

describe("Ajuste da grade pelo chat (grade/claude.ts)", () => {
  test("RF013 · pergunta sem mudança na grade não passa pelo validador", async () => {
    roteiro = [{ texto: JSON.stringify({ resposta: "A Matemática ficou na segunda porque…", alterou: false, aulas: [] }) }];
    const etapas: string[] = [];
    const r = await ajustarComClaude(dados, [aula(0, 0), aula(1, 0)], [], "Por que Matemática ficou na segunda?", [], (e) => etapas.push(e));
    assert.equal(r.alterou, false);
    assert.deepEqual(r.aulas, []);
    assert.ok(!etapas.includes("Validando conflitos"));
  });

  test("RF013 · ajuste que muda a grade é revalidado antes de ser aceito", async () => {
    const movida = JSON.stringify({ resposta: "Movi a aula de terça para quarta.", alterou: true, aulas: [aula(0, 0), aula(2, 0)] });
    roteiro = [{ texto: movida }];
    const r = await ajustarComClaude(dados, [aula(0, 0), aula(1, 0)], [], "Tire a aula de terça", [], semProgresso);
    assert.equal(r.alterou, true);
    assert.deepEqual(r.violacoes, []);
    assert.deepEqual(r.aulas.map((a) => a.dia), [0, 2]);
  });

  test("RF013 · ajuste com conflito é devolvido para a IA corrigir", async () => {
    const ruim = JSON.stringify({ resposta: "Movi.", alterou: true, aulas: [aula(0, 0), aula(0, 0)] });
    const boa = JSON.stringify({ resposta: "Movi para quarta.", alterou: true, aulas: [aula(0, 0), aula(2, 0)] });
    roteiro = [{ texto: ruim }, { texto: boa }];
    const r = await ajustarComClaude(dados, [aula(0, 0), aula(1, 0)], [], "Tire a aula de terça", [], semProgresso);
    assert.equal(r.tentativas, 2);
    assert.deepEqual(r.violacoes, []);
  });

  test("RF013 · o pedido leva a grade atual, a conversa e os problemas de cadastro", async () => {
    roteiro = [{ texto: JSON.stringify({ resposta: "Ok.", alterou: false, aulas: [] }) }];
    await ajustarComClaude(dados, [aula(0, 0)], [{ papel: "coordenador", texto: "Oi" }], "E a sala?", ["Falta laboratório"], semProgresso);
    const t = textoDoPedido(0);
    assert.match(t, /gradeAtual/);
    assert.match(t, /Coordenador: Oi/);
    assert.match(t, /Falta laboratório/);
    assert.match(t, /E a sala\?/);
  });
});
