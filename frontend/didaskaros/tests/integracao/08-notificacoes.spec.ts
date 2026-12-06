// notificacoes: a coordenadora manda um aviso pra uma turma pela tela, confere no banco quem vai receber,
// dps um professor abre no app (PUT /api/app/.../lidas) e o "% leram" da lista sobe sozinho
import { expect, test, type Page } from "@playwright/test";
import { PORTAS } from "./ambiente";
import { abrir, anotarRequisicao, campo, CONTA_EXEMPLO, conferir, contar, respostaDa, um } from "./apoio";

const print = async (page: Page, nome: string) => test.info().attach(nome, { body: await page.screenshot(), contentType: "image/png" });

// professores de uma turma = os atribuidos nela + os da grade publicada (igual a api faz)
const PROFESSORES_DA_TURMA = `
  SELECT tdp.professor_id, tdp.turma_id FROM turma_disciplina_professor tdp WHERE tdp.professor_id IS NOT NULL
  UNION SELECT ga.professor_id, ga.turma_id FROM grade_aula ga JOIN grade g ON g.id = ga.grade_id WHERE g.status = 'PUBLICADA'`;

test("TI-030 · RF016 · RF023 · manda notificação pra turma pela tela e o % de lidas sobe qnd o professor abre no app", async ({ page, request }) => {
  const TITULO = "Conselho de classe na sexta";
  // pega uma turma da escola da Maria q ja tenha professor (sem professor a tela nem deixa enviar)
  const turma = await um<{ id: number; codigo: string }>(
    `SELECT t.id, t.codigo FROM turma t JOIN coordenador c ON c.escola_id = t.escola_id
     WHERE c.email = ? AND EXISTS (SELECT 1 FROM (${PROFESSORES_DA_TURMA}) x WHERE x.turma_id = t.id)
     ORDER BY t.codigo LIMIT 1`, [CONTA_EXEMPLO.email]);
  expect(turma, "turma com professor no banco de teste").toBeTruthy();

  await abrir(page, "/notificacoes");
  await expect(page.getByText("Nova notificação", { exact: true })).toBeVisible();

  // escolhe a turma no seletor de destinatarios
  const seletor = page.getByRole("combobox", { name: "Adicionar destinatário" });
  await seletor.click();
  await seletor.fill(turma.codigo);
  await page.getByRole("option", { name: new RegExp(`^${turma.codigo} ·`) }).click();
  await seletor.press("Escape");
  await expect(page.getByRole("button", { name: new RegExp(`^Tirar ${turma.codigo}`) })).toBeVisible();
  await expect(page.getByText(/(vai|vão) receber/)).toBeVisible();

  await campo(page, "Título").fill(TITULO);
  await campo(page, "Mensagem").fill("Sem aula no período da tarde. Tragam as notas fechadas.");
  await print(page, "1-preenchida");

  const envio = respostaDa(page, "POST", "/notificacoes");
  await page.getByRole("button", { name: "Enviar notificação" }).click();
  anotarRequisicao("TI-030", `Enviar notificação pra ${turma.codigo}`, await envio, 201);
  const aviso = page.getByRole("status").filter({ hasText: "Notificação enviada para" });
  await expect(aviso).toBeVisible();
  const naTela = Number((await aviso.textContent())?.match(/para (\d+)/)?.[1]);

  // no banco: a notificacao e um destinatario pra cada professor da turma
  const n = await um<{ id: number; publico: string; alvo: string }>("SELECT id, publico, alvo FROM notificacao WHERE titulo = ?", [TITULO]);
  expect(n, "notificação gravada").toBeTruthy();
  await conferir("TI-030", "Público da notificação", "PROFESSOR", n.publico);
  await conferir("TI-030", "Texto de pra quem foi", turma.codigo, n.alvo);
  const esperados = await contar(`SELECT COUNT(DISTINCT professor_id) AS n FROM (${PROFESSORES_DA_TURMA}) x WHERE x.turma_id = ?`, [turma.id]);
  const gravados = await contar("SELECT COUNT(*) AS n FROM notificacao_destinatario WHERE notificacao_id = ?", [n.id]);
  await conferir("TI-030", `Professores da ${turma.codigo} × destinatários gravados`, esperados, gravados);
  await conferir("TI-030", "Quantos vão receber (aviso da tela × banco)", naTela, gravados);

  const linha = page.locator("li").filter({ hasText: TITULO });
  await expect(linha).toContainText("0% leram");
  await expect(linha).toContainText("Entregue");
  await print(page, "2-enviada");

  // um professor abre o app: a notificacao aparece pra ele e ele marca como lida
  const prof = await um<{ professor_id: number }>("SELECT professor_id FROM notificacao_destinatario WHERE notificacao_id = ? ORDER BY professor_id LIMIT 1", [n.id]);
  const caixa = await (await request.get(`http://localhost:${PORTAS.api}/api/app/professores/${prof.professor_id}/notificacoes`)).json();
  expect(caixa.notificacoes.map((x: { titulo: string }) => x.titulo), "chegou no app do professor").toContain(TITULO);
  const lida = await request.put(`http://localhost:${PORTAS.api}/api/app/professores/${prof.professor_id}/notificacoes/lidas`, { data: {} });
  expect(lida.status()).toBe(200);

  // a lista pergunta de 5 em 5 s, entao em ate uns 10 s o numero tem q subir sem recarregar
  const pct = Math.round((1 / gravados) * 100);
  await expect(linha).toContainText(`${pct}% leram`, { timeout: 12_000 });
  const lidasNoBanco = await contar("SELECT COUNT(*) AS n FROM notificacao_destinatario WHERE notificacao_id = ? AND lida_em IS NOT NULL", [n.id]);
  await conferir("TI-030", "% de lidas (tela × banco)", `${pct}%`, `${Math.round((lidasNoBanco / gravados) * 100)}%`);
  await print(page, "3-lida-no-app");
});
