// painel: os numeros da tela vem do banco, e cada escola so ve os dados dela
import { expect, test, type Page } from "@playwright/test";
import { abrir, conferir, contar, respostaDa, sql, um } from "./apoio";

async function numeroDoCartao(page: Page, rotulo: string, esperado: number) {
  const valor = page.locator(".painel-cartao", { hasText: rotulo }).locator("p.text-\\[32px\\]");
  await expect(valor).toHaveText(String(esperado), { timeout: 8_000 }); // espera a contagem animada terminar
  return (await valor.textContent())!.trim();
}

const escolaMaria = async () => (await um<{ escola_id: number }>("SELECT escola_id FROM coordenador WHERE email = 'maria.costa@etec.sp.gov.br'")).escola_id;

test.describe.serial("Painel e escolas", () => {
  test("TI-018 · RF010 · o painel mostra os mesmos totais do banco", async ({ page }) => {
    const resp = respostaDa(page, "GET", "/painel");
    await abrir(page, "/painel");
    await resp;
    const e = await escolaMaria();
    const n = async (t: string) => contar(`SELECT COUNT(*) n FROM ${t} WHERE escola_id = ?`, [e]);
    const grades = await sql<{ status: string; c: number }>("SELECT status, COALESCE(JSON_LENGTH(violacoes), 0) c FROM grade WHERE escola_id = ?", [e]);
    const rascunhos = grades.filter((g) => g.status === "RASCUNHO");
    const banco = {
      professores: await n("professor"), turmas: await n("turma"), disciplinas: await n("disciplina"), salas: await n("sala"),
      grades: grades.length, publicadas: grades.filter((g) => g.status === "PUBLICADA").length, rascunhos: rascunhos.length,
      conflitos: rascunhos.reduce((s, g) => s + Number(g.c), 0),
    };
    await conferir("TI-018", "Professores", await numeroDoCartao(page, "Professores", banco.professores), banco.professores);
    await conferir("TI-018", "Turmas", await numeroDoCartao(page, "Turmas", banco.turmas), banco.turmas);
    await conferir("TI-018", "Grades geradas", await numeroDoCartao(page, "Grades geradas", banco.grades), banco.grades);
    await conferir("TI-018", "Conflitos em rascunhos", await numeroDoCartao(page, "Conflitos em rascunhos", banco.conflitos), banco.conflitos);
    // linha de detalhe embaixo do numero do cartao
    const detalhe = async (rotulo: string, re: RegExp) =>
      (await page.locator(".painel-cartao", { hasText: rotulo }).locator("p.mt-2").textContent())!.match(re)![1];
    await conferir("TI-018", "Disciplinas cadastradas", await detalhe("Professores", /(\d+) disciplinas cadastradas/), banco.disciplinas);
    await conferir("TI-018", "Salas disponíveis", await detalhe("Turmas", /(\d+) salas disponíveis/), banco.salas);
    await conferir("TI-018", "Grades publicadas", await detalhe("Grades geradas", /(\d+) publicadas/), banco.publicadas);
    await conferir("TI-018", "Grades em rascunho", await detalhe("Grades geradas", /(\d+) rascunhos/), banco.rascunhos);

    // carga semanal do professor nas grades publicadas (cartao "Equipe docente")
    const linhaJoao = page.locator("main div.flex.items-baseline", { has: page.locator("p", { hasText: /^João Silva$/ }) }).first();
    const aulasJoao = await contar(`SELECT COUNT(*) n FROM grade_aula a JOIN grade g ON g.id = a.grade_id JOIN professor p ON p.id = a.professor_id
                                     WHERE g.status = 'PUBLICADA' AND p.nome = 'João Silva'`);
    await conferir("TI-018", "Aulas por semana de João Silva (grades publicadas)", (await linhaJoao.locator("span.tabular-nums").textContent())!.trim(), aulasJoao);
  });

  test("TI-019 · RNF007 · dados de outra escola não aparecem para a coordenadora", async ({ page }) => {
    await sql("INSERT IGNORE INTO escola (tipo, nome, municipio) VALUES ('ETEC', 'Escola Vizinha', 'Campinas')");
    const outra = (await um<{ id: number }>("SELECT id FROM escola WHERE nome = 'Escola Vizinha'")).id;
    await sql("INSERT IGNORE INTO professor (escola_id, nome, email) VALUES (?, 'Professor da Escola Vizinha', 'vizinha@etec.sp.gov.br')", [outra]);
    await sql("INSERT IGNORE INTO disciplina (escola_id, nome, sigla) VALUES (?, 'Disciplina da Escola Vizinha', 'VIZ')", [outra]);
    const e = await escolaMaria();

    await abrir(page, "/professores");
    await expect(page.locator("tbody tr").first()).toBeVisible();
    await expect(page.locator("tbody")).not.toContainText("Professor da Escola Vizinha");
    await conferir("TI-019", "Professores listados × professores da escola da coordenadora",
      await page.locator("tbody tr").count(), await contar("SELECT COUNT(*) n FROM professor WHERE escola_id = ?", [e]));
    await conferir("TI-019", "Professor da outra escola na lista", (await page.locator("tbody").textContent())!.includes("Escola Vizinha") ? "aparece" : "não aparece", "não aparece");

    await abrir(page, "/disciplinas");
    await expect(page.locator("tbody tr").first()).toBeVisible();
    await conferir("TI-019", "Disciplinas listadas × disciplinas da escola da coordenadora",
      await page.locator("tbody tr").count(), await contar("SELECT COUNT(*) n FROM disciplina WHERE escola_id = ?", [e]));
    await abrir(page, "/painel");
    const daEscola = await contar("SELECT COUNT(*) n FROM professor WHERE escola_id = ?", [e]);
    await conferir("TI-019", `Cartão “Professores” do painel (no banco há ${await contar("SELECT COUNT(*) n FROM professor")} somando as duas escolas)`,
      await numeroDoCartao(page, "Professores", daEscola), daEscola);
  });
});
