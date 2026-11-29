// grade: gerar pelo assistente (IA falsa), ver por turma/professor/sala, ajustar pela conversa,
// publicar, achar conflito e excluir. tudo conferido no banco
import { expect, test, type Page } from "@playwright/test";
import { abrir, anotarRequisicao, conferir, contar, respostaDa, sql, um } from "./apoio";

const TERCA = 1;
const ids: { gerada: number; ajustada: number } = { gerada: 0, ajustada: 0 };

async function gerarPeloAssistente(page: Page, caso: string) {
  await abrir(page, "/gerar-grade");
  await page.getByRole("button", { name: "Próximo" }).click();
  await page.getByRole("button", { name: "Próximo" }).click();
  const r = respostaDa(page, "POST", "/grades/gerar");
  const job = respostaDa(page, "GET", /^\/grades\/jobs\//);
  await page.getByRole("button", { name: "Gerar grade" }).first().click();
  anotarRequisicao(caso, "Gerar grade (inicia o processamento)", await r, 202);
  anotarRequisicao(caso, "Acompanhar o processamento", await job, 200);
  await expect(page.getByText(/Grade gerada (sem|com \d+) conflito/)).toBeVisible({ timeout: 45_000 });
  return Number((await page.getByText(/^Grade #\d+ ·/).textContent())!.match(/#(\d+)/)![1]);
}

/** celulas preenchidas na grade da tela; coluna = dia (opcional) */
async function aulasNaTela(page: Page, dia?: number) {
  const linhas = page.locator("main table tbody tr");
  if (dia === undefined) return linhas.locator("td div.border-l-4, td div.border-l-\\[3px\\]").count();
  return linhas.locator(`td:nth-child(${dia + 2})`).locator("div.border-l-4, div.border-l-\\[3px\\]").count();
}

async function escolher(page: Page, modo: string, texto: string) {
  await page.getByRole("button", { name: modo, exact: true }).click();
  const sel = page.locator("main select").first();
  const valor = await sel.locator("option", { hasText: texto }).first().getAttribute("value");
  await sel.selectOption(valor!);
}

test.describe.serial("Grade horária", () => {
  test("TI-012 · RF008 · RF007 · gera a grade da manhã pelo assistente e grava no banco", async ({ page }) => {
    ids.gerada = await gerarPeloAssistente(page, "TI-012");
    const g = await um<{ turno: string; status: string; violacoes: unknown[]; aulas: number }>(
      "SELECT turno, status, violacoes, (SELECT COUNT(*) FROM grade_aula WHERE grade_id = g.id) aulas FROM grade g WHERE id = ?", [ids.gerada]);
    const esperado = await contar(
      "SELECT SUM(c.aulas_semanais) n FROM turma_disciplina_professor c JOIN turma t ON t.id = c.turma_id WHERE t.turno = 'MANHA'");
    const resumo = (await page.getByText(/^Grade #\d+ ·/).textContent())!;
    await conferir("TI-012", "Aulas da grade (tela × banco)", resumo.match(/· (\d+) aulas/)![1], g.aulas);
    await conferir("TI-012", "Aulas gravadas × carga horária das turmas da manhã", g.aulas, esperado);
    await conferir("TI-012", "Situação da grade nova", (await page.getByText("Rascunho", { exact: true }).first().textContent())?.trim(), g.status === "RASCUNHO" ? "Rascunho" : g.status);
    await conferir("TI-012", "Conflitos (validador)", "0", (Array.isArray(g.violacoes) ? g.violacoes : JSON.parse(String(g.violacoes))).length);
  });

  test("TI-013 · RF010 · a grade na tela bate com o banco por turma, professor e sala", async ({ page }) => {
    await abrir(page, `/grades?id=${ids.gerada}`);
    await escolher(page, "Por Turma", "1DS");
    await expect(page.locator("main table tbody")).toBeVisible();
    await conferir("TI-013", "Aulas da turma 1DS", await aulasNaTela(page),
      await contar("SELECT COUNT(*) n FROM grade_aula a JOIN turma t ON t.id = a.turma_id WHERE a.grade_id = ? AND t.codigo = '1DS'", [ids.gerada]));
    await escolher(page, "Por Professor", "João Silva");
    await conferir("TI-013", "Aulas do professor João Silva", await aulasNaTela(page),
      await contar("SELECT COUNT(*) n FROM grade_aula a JOIN professor p ON p.id = a.professor_id WHERE a.grade_id = ? AND p.nome = 'João Silva'", [ids.gerada]));
    await escolher(page, "Por Sala", "Lab. Informática 1");
    await conferir("TI-013", "Aulas no Lab. Informática 1", await aulasNaTela(page),
      await contar("SELECT COUNT(*) n FROM grade_aula a JOIN sala s ON s.id = a.sala_id WHERE a.grade_id = ? AND s.nome = 'Lab. Informática 1'", [ids.gerada]));
  });

  test("TI-014 · RF013 · ajuste pela conversa com a IA cria nova versão sem conflito", async ({ page }) => {
    const base = await gerarPeloAssistente(page, "TI-014");
    const antes = await contar("SELECT COUNT(*) n FROM grade_aula a JOIN professor p ON p.id = a.professor_id WHERE a.grade_id = ? AND p.nome = 'João Silva' AND a.dia = ?", [base, TERCA]);
    const caixa = page.locator("textarea");
    await caixa.fill("Tire as aulas do João das terças-feiras");
    const r = respostaDa(page, "POST", `/grades/${base}/ajustar`);
    await page.getByRole("button", { name: "Enviar" }).click();
    anotarRequisicao("TI-014", "Pedir ajuste à IA", await r, 202);
    await expect(page.getByText(/Nova versão #\d+/)).toBeVisible({ timeout: 45_000 });
    ids.ajustada = Number((await page.getByText(/Nova versão #\d+/).textContent())!.match(/#(\d+)/)![1]);
    const depois = await contar("SELECT COUNT(*) n FROM grade_aula a JOIN professor p ON p.id = a.professor_id WHERE a.grade_id = ? AND p.nome = 'João Silva' AND a.dia = ?", [ids.ajustada, TERCA]);
    // a resposta aparece na conversa e nas observacoes da nova versao, vale a da conversa
    const resposta = (await page.getByText(/^(Pronto\.|Consegui mover)/).first().textContent())!;
    const movidas = resposta.startsWith("Pronto.") ? antes : Number(resposta.match(/mover (\d+)/)![1]);
    await conferir("TI-014", `Aulas de João Silva na terça (antes do ajuste: ${antes})`, antes - movidas, depois);
    const v = await um<{ violacoes: unknown }>("SELECT violacoes FROM grade WHERE id = ?", [ids.ajustada]);
    await conferir("TI-014", "Conflitos da nova versão", (await page.getByText(/Nova versão #\d+/).textContent())!.includes("✓") ? 0 : "≥1",
      (Array.isArray(v.violacoes) ? v.violacoes : JSON.parse(String(v.violacoes))).length);
    await conferir("TI-014", "Aulas da nova versão × versão original",
      await contar("SELECT COUNT(*) n FROM grade_aula WHERE grade_id = ?", [ids.ajustada]), await contar("SELECT COUNT(*) n FROM grade_aula WHERE grade_id = ?", [base]));
  });

  test("TI-015 · RF017 · publica pela tela e a publicada anterior é arquivada no banco", async ({ page }) => {
    await abrir(page, `/grades?id=${ids.gerada}`);
    let r = respostaDa(page, "PATCH", `/grades/${ids.gerada}/status`);
    await page.getByRole("button", { name: "Publicar", exact: true }).click();
    anotarRequisicao("TI-015", "Publicar a primeira grade", await r, 200);
    await expect(page.getByText("Publicada", { exact: true }).first()).toBeVisible();
    await conferir("TI-015", `Situação da grade #${ids.gerada} depois de publicar`, "PUBLICADA",
      (await um<{ status: string }>("SELECT status FROM grade WHERE id = ?", [ids.gerada])).status);

    await abrir(page, `/grades?id=${ids.ajustada}`);
    r = respostaDa(page, "PATCH", `/grades/${ids.ajustada}/status`);
    await page.getByRole("button", { name: "Publicar", exact: true }).click();
    anotarRequisicao("TI-015", "Publicar a versão ajustada", await r, 200);
    await expect(page.locator("main button", { hasText: `Grade #${ids.gerada}` })).toContainText("Arquivada");
    const st = await sql<{ id: number; status: string }>("SELECT id, status FROM grade WHERE id IN (?, ?) ORDER BY id", [ids.gerada, ids.ajustada]);
    await conferir("TI-015", `Grade #${ids.gerada} depois da nova publicação`, "ARQUIVADA", st.find((x) => x.id === ids.gerada)!.status);
    await conferir("TI-015", `Grade #${ids.ajustada} depois da nova publicação`, "PUBLICADA", st.find((x) => x.id === ids.ajustada)!.status);
    await conferir("TI-015", "Grades publicadas da escola no banco", 1, await contar("SELECT COUNT(*) n FROM grade WHERE status = 'PUBLICADA'"));
  });

  test("TI-016 · RF012 · conflito gravado no banco aparece na tela ao revalidar e bloqueia a publicação", async ({ page }) => {
    // cria um choque de horario do mesmo professor em duas turmas (troca de horario dentro de uma turma)
    const rascunho = (await um<{ id: number }>("SELECT MAX(id) id FROM grade WHERE status = 'RASCUNHO'")).id;
    const [a, b] = await sql<{ id: number; turma_id: number; professor_id: number; dia: number; ordem: number }>(
      `SELECT a.id, a.turma_id, a.professor_id, a.dia, a.ordem FROM grade_aula a
       WHERE a.grade_id = ? AND a.professor_id = (SELECT professor_id FROM grade_aula WHERE grade_id = ? GROUP BY professor_id
         HAVING COUNT(DISTINCT turma_id) > 1 ORDER BY COUNT(*) DESC LIMIT 1) ORDER BY a.turma_id, a.dia, a.ordem`, [rascunho, rascunho]);
    const outra = (await sql<{ id: number; turma_id: number; professor_id: number; dia: number; ordem: number }>(
      `SELECT a.id, a.turma_id, a.professor_id, a.dia, a.ordem FROM grade_aula a WHERE a.grade_id = ? AND a.professor_id = ? AND a.turma_id <> ? LIMIT 1`,
      [rascunho, a.professor_id, a.turma_id]))[0];
    const ocupante = (await sql<{ id: number }>("SELECT id FROM grade_aula WHERE grade_id = ? AND turma_id = ? AND dia = ? AND ordem = ?", [rascunho, outra.turma_id, a.dia, a.ordem]))[0];
    if (ocupante) await sql("UPDATE grade_aula SET dia = ?, ordem = ? WHERE id = ?", [outra.dia, outra.ordem, ocupante.id]);
    await sql("UPDATE grade_aula SET dia = ?, ordem = ? WHERE id = ?", [a.dia, a.ordem, outra.id]);
    void b;

    await abrir(page, `/grades?id=${rascunho}`);
    const r = respostaDa(page, "POST", `/grades/${rascunho}/validar`);
    await page.getByRole("button", { name: "Revalidar conflitos" }).click();
    anotarRequisicao("TI-016", "Revalidar conflitos", await r, 200);
    const lista = page.locator("main").getByText("Conflitos encontrados pelo validador").locator("xpath=following-sibling::ul[1]/li");
    await expect(lista.first()).toBeVisible();
    const v = await um<{ violacoes: unknown }>("SELECT violacoes FROM grade WHERE id = ?", [rascunho]);
    const noBanco = Array.isArray(v.violacoes) ? v.violacoes : JSON.parse(String(v.violacoes));
    await conferir("TI-016", "Conflitos listados na tela × gravados", await lista.count(), noBanco.length);
    await conferir("TI-016", "Conflito de professor encontrado", noBanco.some((x: { regra: string }) => x.regra === "conflito-professor") ? "sim" : "não", "sim");
    const publicar = page.getByRole("button", { name: "Publicar", exact: true });
    await expect(publicar).toBeDisabled();
    await conferir("TI-016", "Botão Publicar × conflitos gravados", await publicar.isDisabled() ? "desabilitado" : "habilitado",
      noBanco.length ? "desabilitado" : "habilitado");
  });

  test("TI-017 · RF017 · exclui a grade em rascunho pela tela e as aulas somem do banco", async ({ page }) => {
    const rascunho = (await um<{ id: number }>("SELECT MAX(id) id FROM grade WHERE status = 'RASCUNHO'")).id;
    await abrir(page, `/grades?id=${rascunho}`);
    await page.getByRole("button", { name: "Excluir", exact: true }).click();
    const r = respostaDa(page, "DELETE", `/grades/${rascunho}`);
    await page.getByRole("button", { name: "Excluir grade" }).click();
    anotarRequisicao("TI-017", "Excluir grade", await r, 204);
    await expect(page.locator("main button", { hasText: `Grade #${rascunho}` })).toHaveCount(0);
    await conferir("TI-017", `Grade #${rascunho} no banco`, 0, await contar("SELECT COUNT(*) n FROM grade WHERE id = ?", [rascunho]));
    await conferir("TI-017", `Aulas da grade #${rascunho} no banco`, 0, await contar("SELECT COUNT(*) n FROM grade_aula WHERE grade_id = ?", [rascunho]));
  });
});
