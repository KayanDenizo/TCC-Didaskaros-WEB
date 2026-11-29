import { describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Aula } from "../api/types";
import { aulaNoHorario, aulasDaVisao } from "./visao";
import { corDisciplina } from "./cores";
import { DIAS, STATUS_LABEL, dataCurta, iniciais, nomeGrade } from "./format";

const aula = (turmaId: number, professorId: number, salaId: number, dia: number, ordem: number): Aula =>
  ({ turmaId, disciplinaId: 10, professorId, salaId, dia, ordem });

// 1DS (turma 1) com o João (100) na Sala 101 (1000) e 2DS (turma 2) com a Bia (200) no Lab 1 (2000)
const aulas: Aula[] = [aula(1, 100, 1000, 0, 0), aula(1, 200, 2000, 0, 1), aula(2, 100, 1000, 1, 0), aula(2, 200, 2000, 2, 3)];

describe("Visualização da grade por turma, professor e sala (lib/visao.ts)", () => {
  test("RF010 · por turma mostra só as aulas da turma escolhida", () => {
    assert.deepEqual(aulasDaVisao(aulas, "turma", 1), [aulas[0], aulas[1]]);
  });

  test("RF010 · por professor junta as aulas dele em todas as turmas", () => {
    assert.deepEqual(aulasDaVisao(aulas, "professor", 100), [aulas[0], aulas[2]]);
  });

  test("RF010 · por sala mostra a ocupação da sala na semana", () => {
    assert.deepEqual(aulasDaVisao(aulas, "sala", 2000), [aulas[1], aulas[3]]);
  });

  test("RF010 · sem nada selecionado a grade fica vazia", () => {
    assert.deepEqual(aulasDaVisao(aulas, "turma", undefined), []);
  });

  test("RF010 · encontra a aula de um horário e devolve vazio no horário livre", () => {
    assert.equal(aulaNoHorario(aulas, 2, 3), aulas[3]);
    assert.equal(aulaNoHorario(aulas, 4, 0), undefined);
  });

  test("RF010 · a semana tem os 5 dias letivos", () => {
    assert.deepEqual(DIAS, ["Segunda", "Terça", "Quarta", "Quinta", "Sexta"]);
  });
});

describe("Cores e textos da grade (lib/cores.ts, lib/format.ts)", () => {
  test("RF010 · a mesma disciplina tem sempre a mesma cor", () => {
    assert.deepEqual(corDisciplina(7), corDisciplina(7));
  });

  test("RF010 · disciplinas vizinhas têm cores diferentes (12 cores no ciclo)", () => {
    const cores = new Set(Array.from({ length: 12 }, (_, i) => corDisciplina(i).cell));
    assert.equal(cores.size, 12);
    assert.deepEqual(corDisciplina(13), corDisciplina(1));
  });

  test("RF010 · nome da grade mostra turno, semestre e ano", () => {
    assert.equal(nomeGrade({ turno: "MANHA", ano: 2026, semestre: 1 }), "Manhã · 1º sem. 2026");
    assert.equal(nomeGrade({ turno: "NOITE", ano: 2027, semestre: 2 }), "Noite · 2º sem. 2027");
  });

  test("RF017 · status da grade aparece em português", () => {
    assert.deepEqual(STATUS_LABEL, { RASCUNHO: "Rascunho", PUBLICADA: "Publicada", ARQUIVADA: "Arquivada" });
  });

  test("RF010 · iniciais do professor usam o primeiro e o último nome", () => {
    assert.equal(iniciais("Maria Aparecida Costa"), "MC");
    assert.equal(iniciais("  joão  "), "J");
  });

  test("RF010 · data vinda do banco (AAAA-MM-DD HH:MM:SS) é mostrada em português", () => {
    assert.match(dataCurta("2026-11-16 14:30:00"), /^16 de nov\.?,? 14:30$/);
  });
});
