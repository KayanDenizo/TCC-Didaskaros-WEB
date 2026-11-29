import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { disciplinaSchema, preferenciasValidas, professorSchema, salaSchema, turmaSchema } from "./cadastros.js";

const ok = (r: { success: boolean }) => assert.equal(r.success, true);
const recusa = (r: { success: boolean }) => assert.equal(r.success, false);

describe("Cadastro de disciplinas e salas (routes/cadastros.ts)", () => {
  test("RF004 · disciplina precisa de nome, sigla de até 12 letras e se exige laboratório", () => {
    ok(disciplinaSchema.safeParse({ nome: "Banco de Dados", sigla: "BD", exigeLaboratorio: true }));
    recusa(disciplinaSchema.safeParse({ nome: "Banco de Dados", sigla: "BANCODEDADOS1", exigeLaboratorio: true }));
    recusa(disciplinaSchema.safeParse({ nome: "Banco de Dados", sigla: "BD" }));
  });

  test("RF004 · espaços nas pontas do nome são removidos", () => {
    assert.equal(disciplinaSchema.parse({ nome: "  Física  ", sigla: " FIS ", exigeLaboratorio: false }).nome, "Física");
  });

  test("RF006 · sala precisa ser SALA ou LABORATORIO", () => {
    ok(salaSchema.safeParse({ nome: "Lab 1", tipo: "LABORATORIO", capacidade: 40 }));
    recusa(salaSchema.safeParse({ nome: "Auditório", tipo: "AUDITORIO", capacidade: 100 }));
  });

  test("RF006 · capacidade da sala é um número inteiro positivo", () => {
    recusa(salaSchema.safeParse({ nome: "Sala 1", tipo: "SALA", capacidade: 0 }));
    recusa(salaSchema.safeParse({ nome: "Sala 1", tipo: "SALA", capacidade: 30.5 }));
    recusa(salaSchema.safeParse({ nome: "Sala 1", tipo: "SALA", capacidade: "30" }));
  });
});

const professor = { nome: "João Pereira", email: "joao@etec.sp.gov.br" };

describe("Cadastro de professores (routes/cadastros.ts)", () => {
  test("RF003 · professor só com nome e e-mail recebe os valores padrão", () => {
    const p = professorSchema.parse(professor);
    assert.equal(p.contrato, "INDETERMINADO");
    assert.equal(p.pontuacaoCps, 0);
    assert.deepEqual([p.disciplinaIds, p.indisponibilidades, p.preferencias, p.compromissosExternos], [[], [], [], []]);
  });

  test("RF003 · contrato só pode ser determinado ou indeterminado", () => {
    ok(professorSchema.safeParse({ ...professor, contrato: "DETERMINADO" }));
    recusa(professorSchema.safeParse({ ...professor, contrato: "EVENTUAL" }));
  });

  test("RF007 · indisponibilidade precisa estar dentro da semana (segunda a sexta)", () => {
    ok(professorSchema.safeParse({ ...professor, indisponibilidades: [{ turno: "NOITE", dia: 4, ordem: 0 }] }));
    recusa(professorSchema.safeParse({ ...professor, indisponibilidades: [{ turno: "NOITE", dia: 5, ordem: 0 }] }));
    recusa(professorSchema.safeParse({ ...professor, indisponibilidades: [{ turno: "MADRUGADA", dia: 0, ordem: 0 }] }));
  });

  test("RF007 · compromisso externo precisa terminar depois de começar", () => {
    const r = professorSchema.safeParse({ ...professor, compromissosExternos: [{ dia: 1, inicio: "14:00", fim: "13:00" }] });
    recusa(r);
    assert.equal(r.error?.issues[0].message, "O compromisso precisa terminar depois de começar.");
  });

  test("RF007 · horário do compromisso precisa estar no formato HH:MM", () => {
    const r = professorSchema.safeParse({ ...professor, compromissosExternos: [{ dia: 1, inicio: "25:00", fim: "26:00" }] });
    recusa(r);
    assert.equal(r.error?.issues[0].message, "Hora inválida (use HH:MM).");
  });

  test("RF007 · preferência no mesmo horário de uma indisponibilidade é descartada", () => {
    const prefs = preferenciasValidas({
      indisponibilidades: [{ turno: "MANHA", dia: 0, ordem: 0 }],
      preferencias: [
        { turno: "MANHA", dia: 0, ordem: 0, tipo: "PREFERE" },
        { turno: "MANHA", dia: 0, ordem: 1, tipo: "PREFERE" },
        { turno: "NOITE", dia: 0, ordem: 0, tipo: "EVITAR" },
      ],
    });
    assert.deepEqual(prefs.map((p) => `${p.turno}:${p.dia}:${p.ordem}`), ["MANHA:0:1", "NOITE:0:0"]);
  });
});

const turma = { codigo: "1DS", curso: "Desenvolvimento de Sistemas", turno: "MANHA", qtdAlunos: 40 };

describe("Cadastro de turmas e carga horária (routes/cadastros.ts)", () => {
  test("RF005 · turma com carga horária é aceita", () => {
    ok(turmaSchema.safeParse({ ...turma, cargas: [{ disciplinaId: 1, aulasSemanais: 4, professorId: null }] }));
  });

  test("RF005 · turno precisa ser manhã, tarde ou noite", () => {
    recusa(turmaSchema.safeParse({ ...turma, turno: "INTEGRAL" }));
  });

  test("RF004 · aulas semanais por disciplina ficam entre 1 e 20", () => {
    const carga = (aulasSemanais: number) => turmaSchema.safeParse({ ...turma, cargas: [{ disciplinaId: 1, aulasSemanais, professorId: null }] });
    recusa(carga(0));
    ok(carga(1));
    ok(carga(20));
    recusa(carga(21));
  });

  test("RF005 · quantidade de alunos precisa ser positiva", () => {
    recusa(turmaSchema.safeParse({ ...turma, qtdAlunos: 0 }));
  });
});
