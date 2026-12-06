import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { alunoSchema, disciplinaSchema, preferenciasValidas, professorSchema, salaSchema, turmaSchema } from "./cadastros.js";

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

describe("Cadastro de alunos (routes/cadastros.ts)", () => {
  const aluno = { rm: "24001", cpf: "111.444.777-35", nome: "Gabriel Souza", email: "gabriel.souza@etec.sp.gov.br", turmaIds: [1, 2] };

  test("RF001 · aluno com RM, CPF, nome, e-mail e turmas é aceito, e o CPF fica só com números", () => {
    assert.equal(alunoSchema.parse(aluno).cpf, "11144477735");
    ok(alunoSchema.safeParse({ ...aluno, turmaIds: undefined }));
  });

  test("RF001 · RM tem só números e no máximo 5", () => {
    recusa(alunoSchema.safeParse({ ...aluno, rm: "24A01" }));
    recusa(alunoSchema.safeParse({ ...aluno, rm: "240011" }));
    ok(alunoSchema.safeParse({ ...aluno, rm: "7" }));
  });

  test("RF001 · CPF com dígito verificador errado é recusado", () => {
    recusa(alunoSchema.safeParse({ ...aluno, cpf: "111.444.777-36" }));
    recusa(alunoSchema.safeParse({ ...aluno, cpf: "111.111.111-11" }));
  });

  test("RF001 · nome e e-mail respeitam o tamanho das colunas do banco (100)", () => {
    recusa(alunoSchema.safeParse({ ...aluno, nome: "A".repeat(101) }));
    recusa(alunoSchema.safeParse({ ...aluno, email: `${"a".repeat(95)}@etec.sp.gov.br` }));
  });

  test("RF002 · senha do app é opcional (em branco mantém a atual), mas se vier tem de 6 a 72 caracteres", () => {
    assert.equal(alunoSchema.parse(aluno).senha, "");
    ok(alunoSchema.safeParse({ ...aluno, senha: "" }));
    ok(alunoSchema.safeParse({ ...aluno, senha: "123456" }));
    recusa(alunoSchema.safeParse({ ...aluno, senha: "12345" }));
    recusa(alunoSchema.safeParse({ ...aluno, senha: "a".repeat(73) }));
  });
});

describe("Pontuação CPS do professor (routes/cadastros.ts)", () => {
  const prof = { nome: "João Silva", email: "joao.silva@etec.sp.gov.br" };

  test("RF003 · pontuação com casas decimais é aceita e vai até 9999,99 (DECIMAL(6,2) no banco)", () => {
    assert.equal(professorSchema.parse({ ...prof, pontuacaoCps: 92.5 }).pontuacaoCps, 92.5);
    ok(professorSchema.safeParse({ ...prof, pontuacaoCps: 9999.99 }));
    recusa(professorSchema.safeParse({ ...prof, pontuacaoCps: 10000 }));
    recusa(professorSchema.safeParse({ ...prof, pontuacaoCps: -1 }));
  });
});

describe("Login do professor no app (routes/cadastros.ts)", () => {
  const prof = { nome: "João Silva", email: "joao.silva@etec.sp.gov.br" };

  test("RF002 · RM só com números e senha do app de pelo menos 6 caracteres", () => {
    const p = professorSchema.parse({ ...prof, rm: " 1001 ", senha: "didaskaros" });
    assert.deepEqual([p.rm, p.senha], ["1001", "didaskaros"]);
    recusa(professorSchema.safeParse({ ...prof, rm: "10A1" }));
    recusa(professorSchema.safeParse({ ...prof, rm: "1".repeat(21) }));
    recusa(professorSchema.safeParse({ ...prof, senha: "12345" }));
  });

  test("RF002 · RM e senha podem ficar em branco (senha em branco na edição mantém a atual)", () => {
    const p = professorSchema.parse(prof);
    assert.deepEqual([p.rm, p.senha], ["", ""]);
    ok(professorSchema.safeParse({ ...prof, rm: "", senha: "" }));
  });
});
