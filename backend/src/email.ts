import nodemailer, { type Transporter } from "nodemailer";
import { env } from "./env.js";

export interface Email {
  para: string[];
  assunto: string;
  texto: string;
  html: string;
}

let transporte: Transporter | undefined;

function smtp() {
  transporte ??= nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    // 465 ja conecta com TLS, a 587 comeca sem e o servidor sobe pra TLS (STARTTLS)
    secure: env.smtp.port === 465,
    auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
  });
  return transporte;
}

/** manda o e-mail pelo SMTP do .env. rodando local sem SMTP, so mostra no terminal do backend */
export async function enviarEmail(email: Email) {
  if (!env.smtp.host) {
    if (env.producao) throw new Error("SMTP_HOST não configurado no .env");
    console.log(
      `\n[e-mail] sem SMTP_HOST no .env, entao o e-mail aparece aqui\npara: ${email.para.join(", ")}\nassunto: ${email.assunto}\n\n${email.texto}\n`,
    );
    return;
  }
  await smtp().sendMail({ from: env.emailRemetente, to: email.para, subject: email.assunto, text: email.texto, html: email.html });
}

/** pra colocar texto do usuario (nome) dentro do html do e-mail sem virar tag */
export function escaparHtml(texto: string) {
  return texto.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
