import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { disponibilidadeSchema, disponiveisDasSelecoes, indisponiveisDe, selecoesDosDisponiveis } from "./app-mobile.js";

// o quadro do app tem 3 turnos x 5 dias x 6 aulas
const TOTAL = 3 * 5 * 6;

describe("Disponibilidade vinda do app (routes/app-mobile.ts)", () => {
  test("RF020 · o que não está marcado como disponível vira indisponível", () => {
    const livres = [{ turno: "MANHA", dia: 0, ordem: 0 }, { turno: "NOITE", dia: 4, ordem: 5 }] as const;
    const bloqueados = indisponiveisDe(disponibilidadeSchema.parse({ disponiveis: livres }));
    assert.equal(bloqueados.length, TOTAL - 2);
    assert.ok(!bloqueados.some((s) => s.turno === "MANHA" && s.dia === 0 && s.ordem === 0));
    assert.ok(bloqueados.some((s) => s.turno === "MANHA" && s.dia === 0 && s.ordem === 1));
  });

  test("RF020 · nada disponível bloqueia a semana toda; tudo disponível não bloqueia nada", () => {
    assert.equal(indisponiveisDe({ disponiveis: [] }).length, TOTAL);
    const todos = indisponiveisDe({ disponiveis: [] });
    assert.deepEqual(indisponiveisDe({ disponiveis: todos }), []);
  });

  test("RF020 · lista de indisponíveis também é aceita, sem repetir horário", () => {
    const d = disponibilidadeSchema.parse({ indisponiveis: [{ turno: "TARDE", dia: 2, ordem: 3 }, { turno: "TARDE", dia: 2, ordem: 3 }] });
    assert.deepEqual(indisponiveisDe(d), [{ turno: "TARDE", dia: 2, ordem: 3 }]);
  });

  test("RF020 · sábado, aula 7, turno desconhecido ou os dois campos juntos são recusados", () => {
    for (const ruim of [
      { disponiveis: [{ turno: "MANHA", dia: 5, ordem: 0 }] },
      { disponiveis: [{ turno: "MANHA", dia: 0, ordem: 6 }] },
      { disponiveis: [{ turno: "MADRUGADA", dia: 0, ordem: 0 }] },
      { disponiveis: [], indisponiveis: [] },
      {},
    ]) {
      assert.equal(disponibilidadeSchema.safeParse(ruim).success, false, JSON.stringify(ruim));
    }
  });

  test("RF020 · entende as marcações da tela Informações do app (ex: IIIs = 3ª aula da manhã de segunda)", () => {
    const selecoes = ["segunda", "manhaS", "Is", "IIIs", "Quinta", "noiteQi", "XVIIIqi", "tardeQi", "VIIqi"];
    assert.deepEqual(disponiveisDasSelecoes(selecoes), [
      { turno: "MANHA", dia: 0, ordem: 0 }, { turno: "MANHA", dia: 0, ordem: 2 },
      { turno: "TARDE", dia: 3, ordem: 0 }, { turno: "NOITE", dia: 3, ordem: 5 },
    ]);
    assert.equal(indisponiveisDe(disponibilidadeSchema.parse({ selecoes })).length, TOTAL - 4);
  });

  test("RF020 · horário marcado num dia ou turno que o professor fechou no app não conta", () => {
    // marcou a 1a aula de terca mas fechou a caixinha da manha de terca
    assert.deepEqual(disponiveisDasSelecoes(["Terça", "It"]), []);
    // fechou o dia inteiro
    assert.deepEqual(disponiveisDasSelecoes(["manhaSx", "Isx"]), []);
  });

  test("RF020 · devolve pro app no mesmo formato, e ida e volta dá o mesmo resultado", () => {
    const livres = [{ turno: "MANHA", dia: 1, ordem: 3 }, { turno: "NOITE", dia: 4, ordem: 0 }] as const;
    const selecoes = selecoesDosDisponiveis([...livres]);
    assert.deepEqual(selecoes.sort(), ["IVt", "Sexta", "Terça", "XIIIsx", "manhaT", "noiteSx"].sort());
    assert.deepEqual(disponiveisDasSelecoes(selecoes), livres);
  });
});
