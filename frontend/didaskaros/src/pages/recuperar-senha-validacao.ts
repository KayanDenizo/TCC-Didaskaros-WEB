/** "maria.costa@etec.sp.gov.br" -> "ma•••@etec.sp.gov.br", pra nao deixar o e-mail inteiro na tela */
export function mascararEmail(email: string) {
  const [usuario, dominio] = email.trim().split("@");
  if (!dominio) return email.trim();
  return `${usuario.slice(0, Math.min(2, usuario.length - 1)) || usuario}•••@${dominio}`;
}

/** so os numeros, no maximo 6 (colar "482 913" ou "482-913" tb funciona) */
export const digitosDoCodigo = (valor: string) => valor.replace(/\D/g, "").slice(0, 6);

export function erroCodigo(codigo: string): string | undefined {
  if (!codigo) return "Digite o código que chegou no e-mail.";
  if (codigo.length < 6) return "O código tem 6 números.";
}

export interface ErrosNovaSenha {
  senha?: string;
  repetir?: string;
}

/** mesma regra do back: de 8 a 72 caracteres */
export function validarNovaSenha(senha: string, repetir: string): ErrosNovaSenha {
  const e: ErrosNovaSenha = {};
  if (!senha) e.senha = "Crie a senha nova.";
  else if (senha.length < 8) e.senha = "A senha precisa ter pelo menos 8 caracteres.";
  else if (senha.length > 72) e.senha = "A senha pode ter no máximo 72 caracteres.";
  if (!repetir) e.repetir = "Repita a senha nova.";
  else if (repetir !== senha) e.repetir = "As senhas não são iguais.";
  return e;
}

/** segundos no formato de relogio: 42 -> "0:42", 75 -> "1:15" */
export const relogio = (seg: number) => `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, "0")}`;
