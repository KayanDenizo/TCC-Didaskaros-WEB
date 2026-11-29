import { describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Response } from "express";
import { GeracaoError } from "../grade/claude.js";
import type { DadosGeracao } from "../grade/tipos.js";
import { avisosDeCadastro, gerarSchema, iniciarJob, jobs, jsonArray } from "./grades.js";

describe("Pedido de geração (routes/grades.ts)", () => {
  test("RF008 · pedido válido recebe lista de preferências vazia por padrão", () => {
    assert.deepEqual(gerarSchema.parse({ turno: "MANHA", ano: 2026, semestre: 1, aulasPorDia: 5 }).preferencias, []);
  });

  test("RF008 · semestre só pode ser 1 ou 2", () => {
    assert.equal(gerarSchema.safeParse({ turno: "MANHA", ano: 2026, semestre: 3, aulasPorDia: 5 }).success, false);
  });

  test("RF008 · turno tem de 1 a 8 aulas por dia", () => {
    const pedido = (aulasPorDia: number) => gerarSchema.safeParse({ turno: "NOITE", ano: 2026, semestre: 2, aulasPorDia }).success;
    assert.deepEqual([pedido(0), pedido(1), pedido(8), pedido(9)], [false, true, true, false]);
  });

  test("RF017 · lista de conflitos salva no banco é lida no MySQL e no MariaDB", () => {
    // o mysql devolve JSON como objeto e o mariadb como texto
    assert.deepEqual(jsonArray([{ regra: "carga" }]), [{ regra: "carga" }]);
    assert.deepEqual(jsonArray('[{"regra":"carga"}]'), [{ regra: "carga" }]);
    assert.deepEqual(jsonArray(null), []);
    assert.deepEqual(jsonArray("{}"), []);
  });
});

const semExtras = { contrato: "INDETERMINADO" as const, indisponiveis: [], preferidos: [], evitar: [], ocupacoes: [], aulasEmOutrosTurnos: 0 };
const dados: DadosGeracao = {
  turno: "MANHA",
  aulasPorDia: 5,
  turmas: [{ id: 1, codigo: "1DS", qtdAlunos: 30, cargas: [{ disciplinaId: 10, aulasSemanais: 4, professorId: null }] }],
  disciplinas: [{ id: 10, nome: "Matemática", exigeLaboratorio: false }, { id: 20, nome: "Física", exigeLaboratorio: false }],
  professores: [
    { id: 100, nome: "João", pontuacaoCps: 10, disciplinaIds: [10], ...semExtras },
    { id: 200, nome: "Bia", pontuacaoCps: 8, disciplinaIds: [], ...semExtras },
  ],
  salas: [{ id: 1000, nome: "Sala 101", tipo: "SALA", capacidade: 40 }],
  preferencias: [],
};

describe("Avisos de cadastro antes de gerar (routes/grades.ts)", () => {
  test("RF003 · avisa professor sem nenhuma disciplina habilitada", () => {
    assert.ok(avisosDeCadastro(dados).includes("Bia não tem nenhuma disciplina habilitada."));
  });

  test("RF003 · avisa disciplina que só um professor pode dar", () => {
    assert.ok(avisosDeCadastro(dados).some((a) => a.startsWith("Só um professor pode dar Matemática")));
  });

  test("RF005 · avisa turma com carga horária muito baixa", () => {
    assert.ok(avisosDeCadastro(dados).includes("1DS tem só 4 aulas semanais cadastradas. Confira se falta alguma disciplina na carga horária."));
  });

  test("RF005 · turma com carga completa não gera aviso de carga", () => {
    const cheia = { ...dados, turmas: [{ ...dados.turmas[0], cargas: [{ disciplinaId: 10, aulasSemanais: 20, professorId: null }] }] };
    assert.ok(!avisosDeCadastro(cheia).some((a) => a.includes("aulas semanais cadastradas")));
  });
});

/** response falso q guarda o status e o json */
function respostaFalsa() {
  const r = { status: 0, body: undefined as unknown };
  const res = { status(s: number) { r.status = s; return this; }, json(b: unknown) { r.body = b; return this; } } as unknown as Response;
  return { res, r };
}

/** promessa q o teste resolve/rejeita na mao */
function adiada<T>() {
  let resolver!: (v: T) => void, rejeitar!: (e: unknown) => void;
  const promessa = new Promise<T>((ok, erro) => { resolver = ok; rejeitar = erro; });
  return { promessa, resolver, rejeitar };
}

const umaVolta = () => new Promise((ok) => setImmediate(ok));

describe("Geração em segundo plano (routes/grades.ts)", () => {
  test("RNF001 · responde 202 na hora, sem esperar a IA terminar", async () => {
    const tarefa = adiada<{ gradeId: number }>();
    const { res, r } = respostaFalsa();
    iniciarJob(res, 1, () => tarefa.promessa);
    const { jobId } = r.body as { jobId: string };
    assert.equal(r.status, 202);
    assert.equal(jobs.get(jobId)?.status, "executando");
    tarefa.resolver({ gradeId: 1 });
    await umaVolta();
  });

  test("RNF001 · o andamento da IA aparece no job enquanto roda", async () => {
    const tarefa = adiada<{ gradeId: number }>();
    const { res, r } = respostaFalsa();
    let progresso!: (etapa: string, tentativa: number) => void;
    iniciarJob(res, 1, (p) => { progresso = p; return tarefa.promessa; });
    progresso("Corrigindo os conflitos apontados", 2);
    const job = jobs.get((r.body as { jobId: string }).jobId)!;
    assert.equal(job.etapa, "Corrigindo os conflitos apontados");
    assert.equal(job.tentativa, 2);
    tarefa.resolver({ gradeId: 1 });
    await umaVolta();
  });

  test("RF008 · quando a IA termina, o job fica concluído com o id da grade", async () => {
    const { res, r } = respostaFalsa();
    iniciarJob(res, 1, async () => ({ gradeId: 55 }));
    await umaVolta();
    const job = jobs.get((r.body as { jobId: string }).jobId)!;
    assert.equal(job.status, "concluido");
    assert.equal(job.gradeId, 55);
  });

  test("RNF002 · erro conhecido da IA aparece para o coordenador", async () => {
    const { res, r } = respostaFalsa();
    iniciarJob(res, 1, async () => { throw new GeracaoError("A Didáskaros IA recusou a solicitação."); });
    await umaVolta();
    const job = jobs.get((r.body as { jobId: string }).jobId)!;
    assert.equal(job.status, "erro");
    assert.equal(job.erro, "A Didáskaros IA recusou a solicitação.");
  });

  test("RNF005 · erro inesperado não expõe detalhes internos", async (t) => {
    t.mock.method(console, "error", () => {});
    const { res, r } = respostaFalsa();
    iniciarJob(res, 1, async () => { throw new Error("ECONNRESET 10.0.0.3:443"); });
    await umaVolta();
    assert.equal(jobs.get((r.body as { jobId: string }).jobId)?.erro, "Erro inesperado na Didáskaros IA.");
  });

  test("RNF007 · o job guarda a unidade que pediu a geração", () => {
    const { res, r } = respostaFalsa();
    iniciarJob(res, 9, async () => ({}));
    assert.equal(jobs.get((r.body as { jobId: string }).jobId)?.unidadeId, 9);
  });

  test("RNF001 · jobs com mais de 1 hora são apagados da memória", () => {
    const { res, r } = respostaFalsa();
    iniciarJob(res, 1, async () => ({}));
    const antigo = (r.body as { jobId: string }).jobId;
    jobs.get(antigo)!.iniciadoEm = Date.now() - 61 * 60 * 1000;
    iniciarJob(respostaFalsa().res, 1, async () => ({}));
    assert.equal(jobs.has(antigo), false);
  });
});
