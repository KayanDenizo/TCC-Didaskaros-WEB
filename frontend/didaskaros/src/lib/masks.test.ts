import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { calcStrength, lerDecimal, limparDecimal, maskCPF, maskPhone, maskRF, validarCPF } from "./masks";

describe("Máscaras dos campos de cadastro (lib/masks.ts)", () => {
  test("RF001 · CPF é formatado enquanto a pessoa digita", () => {
    assert.equal(maskCPF("529"), "529");
    assert.equal(maskCPF("5299"), "529.9");
    assert.equal(maskCPF("5299822"), "529.982.2");
    assert.equal(maskCPF("52998224725"), "529.982.247-25");
  });

  test("RF001 · CPF ignora letras e dígitos a mais", () => {
    assert.equal(maskCPF("529a982b247c25999"), "529.982.247-25");
  });

  test("RF001 · celular com 11 dígitos fica no formato (11) 99999-0000", () => {
    assert.equal(maskPhone("11999990000"), "(11) 99999-0000");
  });

  test("RF001 · telefone fixo com 10 dígitos fica no formato (11) 3333-4444", () => {
    assert.equal(maskPhone("1133334444"), "(11) 3333-4444");
  });

  test("RF001 · registro funcional aceita só números, até 8 dígitos", () => {
    assert.equal(maskRF("12a34-56789"), "12345678");
  });
});

describe("Validação de CPF (lib/masks.ts)", () => {
  test("RF001 · aceita CPF com dígitos verificadores corretos, com ou sem máscara", () => {
    assert.equal(validarCPF("529.982.247-25"), true);
    assert.equal(validarCPF("52998224725"), true);
  });

  test("RF001 · recusa CPF com dígito verificador errado", () => {
    assert.equal(validarCPF("529.982.247-26"), false);
    assert.equal(validarCPF("529.982.247-35"), false);
  });

  test("RF001 · recusa CPF com todos os dígitos iguais", () => {
    assert.equal(validarCPF("111.111.111-11"), false);
  });

  test("RF001 · recusa CPF incompleto", () => {
    assert.equal(validarCPF("529.982.247"), false);
  });
});

describe("Força da senha (lib/masks.ts)", () => {
  test("RNF005 · menos de 8 caracteres é \"muito curta\" (nível 1)", () => {
    assert.equal(calcStrength("Ab1!"), 1);
  });

  test("RNF005 · 8 caracteres sem maiúscula e número é \"fraca\" (nível 2)", () => {
    assert.equal(calcStrength("abcdefgh"), 2);
    assert.equal(calcStrength("abcdefghijklmnop"), 2);
  });

  test("RNF005 · 10 caracteres com maiúscula e número é \"boa\" (nível 3)", () => {
    assert.equal(calcStrength("Didaskaros"), 2);
    assert.equal(calcStrength("Didaskaro1"), 3);
  });

  test("RNF005 · 12 caracteres com maiúscula, número e símbolo é \"forte\" (nível 4)", () => {
    assert.equal(calcStrength("Didaskaros1!"), 4);
  });
});

describe("Campo de pontuação CPS com vírgula (lib/masks.ts)", () => {
  test("RF003 · aceita vírgula ou ponto e mostra com vírgula", () => {
    assert.equal(limparDecimal("92,5"), "92,5");
    assert.equal(limparDecimal("77.5"), "77,5");
  });

  test("RF003 · não deixa o zero da frente nem letra, e corta em 2 casas", () => {
    assert.equal(limparDecimal("092,5"), "92,5");
    assert.equal(limparDecimal("8a5"), "85");
    assert.equal(limparDecimal("81,257"), "81,25");
    assert.equal(limparDecimal("1,2,3"), "1,2");
  });

  test("RF003 · campo vazio vale 0 e dá pra apagar (antes voltava sozinho pra 0)", () => {
    assert.equal(limparDecimal(""), "");
    assert.equal(lerDecimal(""), 0);
  });

  test("RF003 · converte o texto pro número que vai pra API", () => {
    assert.equal(lerDecimal("92,5"), 92.5);
    assert.equal(lerDecimal("92,"), 92);
    assert.equal(lerDecimal("9999,99"), 9999.99);
  });
});
