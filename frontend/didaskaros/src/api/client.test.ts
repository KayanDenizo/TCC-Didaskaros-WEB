import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { AxiosError, type AxiosResponse } from "axios";
import { campoDoErro, mensagemErro } from "./client";

const comResposta = (status: number, data: unknown) =>
  new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, { status, data } as AxiosResponse);

describe("Mensagens de erro da API na tela (api/client.ts)", () => {
  test("RNF002 · mostra a mensagem que o backend mandou", () => {
    assert.equal(mensagemErro(comResposta(409, { erro: "Já existe um registro com esses dados." })), "Já existe um registro com esses dados.");
  });

  test("RNF002 · sem resposta do servidor avisa que o backend pode estar fora", () => {
    assert.equal(mensagemErro(new AxiosError("Network Error", "ERR_NETWORK")), "Não foi possível falar com o servidor. O backend está rodando?");
  });

  test("RNF002 · resposta sem mensagem e erro desconhecido viram aviso genérico", () => {
    assert.equal(mensagemErro(comResposta(500, "<html>Erro</html>")), "Algo deu errado. Tente novamente.");
    assert.equal(mensagemErro(new TypeError("x is undefined")), "Algo deu errado. Tente novamente.");
  });
});

describe("Campo apontado pela API (api/client.ts)", () => {
  test("RF001 · devolve o campo que a API marcou como errado", () => {
    assert.equal(campoDoErro(comResposta(409, { erro: "Este CPF já está cadastrado em outra conta.", campo: "cpf" })), "cpf");
  });

  test("RF001 · sem campo na resposta, não aponta nenhum", () => {
    assert.equal(campoDoErro(comResposta(401, { erro: "E-mail ou senha incorretos." })), undefined);
    assert.equal(campoDoErro(new AxiosError("Network Error", "ERR_NETWORK")), undefined);
  });
});
