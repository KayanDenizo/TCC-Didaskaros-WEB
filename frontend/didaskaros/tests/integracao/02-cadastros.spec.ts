// cadastros: o q o coordenador faz na tela tem q chegar certo no banco (e o erro da api tem q voltar pra tela)
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { abrir, anotarRequisicao, campo, conferir, contar, respostaDa, soDigitos, um } from "./apoio";
import { PORTAS } from "./ambiente";

const form = (page: Page) => page.locator("form").first();
const salvar = (page: Page, texto = "Cadastrar") => form(page).getByRole("button", { name: texto, exact: true }).click();
const aviso = (page: Page) => form(page).getByRole("status");

test.describe.serial("Cadastros", () => {
  test("TI-003 · RF004 · cadastra disciplina pela tela e ela é gravada no banco", async ({ page }) => {
    await abrir(page, "/disciplinas");
    await campo(page, "Nome").fill("Sociologia");
    await campo(page, "Sigla").fill("soc");
    const r = respostaDa(page, "POST", "/disciplinas");
    await salvar(page);
    anotarRequisicao("TI-003", "Cadastrar disciplina", await r, 201);
    await expect(aviso(page)).toContainText("Disciplina cadastrada");
    await expect(page.locator("tbody")).toContainText("Sociologia");

    const d = await um<{ sigla: string; exige_laboratorio: number }>("SELECT sigla, exige_laboratorio FROM disciplina WHERE nome = 'Sociologia'");
    const siglaNaTela = (await page.locator("tbody tr", { hasText: "Sociologia" }).locator("td").nth(1).textContent())?.trim();
    await conferir("TI-003", "Sigla da disciplina nova (a tela converte para maiúsculas)", siglaNaTela, d.sigla);
    await conferir("TI-003", "Disciplina nova exige laboratório?", "não", d.exige_laboratorio ? "sim" : "não");
  });

  test("TI-004 · RF004 · edita a disciplina e a alteração vai para o banco", async ({ page }) => {
    await abrir(page, "/disciplinas");
    await page.locator("tbody tr", { hasText: "Sociologia" }).click();
    await form(page).getByRole("checkbox").check();
    const r = respostaDa(page, "PUT", /^\/disciplinas\/\d+$/);
    await salvar(page, "Salvar alterações");
    anotarRequisicao("TI-004", "Salvar disciplina editada", await r, 200);
    await expect(aviso(page)).toContainText("Alterações salvas");
    const tipoNaTela = (await page.locator("tbody tr", { hasText: "Sociologia" }).locator("td").nth(2).textContent())?.trim();
    const d = await um<{ exige_laboratorio: number }>("SELECT exige_laboratorio FROM disciplina WHERE nome = 'Sociologia'");
    await conferir("TI-004", "Tipo de sala exigido pela disciplina", tipoNaTela, d.exige_laboratorio ? "Laboratório" : "Comum");
  });

  test("TI-005 · RF006 · cadastra laboratório com a capacidade informada", async ({ page }) => {
    await abrir(page, "/salas");
    await campo(page, "Nome").fill("Lab. Informática 3");
    await campo(page, "Tipo").selectOption("LABORATORIO");
    await campo(page, "Capacidade (alunos)").fill("32");
    const r = respostaDa(page, "POST", "/salas");
    await salvar(page);
    anotarRequisicao("TI-005", "Cadastrar sala", await r, 201);
    await expect(aviso(page)).toContainText("Sala cadastrada");
    const linha = page.locator("tbody tr", { hasText: "Lab. Informática 3" });
    const s = await um<{ tipo: string; capacidade: number }>("SELECT tipo, capacidade FROM sala WHERE nome = 'Lab. Informática 3'");
    await conferir("TI-005", "Tipo da sala nova", (await linha.locator("td").nth(1).textContent())?.trim(), s.tipo === "LABORATORIO" ? "Laboratório" : "Sala comum");
    await conferir("TI-005", "Capacidade da sala nova", (await linha.locator("td").nth(2).textContent())?.trim(), `${s.capacidade} alunos`);
  });

  test("TI-006 · RF006 · sala com nome repetido: a API recusa e a tela mostra o motivo", async ({ page }) => {
    await abrir(page, "/salas");
    const antes = await contar("SELECT COUNT(*) n FROM sala WHERE nome = 'Sala 101'");
    await campo(page, "Nome").fill("Sala 101");
    const r = respostaDa(page, "POST", "/salas");
    await salvar(page);
    const resp = await r;
    anotarRequisicao("TI-006", "Cadastrar sala com nome que já existe", resp, 409);
    expect(resp.status()).toBe(409);
    const erroApi = (await resp.json()).erro as string;
    await expect(form(page).getByText(erroApi)).toBeVisible();
    await conferir("TI-006", "Salas chamadas “Sala 101” no banco depois da tentativa", await contar("SELECT COUNT(*) n FROM sala WHERE nome = 'Sala 101'"), antes);
  });

  test("TI-007 · RF003 · RF007 · cadastra professor com disciplina, contrato e horário indisponível", async ({ page }) => {
    await abrir(page, "/professores");
    await campo(page, "Nome completo").fill("Helena Prado");
    await campo(page, "E-mail institucional").fill("helena.prado@etec.sp.gov.br");
    await campo(page, "Telefone").fill("11987654321");
    await campo(page, "Contrato").selectOption("DETERMINADO");
    await campo(page, "Pontuação CPS").fill("77.5");
    await form(page).getByRole("button", { name: "Sociologia", exact: true }).click();
    await form(page).getByRole("button", { name: "Seg, 1ª aula" }).click();
    await form(page).getByRole("button", { name: "Seg, 2ª aula" }).click();
    const r = respostaDa(page, "POST", "/professores");
    await salvar(page);
    anotarRequisicao("TI-007", "Cadastrar professor", await r, 201);
    await expect(aviso(page)).toContainText("Professor cadastrado");

    const p = await um<{ id: number; telefone: string; contrato: string; pontuacao_cps: string }>(
      "SELECT id, telefone, contrato, pontuacao_cps FROM professor WHERE email = 'helena.prado@etec.sp.gov.br'");
    const linha = page.locator("tbody tr", { hasText: "Helena Prado" });
    await conferir("TI-007", "Contrato", (await linha.locator("td").nth(3).textContent())?.trim(), p.contrato === "DETERMINADO" ? "Determ." : "Indeterm.");
    // a tela mostra com virgula (77,5) e o banco guarda com ponto (77.50)
    await conferir("TI-007", "Pontuação CPS", (await linha.locator("td").nth(4).textContent())?.trim(), Number(p.pontuacao_cps).toLocaleString("pt-BR"));
    await conferir("TI-007", "Disciplinas habilitadas", (await linha.locator("td").nth(1).textContent())?.trim(),
      (await um<{ s: string }>("SELECT GROUP_CONCAT(d.sigla) s FROM habilitacao h JOIN disciplina d ON d.id = h.disciplina_id WHERE h.professor_id = ?", [p.id])).s);
    await conferir("TI-007", "Horários indisponíveis", (await linha.locator("td").nth(2).textContent())?.trim(),
      `${await contar("SELECT COUNT(*) n FROM indisponibilidade WHERE professor_id = ?", [p.id])} horários`);
    // o telefone nao aparece na lista: abre o professor e le o campo, q vem da api
    await linha.click();
    await conferir("TI-007", "Telefone (campo do formulário ao abrir o professor)", await campo(page, "Telefone").inputValue(), p.telefone);
  });

  test("TI-008 · RF003 · RF007 · adiciona compromisso em outra unidade ao professor", async ({ page }) => {
    await abrir(page, "/professores");
    await page.locator("tbody tr", { hasText: "Helena Prado" }).click();
    await form(page).getByRole("button", { name: "+ Adicionar compromisso" }).click();
    await form(page).getByPlaceholder("Onde? Ex: ETEC Vila Nova").fill("FATEC Ipiranga");
    const r = respostaDa(page, "PUT", /^\/professores\/\d+$/);
    await salvar(page, "Salvar alterações");
    anotarRequisicao("TI-008", "Salvar professor com compromisso externo", await r, 200);
    await expect(aviso(page)).toContainText("Alterações salvas");
    const c = await um<{ descricao: string; dia: number; ini: string; fim: string }>(
      `SELECT c.descricao, c.dia, TIME_FORMAT(c.hora_inicio, '%H:%i') ini, TIME_FORMAT(c.hora_fim, '%H:%i') fim
       FROM compromisso_externo c JOIN professor p ON p.id = c.professor_id WHERE p.email = 'helena.prado@etec.sp.gov.br'`);
    await conferir("TI-008", "Compromisso externo (local)", "FATEC Ipiranga", c.descricao);
    await conferir("TI-008", "Compromisso externo (dia e horário padrão da tela)", "Seg 19:00–23:00", `${["Seg", "Ter", "Qua", "Qui", "Sex"][c.dia]} ${c.ini}–${c.fim}`);
  });

  test("TI-009 · RF005 · cadastra turma com carga horária e o curso é criado no banco", async ({ page }) => {
    await abrir(page, "/turmas");
    await campo(page, "Código").fill("1adm");
    await campo(page, "Alunos").fill("36");
    await campo(page, "Curso").fill("Administração");
    await campo(page, "Turno").selectOption("TARDE");
    await form(page).getByRole("button", { name: "Adicionar disciplina" }).click();
    await form(page).getByRole("button", { name: "Adicionar disciplina" }).click();
    const r = respostaDa(page, "POST", "/turmas");
    await salvar(page);
    anotarRequisicao("TI-009", "Cadastrar turma", await r, 201);
    await expect(aviso(page)).toContainText("Turma cadastrada");
    const t = await um<{ id: number; turno: string; qtd_alunos: number; curso: string }>(
      "SELECT t.id, t.turno, t.qtd_alunos, c.nome curso FROM turma t JOIN curso c ON c.id = t.curso_id WHERE t.codigo = '1ADM'");
    const cargas = await um<{ n: number; total: number }>("SELECT COUNT(*) n, SUM(aulas_semanais) total FROM turma_disciplina_professor WHERE turma_id = ?", [t.id]);
    const linha = page.locator("tbody tr", { hasText: "1ADM" });
    await conferir("TI-009", "Curso da turma", "Administração", t.curso);
    await conferir("TI-009", "Turno", (await linha.locator("td").nth(1).textContent())?.trim(), { MANHA: "Manhã", TARDE: "Tarde", NOITE: "Noite" }[t.turno]);
    await conferir("TI-009", "Quantidade de alunos", (await linha.locator("td").nth(2).textContent())?.trim(), t.qtd_alunos);
    await conferir("TI-009", "Carga horária (disciplinas · aulas)", (await linha.locator("td").nth(3).textContent())?.trim(), `${cargas.n} disc. · ${cargas.total} aulas`);
  });

  test("TI-010 · RF003 · erro de preenchimento é barrado na tela, sem chamar a API", async ({ page }) => {
    await abrir(page, "/professores");
    const antes = await contar("SELECT COUNT(*) n FROM professor");
    let chamadas = 0;
    page.on("request", (q) => { if (q.method() === "POST" && new URL(q.url()).pathname === "/api/professores") chamadas++; });
    await campo(page, "Nome completo").fill("Sem Email");
    await salvar(page);
    await expect(form(page).getByText("Informe um e-mail válido.")).toBeVisible();
    await page.waitForTimeout(500);
    await conferir("TI-010", "Requisições POST /api/professores enviadas", chamadas, 0);
    await conferir("TI-010", "Professores no banco depois da tentativa", await contar("SELECT COUNT(*) n FROM professor"), antes);
  });

  test("TI-011 · RF003 · exclui o professor e as ligações dele somem do banco", async ({ page }) => {
    await abrir(page, "/professores");
    const { id } = await um<{ id: number }>("SELECT id FROM professor WHERE email = 'helena.prado@etec.sp.gov.br'");
    await page.locator("tbody tr", { hasText: "Helena Prado" }).click();
    page.once("dialog", (d) => d.accept());
    const r = respostaDa(page, "DELETE", `/professores/${id}`);
    await form(page).getByRole("button", { name: "Excluir", exact: true }).click();
    anotarRequisicao("TI-011", "Excluir professor", await r, 204);
    await expect(aviso(page)).toContainText("Professor excluído");
    await expect(page.locator("tbody")).not.toContainText("Helena Prado");
    await conferir("TI-011", "Professor no banco", await contar("SELECT COUNT(*) n FROM professor WHERE id = ?", [id]), 0);
    await conferir("TI-011", "Habilitações, indisponibilidades e compromissos do professor",
      await contar(`SELECT (SELECT COUNT(*) FROM habilitacao WHERE professor_id = ?) + (SELECT COUNT(*) FROM indisponibilidade WHERE professor_id = ?)
                   + (SELECT COUNT(*) FROM compromisso_externo WHERE professor_id = ?) n`, [id, id, id]), 0);
  });

  test("TI-026 · RF001 · cadastra aluno em duas turmas pela tela e as matrículas vão pra turma_aluno", async ({ page }) => {
    await abrir(page, "/alunos");
    await campo(page, "Nome completo").fill("Bruna Teixeira");
    await campo(page, "RM").fill("24077");
    await campo(page, "CPF").fill("28471590379");
    await campo(page, "E-mail").fill("bruna.teixeira@etec.sp.gov.br");
    await form(page).getByRole("button", { name: "1DS · Manhã", exact: true }).click();
    await form(page).getByRole("button", { name: "2INFO · Noite", exact: true }).click();
    const r = respostaDa(page, "POST", "/alunos");
    await salvar(page);
    anotarRequisicao("TI-026", "Cadastrar aluno", await r, 201);
    await expect(aviso(page)).toContainText("Aluno cadastrado");

    const a = await um<{ id: number; cpf: string }>("SELECT id, cpf FROM aluno WHERE rm = '24077'");
    const linha = page.locator("tbody tr", { hasText: "Bruna Teixeira" });
    await conferir("TI-026", "CPF (tela com máscara × banco só com números)", (await linha.locator("td").nth(2).textContent())?.trim(), a.cpf, soDigitos);
    await conferir("TI-026", "Turmas do aluno", (await linha.locator("td").nth(3).textContent())?.trim(),
      (await um<{ s: string }>("SELECT GROUP_CONCAT(t.codigo ORDER BY t.codigo SEPARATOR ' · ') s FROM turma_aluno ta JOIN turma t ON t.id = ta.turma_id WHERE ta.aluno_id = ?", [a.id])).s);
  });

  test("TI-027 · RF002 · RF003 · cadastra professor com RM e senha do app; no banco a senha fica só como hash", async ({ page }) => {
    await abrir(page, "/professores");
    await campo(page, "Nome completo").fill("Otávio Mendes");
    await campo(page, "E-mail institucional").fill("otavio.mendes@etec.sp.gov.br");
    await campo(page, "RM").fill("3001");
    await campo(page, "Senha do app").fill("app12345");
    await form(page).getByRole("button", { name: "Seg, 1ª aula" }).click();
    await form(page).getByRole("button", { name: "Seg, 2ª aula" }).click();
    const r = respostaDa(page, "POST", "/professores");
    await salvar(page);
    anotarRequisicao("TI-027", "Cadastrar professor com RM e senha do app", await r, 201);
    await expect(aviso(page)).toContainText("Professor cadastrado");

    const p = await um<{ cod_professor: string; senha_hash: string }>("SELECT cod_professor, senha_hash FROM professor WHERE email = 'otavio.mendes@etec.sp.gov.br'");
    const linha = page.locator("tbody tr", { hasText: "Otávio Mendes" });
    await conferir("TI-027", "RM do professor (usado no login do app)", (await linha.textContent())?.match(/RM (\d+)/)?.[1], p.cod_professor);
    await conferir("TI-027", "Senha do app guardada como hash bcrypt, nunca em texto", "hash bcrypt", /^\$2[aby]\$10\$/.test(p.senha_hash) && !p.senha_hash.includes("app12345") ? "hash bcrypt" : p.senha_hash);
  });

  // o app do professor manda a disponibilidade pra api (PUT /api/app/...). aqui o teste faz o papel do app
  const mudarPeloApp = async (request: APIRequestContext, indisponiveis: object[]) => {
    const { id } = await um<{ id: number }>("SELECT id FROM professor WHERE email = 'otavio.mendes@etec.sp.gov.br'");
    const r = await request.put(`http://localhost:${PORTAS.api}/api/app/professores/${id}/disponibilidade`, { data: { indisponiveis } });
    expect(r.status()).toBe(200);
    return id;
  };

  test("TI-028 · RF020 · professor muda a disponibilidade pelo app e a tela de professores atualiza sozinha", async ({ page, request }) => {
    await abrir(page, "/professores");
    const linha = page.locator("tbody tr", { hasText: "Otávio Mendes" });
    await expect(linha.locator("td").nth(2)).toHaveText("2 horários");
    await linha.click();

    const id = await mudarPeloApp(request, [
      { turno: "MANHA", dia: 0, ordem: 0 }, { turno: "MANHA", dia: 0, ordem: 1 }, { turno: "MANHA", dia: 4, ordem: 5 },
    ]);
    // sem recarregar a pagina: a lista busca de novo sozinha (5 s) e o form aberto acompanha
    await expect(linha.locator("td").nth(2)).toHaveText("3 horários", { timeout: 12_000 });
    await expect(aviso(page)).toContainText("Atualizado agora com uma mudança feita no app");
    await expect(form(page).getByRole("button", { name: "Sex, 6ª aula" })).toHaveClass(/bg-red-400/);
    await conferir("TI-028", "Horários indisponíveis depois da mudança feita no app (sem recarregar a tela)",
      (await linha.locator("td").nth(2).textContent())?.trim(),
      `${await contar("SELECT COUNT(*) n FROM indisponibilidade WHERE professor_id = ?", [id])} horários`);
  });

  test("TI-029 · RF020 · se o coordenador está editando quando o app muda, a tela avisa em vez de apagar o que ele digitou", async ({ page, request }) => {
    await abrir(page, "/professores");
    const linha = page.locator("tbody tr", { hasText: "Otávio Mendes" });
    await linha.click();
    await campo(page, "Telefone").fill("11911112222");

    const id = await mudarPeloApp(request, [{ turno: "NOITE", dia: 2, ordem: 0 }]);
    const alerta = form(page).getByText("Esse cadastro mudou no app enquanto você editava");
    await expect(alerta).toBeVisible({ timeout: 12_000 });
    // o q ele digitou continua la ate ele decidir
    await expect(campo(page, "Telefone")).toHaveValue("(11) 91111-2222");
    await form(page).getByRole("button", { name: "Carregar o que mudou" }).click();
    await expect(alerta).toBeHidden();
    const { telefone } = await um<{ telefone: string }>("SELECT telefone FROM professor WHERE id = ?", [id]);
    await conferir("TI-029", "Telefone depois de carregar o que mudou no app (volta ao do banco)", await campo(page, "Telefone").inputValue(), telefone);
    const n = await contar("SELECT COUNT(*) n FROM indisponibilidade WHERE professor_id = ?", [id]);
    await conferir("TI-029", "Horários indisponíveis na lista × banco depois da mudança no app",
      (await linha.locator("td").nth(2).textContent())?.trim(), `${n} horário${n === 1 ? "" : "s"}`);
  });
});
