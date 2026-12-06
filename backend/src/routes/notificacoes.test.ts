import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { envioSchema, lidasSchema, textoDoAlvo } from "./notificacoes.js";

describe("Notificações (routes/notificacoes.ts)", () => {
  test("RF016 · o texto de pra quem foi junta com vírgula e 'e', e com muita coisa resume", () => {
    assert.equal(textoDoAlvo(["1DS"]), "1DS");
    assert.equal(textoDoAlvo(["1DS", "2DS"]), "1DS e 2DS");
    assert.equal(textoDoAlvo(["1DS", "2DS", "João Silva"]), "1DS, 2DS e João Silva");
    assert.equal(textoDoAlvo(["1DS", "2DS", "3DS", "2INFO", "João Silva", "Ana Lima"]), "1DS, 2DS, 3DS e mais 3");
    assert.equal(textoDoAlvo([]), "");
  });

  test("RF016 · precisa de público, título e mensagem; turmas e pessoas começam vazias", () => {
    const d = envioSchema.parse({ publico: "ALUNO", titulo: "  Sem aula na sexta ", mensagem: "Conselho de classe" });
    assert.deepEqual([d.titulo, d.todos, d.turmaIds, d.pessoaIds, d.enviarEm], ["Sem aula na sexta", false, [], [], undefined]);
    assert.equal(envioSchema.safeParse({ publico: "COORDENADOR", titulo: "a", mensagem: "b" }).success, false);
    assert.equal(envioSchema.safeParse({ publico: "PROFESSOR", titulo: "", mensagem: "b" }).success, false);
    assert.equal(envioSchema.safeParse({ publico: "PROFESSOR", titulo: "a".repeat(81), mensagem: "b" }).success, false);
    assert.equal(envioSchema.safeParse({ publico: "PROFESSOR", titulo: "a", mensagem: "b".repeat(1001) }).success, false);
  });

  test("RF023 · o app marca todas como lidas (corpo vazio) ou só as dos ids, e campo a mais é recusado", () => {
    assert.deepEqual(lidasSchema.parse({}), {});
    assert.deepEqual(lidasSchema.parse({ ids: ["3", 4] }).ids, [3, 4]);
    assert.equal(lidasSchema.safeParse({ ids: [0] }).success, false);
    assert.equal(lidasSchema.safeParse({ tudo: true }).success, false);
  });
});
