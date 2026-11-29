export interface ErrosLogin {
  email?: string;
  senha?: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** msg do campo de e-mail (o login e a recuperacao de senha usam a mesma) */
export function erroEmail(email: string): string | undefined {
  if (!email.trim()) return "Informe seu e-mail institucional.";
  if (!EMAIL.test(email.trim())) return "Esse e-mail não está completo. Exemplo: nome@etec.sp.gov.br";
}

/** confere o formulario de login antes de mandar pra api */
export function validarLogin(email: string, senha: string): ErrosLogin {
  const e: ErrosLogin = {};
  const erro = erroEmail(email);
  if (erro) e.email = erro;
  if (!senha) e.senha = "Informe sua senha.";
  return e;
}

/** pra onde ir dps de entrar: a pagina q a pessoa tentou abrir, ou o painel */
export function destinoDepoisDoLogin(de: unknown): string {
  if (typeof de !== "string" || !de.startsWith("/") || de.startsWith("//")) return "/painel";
  if (de === "/" || de.startsWith("/login") || de.startsWith("/cadastro")) return "/painel";
  return de;
}
