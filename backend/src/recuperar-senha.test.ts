import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { LimiteTentativas } from "./auth.js";
import { escaparHtml } from "./email.js";
import {
  conferirCodigoSchema, emailDoCodigo, emailSenhaAlterada, gerarCodigo, hashCodigo, hashToken, mesmoHash, novaSenhaSchema,
} from "./recuperar-senha.js";

const maria = { id: 1, nome: "Maria Costa", email: "maria.costa@etec.sp.gov.br", email_pessoal: "maria@gmail.com" };

describe("Recuperação de senha (recuperar-senha.ts)", () => {
  test("RF014 · o código tem sempre 6 dígitos, inclusive os que começam com zero", () => {
    const codigos = Array.from({ length: 2000 }, gerarCodigo);
    assert.ok(codigos.every((c) => /^\d{6}$/.test(c)));
    assert.ok(new Set(codigos).size > 1900, "os códigos precisam variar");
  });

  test("RNF005 · o banco guarda só o hash do código, e o mesmo código dá hash diferente em outra conta", () => {
    const h1 = hashCodigo(1, "482913");
    assert.match(h1, /^[0-9a-f]{64}$/);
    assert.ok(!h1.includes("482913"));
    assert.equal(hashCodigo(1, "482913"), h1);
    assert.notEqual(hashCodigo(2, "482913"), h1);
    assert.notEqual(hashCodigo(1, "482914"), h1);
  });

  test("RNF005 · comparação dos hashes", () => {
    const h = hashToken("um-token-qualquer");
    assert.equal(mesmoHash(h, hashToken("um-token-qualquer")), true);
    assert.equal(mesmoHash(h, hashToken("outro-token")), false);
    assert.equal(mesmoHash(h, "abc"), false);
  });

  test("RF014 · aceita o código com espaço ou traço no meio e recusa código incompleto", () => {
    const ok = (codigo: string) => conferirCodigoSchema.safeParse({ email: "a@b.com", codigo }).success;
    assert.equal(conferirCodigoSchema.parse({ email: " A@B.com ", codigo: "482 913" }).codigo, "482913");
    assert.equal(ok("482-913"), true);
    assert.equal(ok("48291"), false);
    assert.equal(ok("4829130"), false);
    assert.equal(ok("abcdef"), false);
  });

  test("RF014 · a senha nova segue a mesma regra do cadastro (8 a 72 caracteres)", () => {
    const token = "x".repeat(43);
    assert.equal(novaSenhaSchema.safeParse({ token, senha: "1234567" }).success, false);
    assert.equal(novaSenhaSchema.safeParse({ token, senha: "12345678" }).success, true);
    assert.equal(novaSenhaSchema.safeParse({ token, senha: "a".repeat(73) }).success, false);
    assert.equal(novaSenhaSchema.safeParse({ token: "curto", senha: "12345678" }).success, false);
  });

  test("RF014 · o e-mail do código vai para o institucional e para o pessoal", () => {
    const e = emailDoCodigo(maria, "482913");
    assert.deepEqual(e.para, ["maria.costa@etec.sp.gov.br", "maria@gmail.com"]);
    assert.match(e.texto, /Olá, Maria\./);
    assert.match(e.texto, /482 913/);
    assert.match(e.texto, /15 minutos/);
    assert.deepEqual(emailDoCodigo({ ...maria, email_pessoal: null }, "000001").para, ["maria.costa@etec.sp.gov.br"]);
  });

  test("RNF005 · nome com tag não vira html no e-mail", () => {
    const e = emailDoCodigo({ ...maria, nome: "<b>Maria</b> Costa" }, "123456");
    assert.ok(!e.html.includes("<b>Maria</b>"));
    assert.equal(escaparHtml(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });

  test("RF014 · o aviso de senha alterada mostra a data e a hora de Brasília", () => {
    const e = emailSenhaAlterada(maria, new Date("2026-11-29T17:32:00Z"));
    assert.match(e.texto, /29\/11\/2026 às 14:32/);
    assert.equal(e.assunto, "Sua senha do Didáskaros foi alterada");
  });

  test("RF002 · trocar a senha libera o login bloqueado do e-mail em qualquer ip", () => {
    const limite = new LimiteTentativas(1, 60_000);
    limite.falhou("1.1.1.1|maria@x.com");
    limite.falhou("2.2.2.2|maria@x.com");
    limite.falhou("1.1.1.1|joao@x.com");
    limite.esquecer((k) => k.endsWith("|maria@x.com"));
    assert.equal(limite.espera("1.1.1.1|maria@x.com"), 0);
    assert.equal(limite.espera("2.2.2.2|maria@x.com"), 0);
    assert.ok(limite.espera("1.1.1.1|joao@x.com") > 0);
  });
});
