// recria o banco de teste com a escola de exemplo antes de rodar os testes de integracao
import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BANCO_TESTE } from "./ambiente";

export default function prepararBanco() {
  if (BANCO_TESTE === "didaskaros") throw new Error("os testes de integração nunca rodam no banco de verdade (didaskaros)");
  const backend = fileURLToPath(new URL("../../../../backend", import.meta.url));
  execSync("npx tsx src/scripts/setup-db.ts", { cwd: backend, env: { ...process.env, DB_NAME: BANCO_TESTE }, stdio: "pipe" });
  rmSync(fileURLToPath(new URL("../../test-results/integracao-tabelas.jsonl", import.meta.url)), { force: true });
}
