export function maskCPF(v: string) {
  return v.replace(/\D/g, "").slice(0, 11)
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

export function maskPhone(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  // celular tem 9 digitos depois do DDD (99999-0000), fixo tem 8 (3333-4444)
  const numero = d.slice(2);
  const corte = d.length === 11 ? 5 : 4;
  return `(${d.slice(0, 2)}) ${numero.length > corte ? `${numero.slice(0, corte)}-${numero.slice(corte)}` : numero}`;
}

export function maskRF(v: string) {
  return v.replace(/\D/g, "").slice(0, 8);
}

// validacao de cpf de verdade (confere os digitos)
export function validarCPF(cpf: string): boolean {
  const nums = cpf.replace(/\D/g, "");
  if (nums.length !== 11) return false;
  if (/^(\d)\1+$/.test(nums)) return false; // todos os digitos iguais
  let soma = 0;
  for (let i = 0; i < 9; i++) soma += parseInt(nums[i]) * (10 - i);
  let resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  if (resto !== parseInt(nums[9])) return false;
  soma = 0;
  for (let i = 0; i < 10; i++) soma += parseInt(nums[i]) * (11 - i);
  resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  return resto === parseInt(nums[10]);
}

// forca da senha, de 1 (curta) a 4 (forte). o cadastro e a troca de senha mostram as 4 barrinhas
export const FORCA_SENHA = [
  { label: "", cor: "" },
  { label: "Muito curta", cor: "bg-red-400" },
  { label: "Fraca: misture letras maiúsculas e números", cor: "bg-amber-400" },
  { label: "Boa", cor: "bg-blue-500" },
  { label: "Forte", cor: "bg-emerald-500" },
];

export function calcStrength(senha: string): number {
  if (senha.length >= 12 && /[A-Z]/.test(senha) && /\d/.test(senha) && /[^A-Za-z0-9]/.test(senha)) return 4;
  if (senha.length >= 10 && /[A-Z]/.test(senha) && /\d/.test(senha)) return 3;
  if (senha.length >= 8) return 2;
  return 1;
}

// numero com virgula (pontuacao CPS): aceita ponto ou virgula, so uma virgula,
// no maximo `casas` casas e sem zero sobrando na frente. ex: "092.5" -> "92,5"
export function limparDecimal(v: string, casas = 2) {
  const limpo = v.replace(/[^\d.,]/g, "").replace(/\./g, ",");
  return (limpo.match(new RegExp(`^[0-9]*(,[0-9]{0,${casas}})?`))?.[0] ?? "").replace(/^0+(?=\d)/, "");
}

// texto do campo -> numero. vazio vale 0 e a virgula no fim ("92,") e ignorada
export function lerDecimal(t: string) {
  const s = t.endsWith(",") ? t.slice(0, -1) : t;
  return s === "" ? 0 : Number(s.replace(",", "."));
}
