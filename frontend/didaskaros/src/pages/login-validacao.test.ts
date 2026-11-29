import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { destinoDepoisDoLogin, validarLogin } from "./login-validacao";

describe("Validação da tela de login (pages/login-validacao.ts)", () => {
  test("RF002 · e-mail e senha preenchidos passam", () => {
    assert.deepEqual(validarLogin("maria.costa@etec.sp.gov.br", "didaskaros123"), {});
  });

  test("RF002 · campos vazios pedem o e-mail e a senha", () => {
    assert.deepEqual(validarLogin("  ", ""), { email: "Informe seu e-mail institucional.", senha: "Informe sua senha." });
  });

  test("RF002 · e-mail sem domínio é recusado antes de chamar a API", () => {
    assert.match(validarLogin("maria.costa", "x").email ?? "", /não está completo/);
    assert.match(validarLogin("maria@etec", "x").email ?? "", /não está completo/);
  });
});

describe("Para onde ir depois do login (pages/login-validacao.ts)", () => {
  test("RF002 · volta para a página que a pessoa tentou abrir", () => {
    assert.equal(destinoDepoisDoLogin("/grades?id=3"), "/grades?id=3");
  });

  test("RF002 · sem página de origem, vai para o painel", () => {
    assert.equal(destinoDepoisDoLogin(undefined), "/painel");
    assert.equal(destinoDepoisDoLogin("/"), "/painel");
    assert.equal(destinoDepoisDoLogin("/login"), "/painel");
  });

  test("RNF005 · não redireciona para outro site", () => {
    assert.equal(destinoDepoisDoLogin("//site-falso.com/painel"), "/painel");
    assert.equal(destinoDepoisDoLogin("https://site-falso.com"), "/painel");
  });
});
