// servidor SMTP de mentira pros testes: o backend manda o e-mail de verdade pelo nodemailer,
// mas ele para aqui na memoria em vez de ir pra alguem. usado no test:api e no Playwright
import { createServer } from "node:net";
import type { AddressInfo } from "node:net";

export interface EmailRecebido {
  para: string[];
  assunto: string;
  texto: string;
}

// quoted-printable: "=C3=B3" vira os bytes do "ó", e "=" no fim da linha so quebra a linha
function bytesQp(s: string) {
  const limpo = s.replace(/=\r?\n/g, "");
  const bytes: number[] = [];
  for (let i = 0; i < limpo.length; i++) {
    const hex = limpo.slice(i + 1, i + 3);
    if (limpo[i] === "=" && /^[0-9A-F]{2}$/i.test(hex)) {
      bytes.push(parseInt(hex, 16));
      i += 2;
    } else bytes.push(limpo.charCodeAt(i));
  }
  return Buffer.from(bytes);
}

// assunto com acento vem tipo "=?UTF-8?Q?C=C3=B3digo_para?=", as vezes em varios pedacos
function lerCabecalho(valor: string) {
  return valor.replace(/\r\n[ \t]+/g, " ").replace(/(=\?utf-8\?[QB]\?[^?]*\?=\s*)+/gi, (bloco) => {
    const partes = [...bloco.matchAll(/=\?utf-8\?([QB])\?([^?]*)\?=/gi)].map(([, tipo, txt]) =>
      tipo.toUpperCase() === "B" ? Buffer.from(txt, "base64") : bytesQp(txt.replace(/_/g, " ")));
    return Buffer.concat(partes).toString("utf8");
  });
}

/** tira o assunto e a parte em texto puro de um e-mail cru (MIME) */
export function lerEmail(bruto: string): Omit<EmailRecebido, "para"> {
  const cabecalho = bruto.slice(0, bruto.indexOf("\r\n\r\n"));
  const assunto = lerCabecalho(cabecalho.match(/^Subject: (.*(?:\r\n[ \t].*)*)/im)?.[1] ?? "");
  const parte = bruto.split(/\r\n--[^\r\n]+\r\n/).find((p) => /^Content-Type: text\/plain/im.test(p)) ?? bruto;
  const fimCab = parte.indexOf("\r\n\r\n");
  const cab = parte.slice(0, fimCab);
  const corpo = parte.slice(fimCab + 4).replace(/\r\n--[^\r\n]*--\s*$/, "");
  const texto = /quoted-printable/i.test(cab) ? bytesQp(corpo).toString("utf8")
    : /base64/i.test(cab) ? Buffer.from(corpo, "base64").toString("utf8")
    : corpo;
  return { assunto, texto: texto.replace(/\r\n/g, "\n").trim() };
}

/** sobe o SMTP falso (porta 0 = qualquer uma livre) */
export async function iniciarSmtpFalso(porta = 0) {
  const caixa: EmailRecebido[] = [];

  const servidor = createServer((sock) => {
    let buffer = "";
    let lendoCorpo = false;
    let para: string[] = [];
    const responder = (linha: string) => sock.write(`${linha}\r\n`);
    responder("220 smtp-falso");

    sock.on("data", (pedaco) => {
      buffer += pedaco.toString("latin1");
      for (;;) {
        if (lendoCorpo) {
          const fim = buffer.indexOf("\r\n.\r\n");
          if (fim < 0) return;
          const bruto = Buffer.from(buffer.slice(0, fim).replace(/\r\n\.\./g, "\r\n."), "latin1").toString("latin1");
          caixa.push({ para, ...lerEmail(bruto) });
          buffer = buffer.slice(fim + 5);
          lendoCorpo = false;
          responder("250 recebido");
          continue;
        }
        const fim = buffer.indexOf("\r\n");
        if (fim < 0) return;
        const linha = buffer.slice(0, fim);
        buffer = buffer.slice(fim + 2);
        const comando = linha.slice(0, 4).toUpperCase();
        if (comando === "MAIL") para = [];
        if (comando === "RCPT") para.push(linha.match(/<([^>]*)>/)?.[1] ?? "");
        if (comando === "DATA") {
          lendoCorpo = true;
          responder("354 pode mandar");
        } else if (comando === "QUIT") sock.end("221 tchau\r\n");
        else responder(comando === "EHLO" || comando === "HELO" ? "250 smtp-falso" : "250 ok");
      }
    });
    sock.on("error", () => {});
  });

  await new Promise<void>((ok) => servidor.listen(porta, "127.0.0.1", ok));

  return {
    porta: (servidor.address() as AddressInfo).port,
    caixa,
    /** espera chegar um e-mail pra esse endereco (o backend manda sem esperar, entao chega uns ms dps) */
    async esperar(endereco: string, filtro: (e: EmailRecebido) => boolean = () => true, timeoutMs = 5000) {
      const inicio = Date.now();
      for (;;) {
        const achou = caixa.findLast((e) => e.para.includes(endereco) && filtro(e));
        if (achou) return achou;
        if (Date.now() - inicio > timeoutMs) throw new Error(`nenhum e-mail chegou para ${endereco}`);
        await new Promise((r) => setTimeout(r, 50));
      }
    },
    fechar: () => new Promise<void>((ok) => servidor.close(() => ok())),
  };
}

/** codigo de 6 digitos do e-mail de recuperacao ("482 913" -> "482913") */
export const codigoDoEmail = (e: EmailRecebido) => e.texto.match(/\b(\d{3}) (\d{3})\b/)?.slice(1).join("") ?? "";
