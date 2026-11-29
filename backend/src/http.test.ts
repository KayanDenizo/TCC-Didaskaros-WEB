import { describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Request, Response } from "express";
import { z } from "zod";
import { HttpError, errorHandler, idParam, parse } from "./http.js";

/** response falso: guarda o status e o json q o handler mandou */
function respostaFalsa() {
  const r = { status: 0, body: undefined as unknown };
  const res = {
    status(s: number) { r.status = s; return this; },
    json(b: unknown) { r.body = b; return this; },
  } as unknown as Response;
  return { res, r };
}

const tratar = (err: unknown) => {
  const { res, r } = respostaFalsa();
  errorHandler(err, {} as Request, res, () => {});
  return r;
};

describe("Validação de entrada (http.ts)", () => {
  const schema = z.object({ nome: z.string().min(3), capacidade: z.number().int().positive() });

  test("RNF002 · dado válido passa e volta já tipado", () => {
    assert.deepEqual(parse(schema, { nome: "Lab 1", capacidade: 30 }), { nome: "Lab 1", capacidade: 30 });
  });

  test("RNF002 · dado inválido vira erro 400 dizendo qual campo está errado", () => {
    assert.throws(() => parse(schema, { nome: "Lab 1", capacidade: -2 }), (e: unknown) =>
      e instanceof HttpError && e.status === 400 && e.message.startsWith("capacidade:"));
  });

  test("RNF002 · id da URL é convertido para número e precisa ser positivo", () => {
    assert.deepEqual(parse(idParam, { id: "42" }), { id: 42 });
    assert.throws(() => parse(idParam, { id: "abc" }), HttpError);
    assert.throws(() => parse(idParam, { id: "0" }), HttpError);
  });
});

describe("Tratamento de erros da API (http.ts)", () => {
  test("RNF002 · HttpError mantém o status e a mensagem", () => {
    assert.deepEqual(tratar(new HttpError(404, "Grade não encontrada.")), { status: 404, body: { erro: "Grade não encontrada." } });
  });

  test("RF001 · registro duplicado no banco vira 409", () => {
    const r = tratar(Object.assign(new Error("dup"), { code: "ER_DUP_ENTRY" }));
    assert.equal(r.status, 409);
    assert.deepEqual(r.body, { erro: "Já existe um registro com esses dados." });
  });

  test("RF004 · excluir registro usado em uma grade vira 409 com explicação", () => {
    const r = tratar(Object.assign(new Error("fk"), { code: "ER_ROW_IS_REFERENCED_2" }));
    assert.equal(r.status, 409);
    assert.match((r.body as { erro: string }).erro, /está em uso/);
  });

  test("RNF002 · corpo que não é JSON válido vira 400", () => {
    assert.equal(tratar({ type: "entity.parse.failed" }).status, 400);
  });

  test("RNF002 · corpo acima de 1 MB vira 413", () => {
    assert.equal(tratar({ type: "entity.too.large" }).status, 413);
  });

  test("RNF009 · banco de dados fora do ar vira 503 com orientação", () => {
    const r = tratar(Object.assign(new Error("conn"), { code: "ECONNREFUSED" }));
    assert.equal(r.status, 503);
    assert.match((r.body as { erro: string }).erro, /MySQL/);
  });

  test("RNF005 · erro inesperado vira 500 sem expor detalhes internos", (t) => {
    t.mock.method(console, "error", () => {});
    const r = tratar(new Error("SELECT * FROM coordenador falhou na linha 3"));
    assert.deepEqual(r, { status: 500, body: { erro: "Erro interno no servidor." } });
  });
});
