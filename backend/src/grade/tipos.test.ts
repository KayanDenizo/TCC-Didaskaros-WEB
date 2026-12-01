import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { REGRAS_CPS, hhmm, horarios, intervaloAula } from "./tipos.js";

// horarios dos turnos: usados na geracao (RF008) e na visualizacao da grade (RF010)
describe("Horários dos turnos (grade/tipos.ts)", () => {
  test("RF010 · hhmm formata minutos com dois dígitos", () => {
    assert.equal(hhmm(0), "00:00");
    assert.equal(hhmm(7 * 60 + 5), "07:05");
    assert.equal(hhmm(23 * 60 + 59), "23:59");
  });

  test("RF010 · aula da manhã dura 50 minutos e tem intervalo de 20 minutos depois da 3ª aula", () => {
    assert.deepEqual(intervaloAula("MANHA", 0), { inicio: 7 * 60 + 30, fim: 8 * 60 + 20 });
    assert.deepEqual(intervaloAula("MANHA", 2), { inicio: 9 * 60 + 10, fim: 10 * 60 });
    // 4ª aula começa às 10:20, e não às 10:00, por causa do intervalo
    assert.deepEqual(intervaloAula("MANHA", 3), { inicio: 10 * 60 + 20, fim: 11 * 60 + 10 });
  });

  test("RF010 · turno da tarde começa às 13:00", () => {
    assert.deepEqual(horarios("TARDE", 4), ["13:00", "13:50", "14:40", "15:50"]);
  });

  test("RF010 · horários da manhã seguem o padrão da ETEC", () => {
    assert.deepEqual(horarios("MANHA", 6), ["07:30", "08:20", "09:10", "10:20", "11:10", "12:00"]);
  });

  test("RF010 · hora-aula da noite tem 45 minutos", () => {
    assert.deepEqual(horarios("NOITE", 4), ["19:00", "19:45", "20:30", "21:35"]);
    const { inicio, fim } = intervaloAula("NOITE", 0);
    assert.equal(fim - inicio, 45);
  });

  test("RF007 · regras de jornada do CPS estão configuradas", () => {
    assert.equal(REGRAS_CPS.interjornadaMin, 11 * 60);
    assert.equal(REGRAS_CPS.jornadaDiariaMaxMin, 8 * 60);
    assert.equal(REGRAS_CPS.refeicaoMin, 60);
    assert.equal(REGRAS_CPS.aulasSemanaisMax, 30);
  });
});
