import { Router } from "express";
import { z } from "zod";
import { exec, select, transaction } from "../db.js";
import { HttpError, idParam, parse } from "../http.js";
import type { Turno } from "../grade/tipos.js";

// notificacoes (RF016 e RF023): a coordenacao escreve aqui no web e o professor ou aluno ve no app.
// o app nao recebe push de verdade, ele pergunta de tempos em tempos (rotas la no app-mobile.ts)

export const PUBLICOS = ["PROFESSOR", "ALUNO"] as const;
type Publico = (typeof PUBLICOS)[number];

const TURNO_ROTULO: Record<Turno, string> = { MANHA: "Manhã", TARDE: "Tarde", NOITE: "Noite" };

type Pessoa = { id: number; nome: string; detalhe: string | null };
type TurmaComPessoas = { id: number; codigo: string; rotulo: string; pessoaIds: number[] };

async function pessoasDaEscola(unidadeId: number, publico: Publico) {
  return publico === "PROFESSOR"
    ? select<Pessoa>("SELECT id, nome, CONCAT('RM ', cod_professor) AS detalhe FROM professor WHERE escola_id = ? ORDER BY nome", [unidadeId])
    : select<Pessoa>("SELECT id, nome, CONCAT('RM ', rm) AS detalhe FROM aluno WHERE escola_id = ? ORDER BY nome", [unidadeId]);
}

/**
 * turmas da escola e quem recebe por cada uma. professor da turma = o q ta na carga horaria dela
 * ou da aula nela na grade publicada (no cadastro quase sempre fica sem professor, quem decide e a grade).
 * aluno da turma = quem ta matriculado (turma_aluno)
 */
async function turmasComPessoas(unidadeId: number, publico: Publico): Promise<TurmaComPessoas[]> {
  const turmas = await select<{ id: number; codigo: string; turno: Turno }>(
    "SELECT id, codigo, turno FROM turma WHERE escola_id = ? ORDER BY codigo", [unidadeId],
  );
  const ligacoes = publico === "PROFESSOR"
    ? await select<{ turmaId: number; pessoaId: number }>(
      `SELECT tdp.turma_id AS turmaId, tdp.professor_id AS pessoaId
       FROM turma_disciplina_professor tdp JOIN turma t ON t.id = tdp.turma_id
       WHERE t.escola_id = ? AND tdp.professor_id IS NOT NULL
       UNION
       SELECT ga.turma_id, ga.professor_id
       FROM grade_aula ga JOIN grade g ON g.id = ga.grade_id
       WHERE g.escola_id = ? AND g.status = 'PUBLICADA'`, [unidadeId, unidadeId])
    : await select<{ turmaId: number; pessoaId: number }>(
      `SELECT ta.turma_id AS turmaId, ta.aluno_id AS pessoaId
       FROM turma_aluno ta JOIN turma t ON t.id = ta.turma_id WHERE t.escola_id = ?`, [unidadeId]);
  return turmas.map((t) => ({
    id: t.id,
    codigo: t.codigo,
    rotulo: `${t.codigo} · ${TURNO_ROTULO[t.turno]}`,
    pessoaIds: [...new Set(ligacoes.filter((l) => l.turmaId === t.id).map((l) => l.pessoaId))],
  }));
}

/** "1DS", "1DS e 2DS", "1DS, 2DS e João Silva", e com muita coisa corta: "1DS, 2DS, 3DS e mais 4" */
export function textoDoAlvo(nomes: string[]) {
  if (nomes.length <= 1) return nomes[0] ?? "";
  if (nomes.length > 4) return `${nomes.slice(0, 3).join(", ")} e mais ${nomes.length - 3}`;
  return `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}`;
}

export const envioSchema = z.object({
  publico: z.enum(PUBLICOS),
  todos: z.boolean().default(false),
  turmaIds: z.array(z.number().int().positive()).max(200).default([]),
  pessoaIds: z.array(z.number().int().positive()).max(2000).default([]),
  titulo: z.string().trim().min(1, "Escreva o título.").max(80, "O título tem até 80 caracteres."),
  mensagem: z.string().trim().min(1, "Escreva a mensagem.").max(1000, "A mensagem tem até 1000 caracteres."),
  /** agendada: quando sai, em milissegundos (Date.getTime()). sem isso sai na hora */
  enviarEm: z.number().int().positive().optional(),
});

export const notificacoesRouter = Router();

// lista pro campo Destinatarios: turmas (com quem recebe por elas) e pessoas, de professor e de aluno
notificacoesRouter.get("/destinatarios", async (req, res) => {
  const unidade = req.sessao.unidadeId;
  const [profTurmas, profPessoas, alunoTurmas, alunoPessoas] = await Promise.all([
    turmasComPessoas(unidade, "PROFESSOR"), pessoasDaEscola(unidade, "PROFESSOR"),
    turmasComPessoas(unidade, "ALUNO"), pessoasDaEscola(unidade, "ALUNO"),
  ]);
  res.json({
    PROFESSOR: { turmas: profTurmas, pessoas: profPessoas },
    ALUNO: { turmas: alunoTurmas, pessoas: alunoPessoas },
  });
});

// enviadas e agendadas, das mais novas pras mais velhas, com quantos ja abriram no app
notificacoesRouter.get("/", async (req, res) => {
  const linhas = await select<{
    id: number; publico: Publico; titulo: string; mensagem: string; alvo: string; enviarEm: number;
    agendada: number; destinatarios: number; lidas: number; autor: string | null;
  }>(
    `SELECT n.id, n.publico, n.titulo, n.mensagem, n.alvo, UNIX_TIMESTAMP(n.enviar_em) AS enviarEm,
            n.enviar_em > CURRENT_TIMESTAMP AS agendada,
            COUNT(d.id) AS destinatarios, COUNT(d.lida_em) AS lidas, c.nome AS autor
     FROM notificacao n
     LEFT JOIN notificacao_destinatario d ON d.notificacao_id = n.id
     LEFT JOIN coordenador c ON c.id = n.coordenador_id
     WHERE n.escola_id = ?
     GROUP BY n.id
     ORDER BY n.enviar_em DESC, n.id DESC
     LIMIT 100`,
    [req.sessao.unidadeId],
  );
  res.json(linhas.map((n) => ({ ...n, enviarEm: Number(n.enviarEm) * 1000, agendada: !!Number(n.agendada) })));
});

notificacoesRouter.post("/", async (req, res) => {
  const d = parse(envioSchema, req.body);
  const unidade = req.sessao.unidadeId;

  if (d.enviarEm !== undefined) {
    const agora = Date.now();
    if (d.enviarEm < agora + 60_000) throw new HttpError(400, "Escolha um horário pelo menos 1 minuto depois de agora.", "enviarEm");
    if (d.enviarEm > agora + 365 * 24 * 3600_000) throw new HttpError(400, "Dá pra agendar até 1 ano pra frente.", "enviarEm");
  }

  // quem recebe: todo mundo do publico, ou a soma das turmas escolhidas com as pessoas escolhidas
  const pessoas = await pessoasDaEscola(unidade, d.publico);
  let ids: number[];
  let alvo: string;
  if (d.todos) {
    ids = pessoas.map((p) => p.id);
    alvo = "todos";
  } else {
    const turmas = await turmasComPessoas(unidade, d.publico);
    const escolhidas = [...new Set(d.turmaIds)].map((id) => turmas.find((t) => t.id === id));
    if (escolhidas.some((t) => !t)) throw new HttpError(400, "Uma das turmas escolhidas não existe nesta unidade.", "destinatarios");
    const individuais = [...new Set(d.pessoaIds)].map((id) => pessoas.find((p) => p.id === id));
    if (individuais.some((p) => !p)) {
      throw new HttpError(400, `Um dos ${d.publico === "PROFESSOR" ? "professores" : "alunos"} escolhidos não existe nesta unidade.`, "destinatarios");
    }
    ids = [...new Set([...escolhidas.flatMap((t) => t!.pessoaIds), ...individuais.map((p) => p!.id)])];
    alvo = textoDoAlvo([...escolhidas.map((t) => t!.codigo), ...individuais.map((p) => p!.nome)]);
  }
  if (!ids.length) {
    const ninguem = d.publico === "PROFESSOR"
      ? "Ninguém vai receber: escolha professores ou turmas que já tenham professor na grade publicada."
      : "Ninguém vai receber: escolha alunos ou turmas que tenham alunos matriculados.";
    throw new HttpError(400, d.todos || d.turmaIds.length || d.pessoaIds.length ? ninguem : "Escolha quem vai receber.", "destinatarios");
  }

  const coluna = d.publico === "PROFESSOR" ? "professor_id" : "aluno_id";
  const id = await transaction(async (conn) => {
    const { insertId } = await exec(
      `INSERT INTO notificacao (escola_id, coordenador_id, publico, titulo, mensagem, alvo, enviar_em)
       VALUES (?, ?, ?, ?, ?, ?, COALESCE(FROM_UNIXTIME(?), CURRENT_TIMESTAMP))`,
      [unidade, req.sessao.coordenadorId, d.publico, d.titulo, d.mensagem, alvo.slice(0, 200),
        d.enviarEm === undefined ? null : Math.floor(d.enviarEm / 1000)],
      conn,
    );
    await exec(`INSERT INTO notificacao_destinatario (notificacao_id, ${coluna}) VALUES ?`, [ids.map((p) => [insertId, p])], conn);
    return insertId;
  });
  res.status(201).json({ id, destinatarios: ids.length, agendada: d.enviarEm !== undefined, alvo });
});

// so da pra cancelar a q ainda nao saiu. a q ja saiu ja ta no celular das pessoas
notificacoesRouter.delete("/:id", async (req, res) => {
  const { id } = parse(idParam, req.params);
  const { affectedRows } = await exec(
    "DELETE FROM notificacao WHERE id = ? AND escola_id = ? AND enviar_em > CURRENT_TIMESTAMP", [id, req.sessao.unidadeId],
  );
  if (!affectedRows) {
    const [existe] = await select("SELECT 1 FROM notificacao WHERE id = ? AND escola_id = ?", [id, req.sessao.unidadeId]);
    throw existe ? new HttpError(409, "Essa notificação já foi enviada, não dá mais pra cancelar.") : new HttpError(404, "Notificação não encontrada.");
  }
  res.status(204).end();
});

// --- lado do app ---

export type Destinatario = "professor" | "aluno";
const COLUNA: Record<Destinatario, string> = { professor: "professor_id", aluno: "aluno_id" };

const dataSP = (ms: number) => new Date(ms).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
const horaSP = (ms: number) => new Date(ms).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });

/** as q ja sairam pra essa pessoa, no formato da tela de notificacoes do app (data, titulo, autor, texto) */
export async function notificacoesDoApp(quem: Destinatario, id: number) {
  const linhas = await select<{ id: number; titulo: string; texto: string; enviadaEm: number; lida: number; autorNome: string | null; nivel: string | null }>(
    `SELECT n.id, n.titulo, n.mensagem AS texto, UNIX_TIMESTAMP(n.enviar_em) AS enviadaEm, d.lida_em IS NOT NULL AS lida,
            c.nome AS autorNome, c.nivel_acesso AS nivel
     FROM notificacao_destinatario d
     JOIN notificacao n ON n.id = d.notificacao_id
     LEFT JOIN coordenador c ON c.id = n.coordenador_id
     WHERE d.${COLUNA[quem]} = ? AND n.enviar_em <= CURRENT_TIMESTAMP
     ORDER BY n.enviar_em DESC, n.id DESC
     LIMIT 50`,
    [id],
  );
  const notificacoes = linhas.map((n) => {
    const ms = Number(n.enviadaEm) * 1000;
    return {
      id: String(n.id),
      data: dataSP(ms),
      hora: horaSP(ms),
      enviadaEm: ms,
      titulo: n.titulo,
      texto: n.texto,
      autor: { nome: n.autorNome ?? "Coordenação", cargo: n.nivel === "ADMIN" ? "Direção" : "Coordenação" },
      lida: !!Number(n.lida),
    };
  });
  return { naoLidas: notificacoes.filter((n) => !n.lida).length, notificacoes };
}

export const lidasSchema = z.object({ ids: z.array(z.coerce.number().int().positive()).max(200).optional() }).strict();

/** marca como lida (todas as q ja sairam, ou so as dos ids). e isso q faz o "% leram" do web subir */
export async function marcarLidas(quem: Destinatario, id: number, ids?: number[]) {
  if (ids && !ids.length) return;
  await exec(
    `UPDATE notificacao_destinatario d JOIN notificacao n ON n.id = d.notificacao_id
     SET d.lida_em = CURRENT_TIMESTAMP
     WHERE d.${COLUNA[quem]} = ? AND d.lida_em IS NULL AND n.enviar_em <= CURRENT_TIMESTAMP${ids ? " AND n.id IN (?)" : ""}`,
    ids ? [id, ids] : [id],
  );
}
