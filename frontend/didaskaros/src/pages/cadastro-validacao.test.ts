// as datas sao conferidas no fuso de quem usa o sistema (Sao Paulo)
process.env.TZ = "America/Sao_Paulo";

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { INITIAL, type FormCadastro } from "./cadastro-data";
import { idade, validar } from "./cadastro-validacao";

/** data no formato do <input type="date"> (AAAA-MM-DD), somando anos e dias a hoje */
function data(anos: number, dias = 0) {
  const d = new Date();
  d.setFullYear(d.getFullYear() + anos);
  d.setDate(d.getDate() + dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const valido: FormCadastro = {
  ...INITIAL,
  nomeCompleto: "Maria Aparecida Costa",
  cpf: "529.982.247-25",
  dataNascimento: "1985-04-12",
  telefone: "(11) 99999-0000",
  emailInstitucional: "maria.costa@etec.sp.gov.br",
  senha: "Coord2026!",
  confirmarSenha: "Coord2026!",
  tipoInstituicao: "ETEC",
  unidade: "Uirapuru",
  municipio: "São Paulo",
  curso: "Desenvolvimento de Sistemas",
  turnosResponsavel: ["Manhã"],
  registroFuncional: "1234567",
  categoriaFuncional: "Coordenador de Curso",
  dataInicio: "2024-02-01",
};
const erros = (mudanca: Partial<FormCadastro>) => validar({ ...valido, ...mudanca });

describe("Validação do formulário de cadastro do coordenador (pages/cadastro-validacao.ts)", () => {
  test("RF001 · formulário preenchido corretamente não tem erros", () => {
    assert.deepEqual(validar(valido), {});
  });

  test("RF001 · formulário vazio aponta todos os campos obrigatórios", () => {
    const e = validar(INITIAL);
    for (const campo of ["nomeCompleto", "cpf", "dataNascimento", "telefone", "emailInstitucional", "senha", "tipoInstituicao",
      "unidade", "municipio", "curso", "turnosResponsavel", "registroFuncional", "categoriaFuncional", "dataInicio"]) {
      assert.ok(campo in e, `faltou erro em ${campo}`);
    }
  });

  test("RF001 · nome precisa ter nome e sobrenome", () => {
    assert.equal(erros({ nomeCompleto: "Maria" }).nomeCompleto, "Informe o nome completo (nome e sobrenome).");
  });

  test("RF001 · CPF com dígito verificador errado é recusado", () => {
    assert.equal(erros({ cpf: "529.982.247-26" }).cpf, "CPF inválido. Confira os números digitados.");
  });

  test("RNF005 · senha e confirmação precisam ser iguais", () => {
    assert.equal(erros({ confirmarSenha: "Coord2025!" }).confirmarSenha, "As senhas não coincidem.");
  });

  test("RNF005 · senha precisa ter pelo menos 8 caracteres", () => {
    assert.equal(erros({ senha: "Ab1!", confirmarSenha: "Ab1!" }).senha, "A senha deve ter no mínimo 8 caracteres.");
  });

  test("RF001 · e-mail pessoal é opcional, mas se preenchido precisa ser válido", () => {
    assert.equal(erros({ emailPessoal: "" }).emailPessoal, undefined);
    assert.equal(erros({ emailPessoal: "maria@gmail" }).emailPessoal, "Formato de e-mail inválido.");
  });

  test("RF001 · telefone precisa de DDD e número", () => {
    assert.equal(erros({ telefone: "99999-000" }).telefone, "Informe o telefone com DDD.");
  });

  test("RF001 · registro funcional precisa de pelo menos 6 dígitos", () => {
    assert.equal(erros({ registroFuncional: "12345" }).registroFuncional, "Registro funcional deve ter no mínimo 6 dígitos.");
  });

  test("RF001 · coordenador precisa ter pelo menos 18 anos", () => {
    assert.equal(erros({ dataNascimento: data(-17) }).dataNascimento, "O coordenador deve ter pelo menos 18 anos.");
    assert.equal(erros({ dataNascimento: data(-18) }).dataNascimento, undefined);
  });

  test("RF001 · quem faz 18 anos amanhã ainda é menor de idade", () => {
    assert.equal(idade(data(-18, 1)), 17);
    assert.equal(erros({ dataNascimento: data(-18, 1) }).dataNascimento, "O coordenador deve ter pelo menos 18 anos.");
  });

  test("RF001 · data de início na função não pode ser no futuro", () => {
    assert.equal(erros({ dataInicio: data(0, 1) }).dataInicio, "A data de início não pode ser no futuro.");
    assert.equal(erros({ dataInicio: data(0) }).dataInicio, undefined);
  });

  test("RF001 · às 22h a data de amanhã continua sendo futura", (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: new Date(2026, 10, 22, 22, 0) });
    assert.equal(erros({ dataInicio: "2026-11-23" }).dataInicio, "A data de início não pode ser no futuro.");
    assert.equal(erros({ dataInicio: "2026-11-22" }).dataInicio, undefined);
    assert.equal(idade("2008-11-23"), 17);
    assert.equal(idade("2008-11-22"), 18);
  });
});
