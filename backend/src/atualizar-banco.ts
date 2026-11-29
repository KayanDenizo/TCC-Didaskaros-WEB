import { readFileSync } from "node:fs";
import { exec, select } from "./db.js";

// banco criado antes da recuperacao de senha nao tem a coluna nem a tabela nova.
// isso aqui cria as duas qnd o servidor sobe, pra ninguem ter q rodar o db:setup (q apaga tudo) so por isso.
// o CREATE TABLE vem do proprio db.sql, assim nao fica a mesma tabela escrita em dois lugares
export async function atualizarBanco() {
  const [coluna] = await select(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'coordenador' AND COLUMN_NAME = 'senha_alterada_em'`,
  );
  if (!coluna) {
    await exec("ALTER TABLE coordenador ADD COLUMN senha_alterada_em TIMESTAMP NULL DEFAULT NULL");
    console.log("Banco atualizado: coluna coordenador.senha_alterada_em criada.");
  }

  const [tabela] = await select(
    "SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recuperacao_senha'",
  );
  if (!tabela) {
    const schema = readFileSync(new URL("../../database/db.sql", import.meta.url), "utf8");
    const criar = schema.match(/CREATE TABLE recuperacao_senha \([\s\S]*?\n\);/)?.[0];
    if (!criar) throw new Error("não achei o CREATE TABLE recuperacao_senha no database/db.sql");
    await exec(criar);
    console.log("Banco atualizado: tabela recuperacao_senha criada.");
  }
}
