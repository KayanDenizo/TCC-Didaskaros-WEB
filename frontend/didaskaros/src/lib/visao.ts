import type { Aula } from "../api/types";

/** jeito de olhar a grade: a semana de uma turma, de um professor ou de uma sala */
export type Modo = "turma" | "professor" | "sala";

const CHAVE: Record<Modo, keyof Aula> = { turma: "turmaId", professor: "professorId", sala: "salaId" };

/** aulas da semana da turma, do professor ou da sala com esse id */
export function aulasDaVisao(aulas: Aula[], modo: Modo, id: number | undefined): Aula[] {
  return aulas.filter((a) => a[CHAVE[modo]] === id);
}

/** aula q cai nesse dia e nessa ordem (undefined = horario vago) */
export function aulaNoHorario(aulas: Aula[], dia: number, ordem: number): Aula | undefined {
  return aulas.find((a) => a.dia === dia && a.ordem === ordem);
}
