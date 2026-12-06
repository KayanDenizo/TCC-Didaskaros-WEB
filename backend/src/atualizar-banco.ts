import { readFileSync } from "node:fs";
import { exec, select } from "./db.js";

// banco criado antes de alguma mudanca do db.sql (recuperacao de senha, cpf por escola, notificacoes) fica sem as coisas novas.
// isso aqui cria o q faltar qnd o servidor sobe, pra ninguem ter q rodar o db:setup (q apaga tudo) so por isso.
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

  // cpf do professor era unico no banco todo, ai o mesmo professor nao entrava em 2 escolas
  const colunasCpf = await select<{ coluna: string }>(
    `SELECT COLUMN_NAME AS coluna FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'professor' AND INDEX_NAME = 'uq_professor_cpf'`,
  );
  if (colunasCpf.length === 1) {
    await exec("ALTER TABLE professor DROP INDEX uq_professor_cpf, ADD UNIQUE KEY uq_professor_cpf (escola_id, cpf)");
    console.log("Banco atualizado: cpf do professor agora é único por escola.");
  }

  // a ordem importa: notificacao_destinatario aponta pra notificacao
  for (const nome of ["recuperacao_senha", "notificacao", "notificacao_destinatario"]) {
    await criarSeFaltar(nome);
  }
}

async function criarSeFaltar(nome: string) {
  const [tabela] = await select(
    "SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?", [nome],
  );
  if (tabela) return;
  const schema = readFileSync(new URL("../../database/db.sql", import.meta.url), "utf8");
  const criar = schema.match(new RegExp(`CREATE TABLE ${nome} \\([\\s\\S]*?\\n\\);`))?.[0];
  if (!criar) throw new Error(`não achei o CREATE TABLE ${nome} no database/db.sql`);
  try {
    await exec(criar);
  } catch (err) {
    // usuario sem permissao de CREATE (tipo o `equipe` do railway): avisa o q fazer em vez de so dar erro
    if ((err as { code?: string }).code === "ER_TABLEACCESS_DENIED_ERROR") {
      throw new Error(`o usuário do banco não pode criar a tabela ${nome}. Suba o backend uma vez com o usuário root pra ela ser criada`);
    }
    throw err;
  }
  console.log(`Banco atualizado: tabela ${nome} criada.`);
}
