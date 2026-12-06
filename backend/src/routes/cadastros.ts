import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { exec, select, transaction, type Conn } from "../db.js";
import { HttpError, idParam, parse } from "../http.js";
import { cpfValido } from "../cpf.js";

export const TURNOS = ["MANHA", "TARDE", "NOITE"] as const;

/**
 * crud de tabela simples da unidade (disciplina, sala).
 * `colunas` liga o campo da api -> coluna no banco
 */
function crudSimples<S extends z.ZodObject>(tabela: string, colunas: Record<keyof z.infer<S> & string, string>, schema: S, ordem: string) {
  const r = Router();
  const campos = Object.entries(colunas) as [string, string][];
  const selectSql = `SELECT id, ${campos.map(([api, col]) => `${col} AS ${api}`).join(", ")} FROM ${tabela}`;

  r.get("/", async (req, res) => {
    res.json(await select(`${selectSql} WHERE escola_id = ? ORDER BY ${ordem}`, [req.sessao.unidadeId]));
  });

  r.post("/", async (req, res) => {
    const d = parse(schema, req.body) as Record<string, unknown>;
    const { insertId } = await exec(
      `INSERT INTO ${tabela} (escola_id, ${campos.map(([, c]) => c).join(", ")}) VALUES (?${", ?".repeat(campos.length)})`,
      [req.sessao.unidadeId, ...campos.map(([api]) => d[api])],
    );
    res.status(201).json({ id: insertId, ...d });
  });

  r.put("/:id", async (req, res) => {
    const { id } = parse(idParam, req.params);
    const d = parse(schema, req.body) as Record<string, unknown>;
    const { affectedRows } = await exec(
      `UPDATE ${tabela} SET ${campos.map(([, c]) => `${c} = ?`).join(", ")} WHERE id = ? AND escola_id = ?`,
      [...campos.map(([api]) => d[api]), id, req.sessao.unidadeId],
    );
    if (!affectedRows) throw new HttpError(404, "Registro não encontrado.");
    res.json({ id, ...d });
  });

  r.delete("/:id", async (req, res) => {
    const { id } = parse(idParam, req.params);
    const { affectedRows } = await exec(`DELETE FROM ${tabela} WHERE id = ? AND escola_id = ?`, [id, req.sessao.unidadeId]);
    if (!affectedRows) throw new HttpError(404, "Registro não encontrado.");
    res.status(204).end();
  });

  return r;
}

export const disciplinaSchema = z.object({
  nome: z.string().trim().min(2).max(100),
  sigla: z.string().trim().min(1).max(12),
  exigeLaboratorio: z.boolean(),
});

export const salaSchema = z.object({
  nome: z.string().trim().min(1).max(40),
  tipo: z.enum(["SALA", "LABORATORIO"]),
  capacidade: z.number().int().positive(),
});

export const disciplinasRouter = crudSimples(
  "disciplina",
  { nome: "nome", sigla: "sigla", exigeLaboratorio: "exige_laboratorio" },
  disciplinaSchema,
  "nome",
);

export const salasRouter = crudSimples(
  "sala",
  { nome: "nome", tipo: "tipo", capacidade: "capacidade" },
  salaSchema,
  "tipo, nome",
);

// professores (com habilitacoes e indisponibilidades)

const slot = z.object({ turno: z.enum(TURNOS), dia: z.number().int().min(0).max(4), ordem: z.number().int().min(0).max(9) });
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida (use HH:MM).");

export const professorSchema = z.object({
  nome: z.string().trim().min(3).max(100),
  // RM e senha sao o login do professor no app. senha vazia na edicao = mantem a atual
  rm: z.union([z.string().trim().regex(/^\d{1,20}$/, "O RM tem só números."), z.literal("")]).optional().default(""),
  senha: z.union([z.string().min(6, "A senha do app precisa ter pelo menos 6 caracteres.").max(72), z.literal("")]).optional().default(""),
  email: z.string().email().max(100),
  telefone: z.string().max(15).optional().default(""),
  pontuacaoCps: z.number().min(0).max(9999.99).default(0),
  contrato: z.enum(["INDETERMINADO", "DETERMINADO"]).default("INDETERMINADO"),
  disciplinaIds: z.array(z.number().int()).default([]),
  indisponibilidades: z.array(slot).default([]),
  preferencias: z.array(slot.extend({ tipo: z.enum(["PREFERE", "EVITAR"]) })).default([]),
  compromissosExternos: z.array(z.object({
    dia: z.number().int().min(0).max(4),
    inicio: hora,
    fim: hora,
    descricao: z.string().trim().max(120).default(""),
  }).refine((c) => c.inicio < c.fim, "O compromisso precisa terminar depois de começar.")).default([]),
});

const INVALIDOS = {
  disciplina: "Há disciplinas inválidas na requisição.",
  professor: "Há professores inválidos na requisição.",
  turma: "Há turmas inválidas na requisição.",
};

async function garantirDaUnidade(tabela: keyof typeof INVALIDOS, ids: number[], unidadeId: number, conn: Conn) {
  if (!ids.length) return;
  const rows = await select<{ id: number }>(`SELECT id FROM ${tabela} WHERE escola_id = ? AND id IN (?)`, [unidadeId, ids], conn);
  if (rows.length !== new Set(ids).size) throw new HttpError(400, INVALIDOS[tabela]);
}

/** horario indisponivel nao pode ser "preferido" tb, a indisponibilidade ganha */
export function preferenciasValidas(d: Pick<z.infer<typeof professorSchema>, "indisponibilidades" | "preferencias">) {
  const indisp = new Set(d.indisponibilidades.map((s) => `${s.turno}:${s.dia}:${s.ordem}`));
  return d.preferencias.filter((s) => !indisp.has(`${s.turno}:${s.dia}:${s.ordem}`));
}

async function salvarVinculosProfessor(id: number, d: z.infer<typeof professorSchema>, unidadeId: number, conn: Conn) {
  await garantirDaUnidade("disciplina", d.disciplinaIds, unidadeId, conn);
  await exec("DELETE FROM habilitacao WHERE professor_id = ?", [id], conn);
  await exec("DELETE FROM indisponibilidade WHERE professor_id = ?", [id], conn);
  await exec("DELETE FROM preferencia WHERE professor_id = ?", [id], conn);
  await exec("DELETE FROM compromisso_externo WHERE professor_id = ?", [id], conn);
  if (d.disciplinaIds.length) {
    await exec("INSERT INTO habilitacao (professor_id, disciplina_id) VALUES ?", [d.disciplinaIds.map((did) => [id, did])], conn);
  }
  if (d.indisponibilidades.length) {
    await exec(
      "INSERT IGNORE INTO indisponibilidade (professor_id, turno, dia, ordem) VALUES ?",
      [d.indisponibilidades.map((s) => [id, s.turno, s.dia, s.ordem])], conn,
    );
  }
  const prefs = preferenciasValidas(d);
  if (prefs.length) {
    await exec(
      "INSERT IGNORE INTO preferencia (professor_id, turno, dia, ordem, tipo) VALUES ?",
      [prefs.map((s) => [id, s.turno, s.dia, s.ordem, s.tipo])], conn,
    );
  }
  if (d.compromissosExternos.length) {
    await exec(
      "INSERT INTO compromisso_externo (professor_id, dia, hora_inicio, hora_fim, descricao) VALUES ?",
      [d.compromissosExternos.map((c) => [id, c.dia, c.inicio, c.fim, c.descricao])], conn,
    );
  }
}

export const professoresRouter = Router();

professoresRouter.get("/", async (req, res) => {
  const unidade = req.sessao.unidadeId;
  const profs = await select<{ id: number }>(
    `SELECT id, nome, email, telefone, pontuacao_cps AS pontuacaoCps, contrato, COALESCE(cod_professor, '') AS rm,
            (senha_hash IS NOT NULL) AS temSenha
     FROM professor WHERE escola_id = ? ORDER BY nome`, [unidade],
  );
  const habs = await select<{ professorId: number; disciplinaId: number }>(
    `SELECT h.professor_id AS professorId, h.disciplina_id AS disciplinaId
     FROM habilitacao h JOIN professor p ON p.id = h.professor_id WHERE p.escola_id = ?`, [unidade],
  );
  const indisp = await select<{ professorId: number; turno: string; dia: number; ordem: number }>(
    `SELECT i.professor_id AS professorId, i.turno, i.dia, i.ordem
     FROM indisponibilidade i JOIN professor p ON p.id = i.professor_id WHERE p.escola_id = ?`, [unidade],
  );
  const prefs = await select<{ professorId: number; turno: string; dia: number; ordem: number; tipo: string }>(
    `SELECT f.professor_id AS professorId, f.turno, f.dia, f.ordem, f.tipo
     FROM preferencia f JOIN professor p ON p.id = f.professor_id WHERE p.escola_id = ?`, [unidade],
  );
  const externos = await select<{ professorId: number; dia: number; inicio: string; fim: string; descricao: string }>(
    `SELECT c.professor_id AS professorId, c.dia, TIME_FORMAT(c.hora_inicio, '%H:%i') AS inicio,
            TIME_FORMAT(c.hora_fim, '%H:%i') AS fim, c.descricao
     FROM compromisso_externo c JOIN professor p ON p.id = c.professor_id WHERE p.escola_id = ? ORDER BY c.dia, c.hora_inicio`, [unidade],
  );
  res.json(profs.map((p) => ({
    ...p,
    temSenha: Boolean((p as { temSenha?: unknown }).temSenha),
    disciplinaIds: habs.filter((h) => h.professorId === p.id).map((h) => h.disciplinaId),
    indisponibilidades: indisp.filter((i) => i.professorId === p.id).map(({ turno, dia, ordem }) => ({ turno, dia, ordem })),
    preferencias: prefs.filter((f) => f.professorId === p.id).map(({ professorId: _, ...f }) => f),
    compromissosExternos: externos.filter((c) => c.professorId === p.id).map(({ professorId: _, ...c }) => c),
  })));
});

// RM repetido na escola vira 409 com o motivo (o resto cai no 409 generico)
function professorRepetido(err: unknown): never {
  const e = err as { code?: string; sqlMessage?: string };
  if (e?.code === "ER_DUP_ENTRY" && String(e.sqlMessage).includes("uq_professor_cod")) {
    throw new HttpError(409, "Já existe um professor com esse RM nesta unidade.");
  }
  throw err;
}

const semSenha = ({ senha: _, ...d }: z.infer<typeof professorSchema>) => d;

professoresRouter.post("/", async (req, res) => {
  const d = parse(professorSchema, req.body);
  const hash = d.senha ? await bcrypt.hash(d.senha, 10) : null;
  const id = await transaction(async (conn) => {
    const { insertId } = await exec(
      "INSERT INTO professor (escola_id, cod_professor, nome, email, telefone, senha_hash, pontuacao_cps, contrato) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [req.sessao.unidadeId, d.rm || null, d.nome, d.email.toLowerCase(), d.telefone, hash, d.pontuacaoCps, d.contrato], conn,
    ).catch(professorRepetido);
    await salvarVinculosProfessor(insertId, d, req.sessao.unidadeId, conn);
    return insertId;
  });
  res.status(201).json({ id, ...semSenha(d), temSenha: !!hash });
});

professoresRouter.put("/:id", async (req, res) => {
  const { id } = parse(idParam, req.params);
  const d = parse(professorSchema, req.body);
  const hash = d.senha ? await bcrypt.hash(d.senha, 10) : null;
  await transaction(async (conn) => {
    const { affectedRows } = await exec(
      `UPDATE professor SET cod_professor = ?, nome = ?, email = ?, telefone = ?, pontuacao_cps = ?, contrato = ?,
         senha_hash = COALESCE(?, senha_hash)
       WHERE id = ? AND escola_id = ?`,
      [d.rm || null, d.nome, d.email.toLowerCase(), d.telefone, d.pontuacaoCps, d.contrato, hash, id, req.sessao.unidadeId], conn,
    ).catch(professorRepetido);
    if (!affectedRows) throw new HttpError(404, "Professor não encontrado.");
    await salvarVinculosProfessor(id, d, req.sessao.unidadeId, conn);
  });
  res.json({ id, ...semSenha(d) });
});

professoresRouter.delete("/:id", async (req, res) => {
  const { id } = parse(idParam, req.params);
  const { affectedRows } = await exec("DELETE FROM professor WHERE id = ? AND escola_id = ?", [id, req.sessao.unidadeId]);
  if (!affectedRows) throw new HttpError(404, "Professor não encontrado.");
  res.status(204).end();
});

// turmas (com carga horaria)

export const turmaSchema = z.object({
  codigo: z.string().trim().min(1).max(12),
  curso: z.string().trim().min(2).max(100),
  turno: z.enum(TURNOS),
  qtdAlunos: z.number().int().positive(),
  cargas: z.array(z.object({
    disciplinaId: z.number().int(),
    aulasSemanais: z.number().int().min(1).max(20),
    professorId: z.number().int().nullable(),
  })).default([]),
});

/** id do curso da escola com esse nome, se nao existir cria */
export async function idCurso(escolaId: number, nome: string, conn: Conn) {
  await exec("INSERT IGNORE INTO curso (escola_id, nome) VALUES (?, ?)", [escolaId, nome], conn);
  const [curso] = await select<{ id: number }>("SELECT id FROM curso WHERE escola_id = ? AND nome = ?", [escolaId, nome], conn);
  return curso.id;
}

async function salvarCargas(turmaId: number, d: z.infer<typeof turmaSchema>, unidadeId: number, conn: Conn) {
  await garantirDaUnidade("disciplina", d.cargas.map((c) => c.disciplinaId), unidadeId, conn);
  await garantirDaUnidade("professor", d.cargas.flatMap((c) => (c.professorId ? [c.professorId] : [])), unidadeId, conn);
  await exec("DELETE FROM turma_disciplina_professor WHERE turma_id = ?", [turmaId], conn);
  if (d.cargas.length) {
    await exec(
      "INSERT INTO turma_disciplina_professor (turma_id, disciplina_id, aulas_semanais, professor_id) VALUES ?",
      [d.cargas.map((c) => [turmaId, c.disciplinaId, c.aulasSemanais, c.professorId])], conn,
    );
  }
}

export const turmasRouter = Router();

turmasRouter.get("/", async (req, res) => {
  const unidade = req.sessao.unidadeId;
  const turmas = await select<{ id: number }>(
    `SELECT t.id, t.codigo, c.nome AS curso, t.turno, t.qtd_alunos AS qtdAlunos
     FROM turma t JOIN curso c ON c.id = t.curso_id
     WHERE t.escola_id = ? ORDER BY FIELD(t.turno,'MANHA','TARDE','NOITE'), t.codigo`,
    [unidade],
  );
  const cargas = await select<{ turmaId: number; disciplinaId: number; aulasSemanais: number; professorId: number | null }>(
    `SELECT c.turma_id AS turmaId, c.disciplina_id AS disciplinaId, c.aulas_semanais AS aulasSemanais, c.professor_id AS professorId
     FROM turma_disciplina_professor c JOIN turma t ON t.id = c.turma_id WHERE t.escola_id = ?`, [unidade],
  );
  res.json(turmas.map((t) => ({
    ...t,
    cargas: cargas.filter((c) => c.turmaId === t.id).map(({ turmaId: _, ...c }) => c),
  })));
});

turmasRouter.post("/", async (req, res) => {
  const d = parse(turmaSchema, req.body);
  const id = await transaction(async (conn) => {
    const { insertId } = await exec(
      "INSERT INTO turma (escola_id, codigo, curso_id, turno, qtd_alunos) VALUES (?, ?, ?, ?, ?)",
      [req.sessao.unidadeId, d.codigo.toUpperCase(), await idCurso(req.sessao.unidadeId, d.curso, conn), d.turno, d.qtdAlunos], conn,
    );
    await salvarCargas(insertId, d, req.sessao.unidadeId, conn);
    return insertId;
  });
  res.status(201).json({ id, ...d });
});

turmasRouter.put("/:id", async (req, res) => {
  const { id } = parse(idParam, req.params);
  const d = parse(turmaSchema, req.body);
  await transaction(async (conn) => {
    const { affectedRows } = await exec(
      "UPDATE turma SET codigo = ?, curso_id = ?, turno = ?, qtd_alunos = ? WHERE id = ? AND escola_id = ?",
      [d.codigo.toUpperCase(), await idCurso(req.sessao.unidadeId, d.curso, conn), d.turno, d.qtdAlunos, id, req.sessao.unidadeId], conn,
    );
    if (!affectedRows) throw new HttpError(404, "Turma não encontrada.");
    await salvarCargas(id, d, req.sessao.unidadeId, conn);
  });
  res.json({ id, ...d });
});

turmasRouter.delete("/:id", async (req, res) => {
  const { id } = parse(idParam, req.params);
  const { affectedRows } = await exec("DELETE FROM turma WHERE id = ? AND escola_id = ?", [id, req.sessao.unidadeId]);
  if (!affectedRows) throw new HttpError(404, "Turma não encontrada.");
  res.status(204).end();
});

// alunos. a turma do aluno fica na turma_aluno (relacionamento Pertence), ai ele pode estar em mais de uma

export const alunoSchema = z.object({
  rm: z.string().trim().regex(/^\d{1,5}$/, "O RM tem até 5 números."),
  cpf: z.string().transform((v) => v.replace(/\D/g, ""))
    .pipe(z.string().length(11, "CPF inválido.").refine(cpfValido, "CPF inválido.")),
  nome: z.string().trim().min(3, "Informe o nome do aluno.").max(100),
  email: z.string().trim().email("E-mail inválido.").max(100),
  turmaIds: z.array(z.number().int()).default([]),
  // senha do aluno no app (entra com codigo da escola + RM + e-mail + essa senha). vazia na edicao = mantem a atual
  senha: z.union([z.string().min(6, "A senha do app precisa ter pelo menos 6 caracteres.").max(72), z.literal("")]).optional().default(""),
});

const alunoSemSenha = ({ senha: _, ...d }: z.infer<typeof alunoSchema>) => d;

// qual campo repetiu, pela chave unica q o banco reclamou
function alunoRepetido(err: unknown): never {
  const msg = String((err as { sqlMessage?: string })?.sqlMessage ?? "");
  if ((err as { code?: string })?.code !== "ER_DUP_ENTRY") throw err;
  if (msg.includes("uq_aluno_rm")) throw new HttpError(409, "Já existe um aluno com esse RM nesta unidade.");
  if (msg.includes("uq_aluno_email")) throw new HttpError(409, "Já existe um aluno com esse e-mail nesta unidade.");
  throw new HttpError(409, "Já existe um aluno com esse CPF.");
}

async function salvarTurmasAluno(alunoId: number, d: z.infer<typeof alunoSchema>, unidadeId: number, conn: Conn) {
  const turmaIds = [...new Set(d.turmaIds)];
  await garantirDaUnidade("turma", turmaIds, unidadeId, conn);
  await exec("DELETE FROM turma_aluno WHERE aluno_id = ?", [alunoId], conn);
  if (turmaIds.length) {
    await exec("INSERT INTO turma_aluno (turma_id, aluno_id) VALUES ?", [turmaIds.map((t) => [t, alunoId])], conn);
  }
}

export const alunosRouter = Router();

alunosRouter.get("/", async (req, res) => {
  const unidade = req.sessao.unidadeId;
  const alunos = await select<{ id: number }>(
    "SELECT id, rm, cpf, nome, email, (senha_hash IS NOT NULL) AS temSenha FROM aluno WHERE escola_id = ? ORDER BY nome", [unidade],
  );
  const turmas = await select<{ alunoId: number; turmaId: number }>(
    `SELECT ta.aluno_id AS alunoId, ta.turma_id AS turmaId
     FROM turma_aluno ta JOIN aluno a ON a.id = ta.aluno_id WHERE a.escola_id = ?`, [unidade],
  );
  res.json(alunos.map((a) => ({ ...a, temSenha: !!(a as { temSenha?: number }).temSenha, turmaIds: turmas.filter((t) => t.alunoId === a.id).map((t) => t.turmaId) })));
});

alunosRouter.post("/", async (req, res) => {
  const d = parse(alunoSchema, req.body);
  const hash = d.senha ? await bcrypt.hash(d.senha, 10) : null;
  const id = await transaction(async (conn) => {
    const { insertId } = await exec(
      "INSERT INTO aluno (escola_id, rm, cpf, nome, email, senha_hash) VALUES (?, ?, ?, ?, ?, ?)",
      [req.sessao.unidadeId, d.rm, d.cpf, d.nome, d.email.toLowerCase(), hash], conn,
    ).catch(alunoRepetido);
    await salvarTurmasAluno(insertId, d, req.sessao.unidadeId, conn);
    return insertId;
  });
  res.status(201).json({ id, ...alunoSemSenha(d), temSenha: !!hash });
});

alunosRouter.put("/:id", async (req, res) => {
  const { id } = parse(idParam, req.params);
  const d = parse(alunoSchema, req.body);
  const hash = d.senha ? await bcrypt.hash(d.senha, 10) : null;
  await transaction(async (conn) => {
    const { affectedRows } = await exec(
      "UPDATE aluno SET rm = ?, cpf = ?, nome = ?, email = ?, senha_hash = COALESCE(?, senha_hash) WHERE id = ? AND escola_id = ?",
      [d.rm, d.cpf, d.nome, d.email.toLowerCase(), hash, id, req.sessao.unidadeId], conn,
    ).catch(alunoRepetido);
    if (!affectedRows) throw new HttpError(404, "Aluno não encontrado.");
    await salvarTurmasAluno(id, d, req.sessao.unidadeId, conn);
  });
  res.json({ id, ...alunoSemSenha(d) });
});

alunosRouter.delete("/:id", async (req, res) => {
  const { id } = parse(idParam, req.params);
  const { affectedRows } = await exec("DELETE FROM aluno WHERE id = ? AND escola_id = ?", [id, req.sessao.unidadeId]);
  if (!affectedRows) throw new HttpError(404, "Aluno não encontrado.");
  res.status(204).end();
});
