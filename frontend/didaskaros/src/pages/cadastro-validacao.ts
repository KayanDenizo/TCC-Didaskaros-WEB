import { validarCPF } from "../lib/masks";
import type { FormCadastro } from "./cadastro-data";

export type Erros = Partial<Record<keyof FormCadastro, string>>;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * "AAAA-MM-DD" do <input type="date"> como data local. o new Date("AAAA-MM-DD") le como meia-noite UTC,
 * q em Sao Paulo ainda e 21h do dia anterior, e a data andava um dia pra tras
 */
export function dataLocal(dataIso: string) {
  const [ano, mes, dia] = dataIso.split("-").map(Number);
  return new Date(ano, mes - 1, dia);
}

export function idade(dataIso: string, hoje = new Date()) {
  const nasc = dataLocal(dataIso);
  const fezAniversario = hoje.getMonth() > nasc.getMonth() || (hoje.getMonth() === nasc.getMonth() && hoje.getDate() >= nasc.getDate());
  return hoje.getFullYear() - nasc.getFullYear() - (fezAniversario ? 0 : 1);
}

/** confere o formulario de cadastro do coordenador antes de mandar pra api */
export function validar(f: FormCadastro): Erros {
  const e: Erros = {};
  if (f.nomeCompleto.trim().split(/\s+/).length < 2) e.nomeCompleto = "Informe o nome completo (nome e sobrenome).";
  if (!validarCPF(f.cpf)) e.cpf = "CPF inválido. Confira os números digitados.";
  if (!f.dataNascimento) e.dataNascimento = "Data de nascimento é obrigatória.";
  else if (idade(f.dataNascimento) < 18) e.dataNascimento = "O coordenador deve ter pelo menos 18 anos.";
  else if (idade(f.dataNascimento) > 80) e.dataNascimento = "Verifique a data de nascimento informada.";
  if (f.telefone.replace(/\D/g, "").length < 10) e.telefone = "Informe o telefone com DDD.";
  if (!EMAIL.test(f.emailInstitucional)) e.emailInstitucional = "Informe um e-mail válido.";
  if (f.emailPessoal && !EMAIL.test(f.emailPessoal)) e.emailPessoal = "Formato de e-mail inválido.";
  if (f.senha.length < 8) e.senha = "A senha deve ter no mínimo 8 caracteres.";
  if (f.senha !== f.confirmarSenha) e.confirmarSenha = "As senhas não coincidem.";
  if (!f.tipoInstituicao) e.tipoInstituicao = "Selecione o tipo de instituição.";
  if (!f.unidade.trim()) e.unidade = "Nome da unidade é obrigatório.";
  if (!f.municipio.trim()) e.municipio = "Município é obrigatório.";
  if (!f.curso) e.curso = "Selecione o curso.";
  if (!f.turnosResponsavel.length) e.turnosResponsavel = "Selecione ao menos um turno.";
  if (f.registroFuncional.length < 6) e.registroFuncional = "Registro funcional deve ter no mínimo 6 dígitos.";
  if (!f.categoriaFuncional) e.categoriaFuncional = "Selecione a categoria funcional.";
  if (!f.dataInicio) e.dataInicio = "Data de início é obrigatória.";
  else if (dataLocal(f.dataInicio) > new Date()) e.dataInicio = "A data de início não pode ser no futuro.";
  return e;
}
