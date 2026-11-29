// caixa de e-mails dos testes de integracao: o backend manda os e-mails pro SMTP falso
// e os testes leem o q chegou por http (GET /emails)
import { createServer } from "node:http";
import { iniciarSmtpFalso } from "../../../../backend/src/smtp-falso.ts";
import { PORTAS } from "./ambiente";

const smtp = await iniciarSmtpFalso(PORTAS.smtp);

createServer((_req, res) => {
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(smtp.caixa));
}).listen(PORTAS.emails, () => console.log(`[caixa-de-emails] SMTP na ${PORTAS.smtp}, leitura na ${PORTAS.emails}`));
