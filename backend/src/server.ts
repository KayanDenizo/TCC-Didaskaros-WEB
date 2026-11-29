import { app } from "./app.js";
import { atualizarBanco } from "./atualizar-banco.js";
import { env } from "./env.js";

try {
  await atualizarBanco();
} catch (err) {
  // sem banco a api sobe mesmo assim e responde 503, igual antes
  console.warn(`Aviso: não deu pra conferir as tabelas do banco (${(err as Error).message}).`);
}

app.listen(env.port, () => {
  console.log(`API do Didáskaros em http://localhost:${env.port}/api`);
  if (!process.env.ANTHROPIC_API_KEY) console.warn("Aviso: ANTHROPIC_API_KEY não configurada, a geração de grades fica desligada.");
  if (!env.smtp.host) console.warn("Aviso: SMTP_HOST não configurado, os e-mails de recuperação de senha só aparecem aqui no terminal.");
});
