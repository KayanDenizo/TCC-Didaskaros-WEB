import { Router, type RequestHandler } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "./env.js";
import { exec, select, transaction } from "./db.js";
import { HttpError, parse } from "./http.js";
import { idCurso } from "./routes/cadastros.js";

export interface Sessao {
  coordenadorId: number;
  unidadeId: number;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      sessao: Sessao;
    }
  }
}

/** confere o jwt do header Authorization e devolve o q ta dentro dele (sem ir no banco) */
export function lerSessao(authorization?: string): Sessao & { iat: number } {
  const token = authorization?.replace(/^Bearer /, "");
  if (!token) throw new HttpError(401, "Faça login para continuar.");
  try {
    return jwt.verify(token, env.jwtSecret) as Sessao & { iat: number };
  } catch {
    throw new HttpError(401, "Sessão expirada. Faça login novamente.");
  }
}

/**
 * so deixa passar com token valido e joga os dados em req.sessao. tb confere no banco se a conta
 * ainda existe e se a senha nao mudou dps q o token foi emitido (trocou a senha = cai todo mundo)
 */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const { coordenadorId, unidadeId, iat } = lerSessao(req.headers.authorization);
  const [conta] = await select<{ senha_alterada: number | null }>(
    "SELECT UNIX_TIMESTAMP(senha_alterada_em) AS senha_alterada FROM coordenador WHERE id = ?", [coordenadorId],
  );
  if (!conta) throw new HttpError(401, "Sessão expirada. Faça login novamente.");
  if (conta.senha_alterada && iat < conta.senha_alterada) {
    throw new HttpError(401, "Sua senha foi alterada. Entre de novo com a senha nova.");
  }
  req.sessao = { coordenadorId, unidadeId };
  next();
};

interface UsuarioRow {
  id: number;
  escola_id: number;
  nome: string;
  email: string;
  senha_hash: string;
  nivel_acesso: string;
  unidade: string;
  escola_tipo: "ETEC" | "FATEC";
  escola_nome: string;
  escola_municipio: string;
}

const USUARIO_SQL = `
  SELECT c.id, c.escola_id, c.nome, c.email, c.senha_hash, c.nivel_acesso,
         CONCAT(u.tipo, ' ', u.nome) AS unidade,
         u.tipo AS escola_tipo, u.nome AS escola_nome, u.municipio AS escola_municipio
  FROM coordenador c JOIN escola u ON u.id = c.escola_id`;

function publico(u: UsuarioRow) {
  return {
    id: u.id, nome: u.nome, email: u.email, nivelAcesso: u.nivel_acesso, unidade: u.unidade,
    escola: { tipo: u.escola_tipo, nome: u.escola_nome, municipio: u.escola_municipio },
  };
}

export function emitirToken(u: Pick<UsuarioRow, "id" | "escola_id">, manterConectado = false) {
  const sessao: Sessao = { coordenadorId: u.id, unidadeId: u.escola_id };
  return jwt.sign(sessao, env.jwtSecret, { expiresIn: manterConectado ? "30d" : "8h" });
}

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("E-mail inválido.").max(160, "E-mail inválido."),
  senha: z.string().min(1, "Informe a senha."),
  manterConectado: z.boolean().optional(),
});

/** confere os 2 digitos verificadores do cpf (so numeros) */
export function cpfValido(cpf: string) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  const digito = (ate: number) => {
    let soma = 0;
    for (let i = 0; i < ate; i++) soma += Number(cpf[i]) * (ate + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(9) === Number(cpf[9]) && digito(10) === Number(cpf[10]);
}

/** data de hoje no fuso do servidor, no formato AAAA-MM-DD (da pra comparar como texto) */
function hojeIso(anosAtras = 0) {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear() - anosAtras}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// o bcrypt so usa os 72 primeiros bytes, entao mais que isso nao faz diferenca
export const senhaSchema = z.string()
  .min(8, "A senha deve ter no mínimo 8 caracteres.")
  .max(72, "A senha pode ter no máximo 72 caracteres.");

// os limites de tamanho seguem as colunas da tabela coordenador (database/db.sql)
export const cadastroSchema = z.object({
  nomeCompleto: z.string().trim().min(3, "Informe o nome completo.").max(120, "Use no máximo 120 caracteres."),
  cpf: z.string().transform((v) => v.replace(/\D/g, ""))
    .pipe(z.string().length(11, "CPF inválido.").refine(cpfValido, "CPF inválido.")),
  dataNascimento: z.string().date("Data de nascimento inválida.")
    .refine((v) => v <= hojeIso(18), "O coordenador precisa ter pelo menos 18 anos."),
  telefone: z.string().trim().max(20, "Telefone inválido.")
    .refine((v) => /^\d{10,11}$/.test(v.replace(/\D/g, "")), "Informe o telefone com DDD."),
  emailInstitucional: z.string().trim().toLowerCase().email("E-mail inválido.").max(160, "Use no máximo 160 caracteres."),
  emailPessoal: z.union([z.string().trim().email("E-mail pessoal inválido.").max(160, "Use no máximo 160 caracteres."), z.literal("")]).optional(),
  senha: senhaSchema,
  tipoInstituicao: z.enum(["ETEC", "FATEC"], "Escolha ETEC ou FATEC."),
  unidade: z.string().trim().min(2, "Informe o nome da unidade.").max(100, "Use no máximo 100 caracteres."),
  municipio: z.string().trim().min(2, "Informe o município.").max(80, "Use no máximo 80 caracteres."),
  curso: z.string().trim().min(1, "Escolha o curso.").max(100, "Use no máximo 100 caracteres."),
  turnosResponsavel: z.array(z.string().min(1).max(12)).min(1, "Escolha pelo menos um turno.").max(4),
  registroFuncional: z.string().regex(/^\d{6,8}$/, "RF deve ter de 6 a 8 dígitos."),
  categoriaFuncional: z.string().trim().min(1, "Escolha a categoria.").max(60, "Use no máximo 60 caracteres."),
  dataInicio: z.string().date("Data de início inválida.").refine((v) => v <= hojeIso(), "A data de início não pode estar no futuro."),
  nivelAcesso: z.enum(["COORDENADOR", "ADMIN"], "Nível de acesso inválido."),
  observacoes: z.string().max(500, "Use no máximo 500 caracteres.").optional(),
});

/**
 * conta as senhas erradas por ip + e-mail. depois de `max` erros dentro da janela, o login fica
 * bloqueado ate a janela acabar. fica so na memoria: se o servidor reiniciar, zera
 */
export class LimiteTentativas {
  private erros = new Map<string, { qtd: number; inicio: number }>();

  constructor(private max = 5, private janelaMs = 15 * 60_000) {}

  /** quantos ms faltam pra poder tentar de novo (0 = pode tentar agora) */
  espera(chave: string, agora = Date.now()) {
    const e = this.erros.get(chave);
    if (!e) return 0;
    if (agora - e.inicio >= this.janelaMs) {
      this.erros.delete(chave);
      return 0;
    }
    return e.qtd >= this.max ? e.inicio + this.janelaMs - agora : 0;
  }

  falhou(chave: string, agora = Date.now()) {
    const e = this.erros.get(chave);
    if (e && agora - e.inicio < this.janelaMs) e.qtd++;
    else this.erros.set(chave, { qtd: 1, inicio: agora });
    // nao deixa o mapa crescer pra sempre com e-mails inventados
    if (this.erros.size > 10_000) {
      for (const [k, v] of this.erros) if (agora - v.inicio >= this.janelaMs) this.erros.delete(k);
    }
  }

  acertou(chave: string) {
    this.erros.delete(chave);
  }

  /** zera todas as chaves q passam no filtro (ex.: todas de um e-mail, de qualquer ip) */
  esquecer(filtro: (chave: string) => boolean) {
    for (const k of this.erros.keys()) if (filtro(k)) this.erros.delete(k);
  }
}

export const limiteLogin = new LimiteTentativas();

// hash de uma senha qualquer: quando o e-mail nao existe, compara com ele mesmo assim,
// pra resposta demorar o mesmo tanto e nao dar pra descobrir quem tem conta pelo tempo
const HASH_FALSO = bcrypt.hashSync("didaskaros-hash-falso", 10);

/** professor e aluno tem senha, mas entram pelo app (RF002). ve se o e-mail e a senha sao de um deles */
async function contaDoApp(email: string, senha: string) {
  const contas = await select<{ senha_hash: string }>(
    `SELECT senha_hash FROM professor WHERE LOWER(email) = ? AND senha_hash IS NOT NULL
     UNION ALL SELECT senha_hash FROM aluno WHERE LOWER(email) = ? AND senha_hash IS NOT NULL`,
    [email, email],
  );
  for (const c of contas) if (await bcrypt.compare(senha, c.senha_hash)) return true;
  return false;
}

export const authRouter = Router();

authRouter.post("/login", async (req, res) => {
  const { email, senha, manterConectado } = parse(loginSchema, req.body);
  const chave = `${req.ip}|${email}`;
  const espera = limiteLogin.espera(chave);
  if (espera) {
    const min = Math.ceil(espera / 60_000);
    throw new HttpError(429, `Muitas tentativas com senha errada. Tente de novo em ${min} ${min === 1 ? "minuto" : "minutos"}.`);
  }

  const [u] = await select<UsuarioRow>(`${USUARIO_SQL} WHERE c.email = ?`, [email]);
  const senhaCerta = await bcrypt.compare(senha, u?.senha_hash ?? HASH_FALSO);
  if (!u || !senhaCerta) {
    if (!u && (await contaDoApp(email, senha))) {
      throw new HttpError(403, "Professores e alunos entram pelo aplicativo Didáskaros, no celular. A versão web é da coordenação.");
    }
    limiteLogin.falhou(chave);
    throw new HttpError(401, "E-mail ou senha incorretos.");
  }
  limiteLogin.acertou(chave);
  res.json({ token: emitirToken(u, manterConectado), usuario: publico(u) });
});

// cadastro do coordenador (primeiro acesso). se a escola e o curso nao existirem ainda, cria eles
authRouter.post("/cadastro", async (req, res) => {
  const d = parse(cadastroSchema, req.body);
  // confere antes pra dizer qual dado ja esta em uso (o banco tambem barra, mas so com msg generica)
  const [repetido] = await select<{ email: string }>(
    "SELECT email FROM coordenador WHERE email = ? OR cpf = ? LIMIT 1", [d.emailInstitucional, d.cpf],
  );
  if (repetido) {
    throw repetido.email === d.emailInstitucional
      ? new HttpError(409, "Já existe uma conta com este e-mail institucional.", "emailInstitucional")
      : new HttpError(409, "Este CPF já está cadastrado em outra conta.", "cpf");
  }
  const id = await transaction(async (conn) => {
    await exec(
      "INSERT IGNORE INTO escola (tipo, nome, municipio) VALUES (?, ?, ?)",
      [d.tipoInstituicao, d.unidade, d.municipio], conn,
    );
    const [unidade] = await select<{ id: number }>(
      "SELECT id FROM escola WHERE tipo = ? AND nome = ? AND municipio = ?",
      [d.tipoInstituicao, d.unidade, d.municipio], conn,
    );
    const r = await exec(
      `INSERT INTO coordenador (escola_id, nome, cpf, data_nascimento, telefone, email, email_pessoal,
         senha_hash, curso_id, turnos, registro_funcional, categoria, data_inicio, nivel_acesso, observacoes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        unidade.id, d.nomeCompleto, d.cpf, d.dataNascimento, d.telefone, d.emailInstitucional.toLowerCase(),
        d.emailPessoal || null, await bcrypt.hash(d.senha, 10), await idCurso(unidade.id, d.curso, conn), d.turnosResponsavel.join(","),
        d.registroFuncional, d.categoriaFuncional, d.dataInicio, d.nivelAcesso, d.observacoes || null,
      ],
      conn,
    );
    return r.insertId;
  });
  const [u] = await select<UsuarioRow>(`${USUARIO_SQL} WHERE c.id = ?`, [id]);
  res.status(201).json({ token: emitirToken(u), usuario: publico(u) });
});

authRouter.get("/me", requireAuth, async (req, res) => {
  const [u] = await select<UsuarioRow>(`${USUARIO_SQL} WHERE c.id = ?`, [req.sessao.coordenadorId]);
  if (!u) throw new HttpError(401, "Usuário não encontrado.");
  res.json(publico(u));
});
