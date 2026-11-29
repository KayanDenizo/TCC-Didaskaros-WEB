// recuperacao de senha do coordenador (RF014), em 3 passos:
// 1. POST /api/auth/recuperar-senha          { email }          manda um codigo de 6 digitos pro e-mail
// 2. POST /api/auth/recuperar-senha/codigo   { email, codigo }  confere o codigo e devolve um token de troca
// 3. POST /api/auth/recuperar-senha/nova-senha { token, senha } troca a senha e derruba as sessoes antigas
import { Router } from "express";
import bcrypt from "bcryptjs";
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { env } from "./env.js";
import { exec, select, transaction } from "./db.js";
import { HttpError, parse } from "./http.js";
import { LimiteTentativas, limiteLogin, senhaSchema } from "./auth.js";
import { enviarEmail, escaparHtml, type Email } from "./email.js";

export const VALIDADE_CODIGO_MIN = 15;
export const VALIDADE_TROCA_MIN = 15;
export const MAX_ERROS_CODIGO = 5;
export const REENVIO_SEG = 60;

// chave so desse uso, tirada do JWT_SECRET. sem ela nao da pra testar os 1 milhao de codigos contra o hash do banco
const CHAVE = createHash("sha256").update(`didaskaros:recuperar-senha:${env.jwtSecret}`).digest();

/** 6 digitos sorteados com o gerador criptografico do node (Math.random da pra prever) */
export const gerarCodigo = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

/** hash do codigo amarrado ao coordenador: o mesmo codigo em outra conta da outro hash */
export const hashCodigo = (coordenadorId: number, codigo: string) =>
  createHmac("sha256", CHAVE).update(`${coordenadorId}:${codigo}`).digest("hex");

/** o token de troca ja e aleatorio e grande (32 bytes), entao um sha256 simples basta */
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** compara os dois hashes no mesmo tempo, acertando ou errando o comeco */
export function mesmoHash(a: string, b: string) {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && timingSafeEqual(x, y);
}

const email = z.string().trim().toLowerCase().email("E-mail inválido.").max(160, "E-mail inválido.");

export const pedirCodigoSchema = z.object({ email });

export const conferirCodigoSchema = z.object({
  email,
  codigo: z.string().transform((v) => v.replace(/\D/g, "")).pipe(z.string().length(6, "O código tem 6 números.")),
});

export const novaSenhaSchema = z.object({
  token: z.string().min(20, "Pedido de troca inválido.").max(100, "Pedido de troca inválido."),
  senha: senhaSchema,
});

// fica tudo na memoria igual ao limite do login: reiniciou o servidor, zera.
// conta pedido de e-mail q nem existe tb, senao o 429 entregava quem tem conta
const reenvio = new LimiteTentativas(1, REENVIO_SEG * 1000);
const pedidosPorEmail = new LimiteTentativas(5, 60 * 60_000);
const pedidosPorIp = new LimiteTentativas(30, 60 * 60_000);
const errosPorIp = new LimiteTentativas(20, 15 * 60_000);

function emMinutos(ms: number) {
  const min = Math.ceil(ms / 60_000);
  return `${min} ${min === 1 ? "minuto" : "minutos"}`;
}

interface Conta {
  id: number;
  nome: string;
  email: string;
  email_pessoal: string | null;
}

const destinos = (c: Conta) => [c.email, ...(c.email_pessoal && c.email_pessoal !== c.email ? [c.email_pessoal] : [])];
const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0];

/** e-mail com o codigo. o html e simples de proposito: muito cliente de e-mail ignora css */
export function emailDoCodigo(c: Conta, codigo: string): Email {
  const nome = primeiroNome(c.nome);
  const codigoLegivel = `${codigo.slice(0, 3)} ${codigo.slice(3)}`;
  return {
    para: destinos(c),
    assunto: "Código para redefinir sua senha no Didáskaros",
    texto: [
      `Olá, ${nome}.`,
      "",
      "Seu código para criar uma nova senha no Didáskaros é:",
      "",
      codigoLegivel,
      "",
      `Ele vale por ${VALIDADE_CODIGO_MIN} minutos e só pode ser usado uma vez.`,
      "",
      "Se não foi você que pediu, pode ignorar este e-mail. Sua senha continua a mesma.",
    ].join("\n"),
    html: `
<div style="font-family:Arial,Helvetica,sans-serif;color:#111827;font-size:15px;line-height:1.5;max-width:480px">
  <p style="margin:0 0 24px;font-size:18px;font-weight:bold;color:#0F2456">Didáskaros</p>
  <p style="margin:0 0 16px">Olá, ${escaparHtml(nome)}.</p>
  <p style="margin:0 0 12px">Seu código para criar uma nova senha no Didáskaros é:</p>
  <p style="margin:0 0 16px;padding:14px 0;background:#F3F4F6;border-radius:8px;text-align:center;font-family:Consolas,Menlo,monospace;font-size:28px;font-weight:bold;letter-spacing:6px">${codigoLegivel}</p>
  <p style="margin:0 0 16px">Ele vale por ${VALIDADE_CODIGO_MIN} minutos e só pode ser usado uma vez.</p>
  <p style="margin:0;color:#6B7280;font-size:13px">Se não foi você que pediu, pode ignorar este e-mail. Sua senha continua a mesma.</p>
</div>`,
  };
}

/** aviso de q a senha mudou: se nao foi a pessoa, ela fica sabendo na hora */
export function emailSenhaAlterada(c: Conta, quando = new Date()): Email {
  const nome = primeiroNome(c.nome);
  const data = quando.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const hora = quando.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  const linhas = [
    `A senha da sua conta no Didáskaros foi alterada em ${data} às ${hora}.`,
    "Se foi você, está tudo certo e não precisa fazer nada.",
    "Se não foi, fale agora com o administrador do Didáskaros na sua unidade.",
  ];
  return {
    para: destinos(c),
    assunto: "Sua senha do Didáskaros foi alterada",
    texto: [`Olá, ${nome}.`, "", ...linhas].join("\n"),
    html: `
<div style="font-family:Arial,Helvetica,sans-serif;color:#111827;font-size:15px;line-height:1.5;max-width:480px">
  <p style="margin:0 0 24px;font-size:18px;font-weight:bold;color:#0F2456">Didáskaros</p>
  <p style="margin:0 0 16px">Olá, ${escaparHtml(nome)}.</p>
  ${linhas.map((l) => `<p style="margin:0 0 12px">${l}</p>`).join("\n  ")}
</div>`,
  };
}

/** nao espera o envio: com await, a resposta so demoraria qnd a conta existe e dava pra descobrir pelo tempo */
function enviarSemEsperar(email: Email) {
  enviarEmail(email).catch((err) => console.error(`Não deu pra mandar o e-mail "${email.assunto}" para ${email.para.join(", ")}:`, err?.message ?? err));
}

export const recuperarSenhaRouter = Router();

recuperarSenhaRouter.post("/", async (req, res) => {
  const { email } = parse(pedirCodigoSchema, req.body);
  const ip = req.ip ?? "";

  const esperaReenvio = reenvio.espera(email);
  if (esperaReenvio) {
    const s = Math.ceil(esperaReenvio / 1000);
    throw new HttpError(429, `Espere ${s} ${s === 1 ? "segundo" : "segundos"} para pedir outro código.`);
  }
  const espera = Math.max(pedidosPorEmail.espera(email), pedidosPorIp.espera(ip));
  if (espera) throw new HttpError(429, `Você pediu muitos códigos seguidos. Tente de novo em ${emMinutos(espera)}.`);
  reenvio.falhou(email);
  pedidosPorEmail.falhou(email);
  pedidosPorIp.falhou(ip);

  const [conta] = await select<Conta>("SELECT id, nome, email, email_pessoal FROM coordenador WHERE email = ?", [email]);
  if (conta) {
    const codigo = gerarCodigo();
    await transaction(async (conn) => {
      // codigo novo invalida os anteriores q ainda nao foram usados
      await exec("DELETE FROM recuperacao_senha WHERE coordenador_id = ? AND usado_em IS NULL", [conta.id], conn);
      await exec(
        "INSERT INTO recuperacao_senha (coordenador_id, codigo_hash, expira_em, ip) VALUES (?, ?, NOW() + INTERVAL ? MINUTE, ?)",
        [conta.id, hashCodigo(conta.id, codigo), VALIDADE_CODIGO_MIN, ip.slice(0, 45)], conn,
      );
    });
    enviarSemEsperar(emailDoCodigo(conta, codigo));
  }
  // mesma resposta tendo conta ou nao
  res.json({ expiraEmMinutos: VALIDADE_CODIGO_MIN, reenviarEmSegundos: REENVIO_SEG });
});

recuperarSenhaRouter.post("/codigo", async (req, res) => {
  const { email, codigo } = parse(conferirCodigoSchema, req.body);
  const ip = req.ip ?? "";
  const espera = errosPorIp.espera(ip);
  if (espera) throw new HttpError(429, `Muitos códigos errados. Tente de novo em ${emMinutos(espera)}.`);

  const [pedido] = await select<{ id: number; coordenador_id: number; codigo_hash: string; tentativas: number }>(
    `SELECT r.id, r.coordenador_id, r.codigo_hash, r.tentativas
     FROM recuperacao_senha r JOIN coordenador c ON c.id = r.coordenador_id
     WHERE c.email = ? AND r.usado_em IS NULL AND r.verificado_em IS NULL AND r.expira_em > NOW()
     ORDER BY r.id DESC LIMIT 1`,
    [email],
  );
  if (!pedido) throw new HttpError(400, "Esse código venceu ou não vale mais. Peça um novo.", "codigo");

  // gasta a tentativa antes de comparar: varias requisicoes ao mesmo tempo nao passam do limite
  const { affectedRows } = await exec(
    "UPDATE recuperacao_senha SET tentativas = tentativas + 1 WHERE id = ? AND tentativas < ?", [pedido.id, MAX_ERROS_CODIGO],
  );
  if (!affectedRows) throw new HttpError(400, `Esse código foi bloqueado depois de ${MAX_ERROS_CODIGO} tentativas erradas. Peça um novo.`, "codigo");

  if (!mesmoHash(hashCodigo(pedido.coordenador_id, codigo), pedido.codigo_hash)) {
    errosPorIp.falhou(ip);
    const restam = MAX_ERROS_CODIGO - pedido.tentativas - 1;
    throw new HttpError(400, restam > 0
      ? `Código incorreto. ${restam === 1 ? "Resta 1 tentativa" : `Restam ${restam} tentativas`}.`
      : "Código incorreto. Esse código foi bloqueado, peça um novo.", "codigo");
  }

  const token = randomBytes(32).toString("base64url");
  const r = await exec(
    `UPDATE recuperacao_senha SET verificado_em = NOW(), token_hash = ?, expira_em = NOW() + INTERVAL ? MINUTE
     WHERE id = ? AND verificado_em IS NULL`,
    [hashToken(token), VALIDADE_TROCA_MIN, pedido.id],
  );
  if (!r.affectedRows) throw new HttpError(400, "Esse código já foi usado. Peça um novo.", "codigo");
  res.json({ token, expiraEmMinutos: VALIDADE_TROCA_MIN });
});

recuperarSenhaRouter.post("/nova-senha", async (req, res) => {
  const { token, senha } = parse(novaSenhaSchema, req.body);
  const expirou = new HttpError(400, "O tempo para criar a senha nova acabou. Peça outro código.");

  const [pedido] = await select<Conta & { pedido_id: number; senha_hash: string }>(
    `SELECT r.id AS pedido_id, c.id, c.nome, c.email, c.email_pessoal, c.senha_hash
     FROM recuperacao_senha r JOIN coordenador c ON c.id = r.coordenador_id
     WHERE r.token_hash = ? AND r.verificado_em IS NOT NULL AND r.usado_em IS NULL AND r.expira_em > NOW()`,
    [hashToken(token)],
  );
  if (!pedido) throw expirou;
  if (await bcrypt.compare(senha, pedido.senha_hash)) {
    throw new HttpError(400, "A senha nova precisa ser diferente da atual.", "senha");
  }

  const hash = await bcrypt.hash(senha, 10);
  await transaction(async (conn) => {
    // marca como usado primeiro: se mandarem o mesmo token 2x ao mesmo tempo, so um passa
    const r = await exec("UPDATE recuperacao_senha SET usado_em = NOW() WHERE id = ? AND usado_em IS NULL", [pedido.pedido_id], conn);
    if (!r.affectedRows) throw expirou;
    // o horario vem do node, o mesmo relogio q carimba o iat do jwt
    await exec(
      "UPDATE coordenador SET senha_hash = ?, senha_alterada_em = FROM_UNIXTIME(?) WHERE id = ?",
      [hash, Math.floor(Date.now() / 1000), pedido.id], conn,
    );
    await exec("DELETE FROM recuperacao_senha WHERE coordenador_id = ? AND usado_em IS NULL", [pedido.id], conn);
  });

  // quem errou a senha antiga ate ser bloqueado ja pode entrar com a nova
  limiteLogin.esquecer((chave) => chave.endsWith(`|${pedido.email}`));
  enviarSemEsperar(emailSenhaAlterada(pedido));
  res.status(204).end();
});
