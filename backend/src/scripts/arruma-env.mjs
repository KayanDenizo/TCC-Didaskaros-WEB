// arruma o backend/.env qnd o texto foi colado errado (ex: copiado de um README, q junta as linhas numa so)
// roda antes de tudo no iniciar-demo.cmd, so com o node, sem precisar do npm install
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const CHAVES = [
  "PORT", "DB_HOST", "DB_PORT", "DB_USER", "DB_PASSWORD", "DB_NAME", "JWT_SECRET",
  "ANTHROPIC_API_KEY", "CLAUDE_MODEL", "CLAUDE_EFFORT",
  "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "EMAIL_REMETENTE",
];
// esses podem ter espaco no valor (senha de app do gmail, nome do remetente)
const COM_ESPACO = new Set(["SMTP_PASS", "EMAIL_REMETENTE"]);
const inicioDeChave = new RegExp(`[ \\t]+(?=(?:${CHAVES.join("|")})[ \\t]*=)`, "g");
const linhaDeChave = new RegExp(`^(${CHAVES.join("|")})[ \\t]*=[ \\t]*(.*)$`);

function arrumarEnv(texto) {
  const linhas = [];
  for (const bruta of texto.replace(/^﻿/, "").replace(/ /g, " ").split(/\r?\n/)) {
    const linha = bruta.trim();
    // comentario fica como ta (o do exemplo cita SMTP_HOST=...)
    for (const parte of linha.startsWith("#") ? [linha] : linha.split(inicioDeChave)) {
      const m = parte.match(linhaDeChave);
      if (!m) { linhas.push(parte); continue; }
      const valor = COM_ESPACO.has(m[1]) ? m[2].trim() : m[2].trim().split(/\s/)[0];
      linhas.push(`${m[1]}=${valor}`);
    }
  }
  return linhas.join("\r\n");
}

const soLf = (t) => t.replace(/\r\n/g, "\n");
const env = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "..", "..", ".env");
// o bloco de notas as vezes salva como .env.txt
if (!existsSync(env) && existsSync(`${env}.txt`)) renameSync(`${env}.txt`, env);
if (existsSync(env)) {
  const antes = readFileSync(env, "utf8");
  const depois = arrumarEnv(antes);
  if (soLf(antes) !== soLf(depois)) {
    writeFileSync(env, depois);
    console.log(" .env .............. tava com linhas juntas ou espaco sobrando, arrumei");
  }
}
