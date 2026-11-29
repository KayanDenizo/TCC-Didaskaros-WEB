import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { descreverMudancas, moverAula, simularDestinos } from "./edicao.js";
import { metricas, validarGrade, verificarViabilidade } from "./validador.js";
import type { Aula, DadosGeracao, Ocupacao } from "./tipos.js";

const semExtras = { contrato: "INDETERMINADO" as const, preferidos: [], evitar: [], ocupacoes: [], aulasEmOutrosTurnos: 0 };

// duas turmas, duas disciplinas (uma de lab), dois professores, uma sala e um lab
const dados: DadosGeracao = {
  turno: "MANHA",
  aulasPorDia: 2,
  turmas: [
    { id: 1, codigo: "1DS", qtdAlunos: 30, cargas: [{ disciplinaId: 10, aulasSemanais: 2, professorId: null }, { disciplinaId: 20, aulasSemanais: 1, professorId: 200 }] },
    { id: 2, codigo: "2DS", qtdAlunos: 30, cargas: [{ disciplinaId: 10, aulasSemanais: 1, professorId: null }] },
  ],
  disciplinas: [
    { id: 10, nome: "Matemática", exigeLaboratorio: false },
    { id: 20, nome: "Banco de Dados", exigeLaboratorio: true },
  ],
  professores: [
    { id: 100, nome: "João", pontuacaoCps: 10, disciplinaIds: [10], indisponiveis: [{ dia: 4, ordem: 0 }], ...semExtras },
    { id: 200, nome: "Bia", pontuacaoCps: 10, disciplinaIds: [20, 10], indisponiveis: [], ...semExtras },
  ],
  salas: [
    { id: 1000, nome: "Sala 101", tipo: "SALA", capacidade: 40 },
    { id: 2000, nome: "Lab 1", tipo: "LABORATORIO", capacidade: 40 },
  ],
  preferencias: [],
};

const valida: Aula[] = [
  { turmaId: 1, disciplinaId: 10, professorId: 100, salaId: 1000, dia: 0, ordem: 0 },
  { turmaId: 1, disciplinaId: 10, professorId: 100, salaId: 1000, dia: 1, ordem: 0 },
  { turmaId: 1, disciplinaId: 20, professorId: 200, salaId: 2000, dia: 0, ordem: 1 },
  { turmaId: 2, disciplinaId: 10, professorId: 100, salaId: 1000, dia: 0, ordem: 1 },
];

const regras = (aulas: Aula[], d: DadosGeracao = dados) => validarGrade(d, aulas).map((v) => v.regra);
const trocar = (i: number, mudanca: Partial<Aula>) => valida.map((a, j) => (j === i ? { ...a, ...mudanca } : a));

describe("Validador de conflitos da grade (grade/validador.ts)", () => {
  test("RF008 · grade correta não tem violações", () => {
    assert.deepEqual(validarGrade(dados, valida), []);
  });

  test("RF012 · detecta professor em duas turmas ao mesmo tempo", () => {
    assert.ok(regras(trocar(3, { ordem: 0, salaId: 2000 })).includes("conflito-professor"));
  });

  test("RF012 · detecta sala ocupada por duas turmas", () => {
    assert.ok(regras(trocar(3, { professorId: 200, dia: 0, ordem: 0 })).includes("conflito-sala"));
  });

  test("RF012 · detecta turma com duas aulas no mesmo horário", () => {
    assert.ok(regras(trocar(1, { dia: 0, ordem: 1, salaId: 1000 })).includes("conflito-turma"));
  });

  test("RF004 · detecta carga horária incompleta", () => {
    assert.ok(regras(valida.slice(1)).includes("carga"));
  });

  test("RF006 · detecta disciplina de laboratório fora do laboratório", () => {
    assert.ok(regras(trocar(2, { salaId: 1000, dia: 2 })).includes("laboratorio"));
  });

  test("RF006 · detecta sala sem lugares para todos os alunos", () => {
    const salaPequena = { ...dados, salas: dados.salas.map((s) => (s.id === 1000 ? { ...s, capacidade: 25 } : s)) };
    const v = validarGrade(salaPequena, valida).filter((x) => x.regra === "capacidade");
    assert.ok(v.length > 0);
    assert.match(v[0].mensagem, /Sala 101 \(25 lugares\) não comporta/);
  });

  test("RF003 · detecta professor não habilitado e atribuição fixa desrespeitada", () => {
    const r = regras(trocar(2, { professorId: 100 }));
    assert.ok(r.includes("habilitacao"));
    assert.ok(r.includes("atribuicao"));
  });

  test("RF007 · detecta horário em que o professor está indisponível", () => {
    assert.ok(regras(trocar(1, { dia: 4, ordem: 0 })).includes("indisponibilidade"));
  });

  test("RF005 · detecta disciplina dividida entre professores", () => {
    assert.ok(regras(trocar(1, { professorId: 200 })).includes("professor-unico"));
  });

  test("RF012 · detecta aula fora da grade de horários", () => {
    assert.ok(regras(trocar(1, { ordem: 5 })).includes("horario"));
  });

  test("RF012 · detecta aula com turma, professor ou sala inexistente", () => {
    assert.ok(regras([...valida, { turmaId: 99, disciplinaId: 10, professorId: 100, salaId: 1000, dia: 3, ordem: 0 }]).includes("referencia"));
  });

  test("RF012 · as mensagens dizem o dia e a aula do conflito", () => {
    const [v] = validarGrade(dados, trocar(1, { dia: 4, ordem: 0 })).filter((x) => x.regra === "indisponibilidade");
    assert.equal(v.mensagem, "João está indisponível em Sexta, 1ª aula (1DS).");
  });
});

// regras de jornada do CPS
// na grade "valida" o João (100) dá aula segunda das 07:30 às 09:10 e terça das 07:30 às 08:20

const h = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));
const ocupacao = (dia: number, inicio: string, fim: string, origem = "aula no turno da noite"): Ocupacao =>
  ({ dia, inicio: h(inicio), fim: h(fim), minutosContados: h(fim) - h(inicio), origem });
const comJoao = (extra: Partial<DadosGeracao["professores"][number]>): DadosGeracao =>
  ({ ...dados, professores: dados.professores.map((p) => (p.id === 100 ? { ...p, ...extra } : p)) });
const regrasCom = (extra: Partial<DadosGeracao["professores"][number]>) => validarGrade(comJoao(extra), valida).map((v) => v.regra);

describe("Regras de jornada do CPS (grade/validador.ts)", () => {
  test("RF007 · detecta aula em horário de compromisso em outra unidade", () => {
    assert.deepEqual(regrasCom({ ocupacoes: [ocupacao(0, "07:00", "08:00", "aulas na ETEC Vila Nova")] }), ["compromisso-externo"]);
  });

  test("RF007 · detecta interjornada menor que 11 horas", () => {
    // termina 23:00 na segunda e volta 07:30 na terça: só 8h30 de descanso
    assert.deepEqual(regrasCom({ ocupacoes: [ocupacao(0, "22:00", "23:00")] }), ["interjornada"]);
  });

  test("RF007 · detecta mais de 8 horas de trabalho no dia", () => {
    assert.deepEqual(regrasCom({ ocupacoes: [ocupacao(0, "13:00", "20:00")] }), ["jornada-diaria"]);
  });

  test("RF007 · detecta dia acima de 6 horas sem pausa de refeição", () => {
    assert.deepEqual(regrasCom({ ocupacoes: [ocupacao(0, "09:20", "14:00")] }), ["refeicao"]);
    assert.deepEqual(regrasCom({ ocupacoes: [ocupacao(0, "10:10", "14:50")] }), []);
  });

  test("RF007 · detecta limite semanal de aulas somando os outros turnos", () => {
    assert.deepEqual(regrasCom({ aulasEmOutrosTurnos: 28 }), ["limite-semanal"]);
    assert.deepEqual(regrasCom({ aulasEmOutrosTurnos: 27 }), []);
  });
});

describe("Viabilidade antes de gerar (grade/validador.ts)", () => {
  test("RF008 · cadastros completos não têm impedimentos", () => {
    assert.deepEqual(verificarViabilidade(dados), []);
  });

  test("RF008 · turma com mais aulas do que horários no turno", () => {
    const cheio = { ...dados, aulasPorDia: 1, turmas: [{ ...dados.turmas[0], cargas: [{ disciplinaId: 10, aulasSemanais: 6, professorId: null }] }] };
    assert.match(verificarViabilidade(cheio).join(), /6 aulas semanais, mas o turno só tem 5 horários/);
  });

  test("RF008 · turno sem turmas e unidade sem salas", () => {
    const p = verificarViabilidade({ ...dados, turmas: [], salas: [] });
    assert.ok(p.includes("Não há turmas cadastradas neste turno."));
    assert.ok(p.includes("Não há salas cadastradas."));
  });

  test("RF005 · turma sem carga horária cadastrada", () => {
    const semCarga = { ...dados, turmas: [{ ...dados.turmas[1], cargas: [] }] };
    assert.deepEqual(verificarViabilidade(semCarga), ["2DS não tem carga horária cadastrada."]);
  });

  test("RF006 · nenhuma sala comporta a turma", () => {
    const grande = { ...dados, turmas: [{ ...dados.turmas[1], qtdAlunos: 45 }] };
    assert.deepEqual(verificarViabilidade(grande), ["Nenhuma sala comporta os 45 alunos da 2DS."]);
  });

  test("RF006 · disciplina de laboratório sem laboratório cadastrado", () => {
    const semLab = { ...dados, salas: dados.salas.filter((s) => s.tipo === "SALA") };
    assert.deepEqual(verificarViabilidade(semLab), ["Banco de Dados exige laboratório, mas não há laboratório cadastrado."]);
  });

  test("RF003 · disciplina sem nenhum professor habilitado", () => {
    const semHabilitado = { ...dados, professores: dados.professores.map((p) => ({ ...p, disciplinaIds: p.disciplinaIds.filter((d) => d !== 10) })) };
    const p = verificarViabilidade(semHabilitado);
    assert.ok(p.includes("Nenhum professor habilitado para Matemática (1DS)."));
    assert.ok(p.includes("Nenhum professor habilitado para Matemática (2DS)."));
  });

  test("RF007 · aulas atribuídas acima do limite semanal", () => {
    const bia = { ...dados, professores: dados.professores.map((p) => (p.id === 200 ? { ...p, aulasEmOutrosTurnos: 30 } : p)) };
    assert.match(verificarViabilidade(bia).join(), /Bia tem 31 aulas/);
  });

  test("RF008 · o mesmo problema não aparece repetido", () => {
    const semLab = { ...dados, salas: dados.salas.filter((s) => s.tipo === "SALA"), turmas: [dados.turmas[0], { ...dados.turmas[0], id: 3, codigo: "3DS" }] };
    const p = verificarViabilidade(semLab);
    assert.equal(p.filter((x) => x.includes("exige laboratório")).length, 1);
  });
});

describe("Métricas de qualidade da grade (grade/validador.ts)", () => {
  test("RF008 · conta janelas de turma e de professor", () => {
    const comJanela: Aula[] = [
      { turmaId: 1, disciplinaId: 10, professorId: 100, salaId: 1000, dia: 0, ordem: 0 },
      { turmaId: 1, disciplinaId: 10, professorId: 100, salaId: 1000, dia: 0, ordem: 2 },
    ];
    assert.deepEqual(metricas(comJanela), { janelasTurmas: 1, janelasProfessores: 1 });
  });

  test("RF008 · grade sem horários vagos tem zero janelas", () => {
    assert.deepEqual(metricas(valida), { janelasTurmas: 0, janelasProfessores: 0 });
  });
});

// edicao manual (arrastar e soltar)

test("marca as duas aulas envolvidas num conflito", () => {
  const porAula = new Map<number, string[]>();
  validarGrade(dados, trocar(3, { ordem: 0, salaId: 2000 }), porAula);
  assert.deepEqual([...porAula.keys()].sort(), [0, 3]);
  assert.match(porAula.get(0)!.join(), /João está em 2DS e 1DS ao mesmo tempo/);
});

test("mover para horário vago só muda a aula arrastada", () => {
  const movida = moverAula(valida, 1, 2, 0, "turmaId");
  assert.deepEqual(movida[1], { ...valida[1], dia: 2, ordem: 0 });
  assert.deepEqual(movida.filter((_, i) => i !== 1), valida.filter((_, i) => i !== 1));
  assert.equal(moverAula(valida, 1, 1, 0, "turmaId"), valida);
});

test("soltar sobre outra aula do mesmo quadro troca as duas", () => {
  const trocada = moverAula(valida, 0, 0, 1, "turmaId");
  assert.deepEqual([trocada[0].dia, trocada[0].ordem], [0, 1]);
  assert.deepEqual([trocada[2].dia, trocada[2].ordem], [0, 0]);
  assert.deepEqual(trocada[3], valida[3]); // a 2DS tb ta nesse horario, mas eh outro quadro
});

test("simula os destinos de uma aula e aponta só os conflitos novos", () => {
  const { conflitosAtuais, destinos } = simularDestinos(dados, valida, 1, "turmaId");
  const em = (dia: number, ordem: number) => destinos.find((d) => d.dia === dia && d.ordem === ordem)!;
  assert.equal(conflitosAtuais, 0);
  assert.equal(destinos.length, 9); // 10 horarios menos o atual
  assert.deepEqual(em(2, 0).novos, []);
  assert.match(em(4, 0).novos.join(), /indisponível/);
  assert.match(em(0, 1).novos.join(), /João está em/); // troca com BD e choca com a 2DS
});

test("descreve as mudanças com nomes e horários", () => {
  assert.deepEqual(descreverMudancas(dados, valida, moverAula(valida, 1, 2, 0, "turmaId")),
    ["1DS · Matemática (João): de Terça, 1ª aula (07:30) para Quarta, 1ª aula (07:30)"]);
  assert.deepEqual(descreverMudancas(dados, valida, valida), []);
});
