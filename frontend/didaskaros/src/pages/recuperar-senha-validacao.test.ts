import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { erroEmail } from "./login-validacao";
import { digitosDoCodigo, erroCodigo, mascararEmail, relogio, validarNovaSenha } from "./recuperar-senha-validacao";

describe("Validação da recuperação de senha (pages/recuperar-senha-validacao.ts)", () => {
  test("RF014 · o e-mail aparece mascarado na tela do código", () => {
    assert.equal(mascararEmail("maria.costa@etec.sp.gov.br"), "ma•••@etec.sp.gov.br");
    assert.equal(mascararEmail(" jo@etec.sp.gov.br "), "j•••@etec.sp.gov.br");
    assert.equal(mascararEmail("a@b.com"), "a•••@b.com");
  });

  test("RF014 · o passo 1 usa a mesma regra de e-mail do login", () => {
    assert.equal(erroEmail(""), "Informe seu e-mail institucional.");
    assert.match(erroEmail("maria@etec") ?? "", /não está completo/);
    assert.equal(erroEmail("maria.costa@etec.sp.gov.br"), undefined);
  });

  test("RF014 · colar o código com espaço, traço ou texto em volta fica só com os 6 números", () => {
    assert.equal(digitosDoCodigo("482 913"), "482913");
    assert.equal(digitosDoCodigo("Seu código: 482-913."), "482913");
    assert.equal(digitosDoCodigo("4829137"), "482913");
    assert.equal(digitosDoCodigo("abc"), "");
  });

  test("RF014 · código vazio ou incompleto não chega a ir pra API", () => {
    assert.equal(erroCodigo(""), "Digite o código que chegou no e-mail.");
    assert.equal(erroCodigo("48291"), "O código tem 6 números.");
    assert.equal(erroCodigo("482913"), undefined);
  });

  test("RF014 · senha nova precisa ter de 8 a 72 caracteres e ser repetida igual", () => {
    assert.deepEqual(validarNovaSenha("Nova2026senha", "Nova2026senha"), {});
    assert.deepEqual(validarNovaSenha("", ""), { senha: "Crie a senha nova.", repetir: "Repita a senha nova." });
    assert.equal(validarNovaSenha("1234567", "1234567").senha, "A senha precisa ter pelo menos 8 caracteres.");
    assert.equal(validarNovaSenha("a".repeat(73), "a".repeat(73)).senha, "A senha pode ter no máximo 72 caracteres.");
    assert.equal(validarNovaSenha("Nova2026senha", "nova2026senha").repetir, "As senhas não são iguais.");
  });

  test("RF014 · a contagem pra pedir outro código aparece como relógio", () => {
    assert.equal(relogio(60), "1:00");
    assert.equal(relogio(42), "0:42");
    assert.equal(relogio(5), "0:05");
  });
});
