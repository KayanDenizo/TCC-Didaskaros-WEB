import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { exec, select, transaction } from "../db.js";
import { HASH_FALSO, LimiteTentativas } from "../auth.js";
import { HttpError, idParam, parse } from "../http.js";
import { DIAS, hhmm, intervaloAula, type Turno } from "../grade/tipos.js";
import { TURNOS } from "./cadastros.js";
import { lidasSchema, marcarLidas, notificacoesDoApp } from "./notificacoes.js";

// rotas q o app chama. o login do professor continua no backend do app (spring), q devolve o id do professor,
// e aqui o app manda esse id. o do aluno fica aqui (POST /alunos/login), pq o spring so tem a parte do professor.
// os dados ja vem no formato das telas do app, pra mexer o minimo la.
// obs: nao tem token, e o mesmo nivel do GET /professores/{id} q o spring ja tem

const CURTO = ["Seg", "Ter", "Qua", "Qui", "Sex"];
const AULAS_NO_QUADRO = 6; // igual ao quadro de horarios da tela de professores
// mesmas cores da grade no web (lib/cores.ts), na mesma ordem, em hex pro app
const CORES = ["#3b82f6", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981", "#06b6d4", "#f97316", "#14b8a6", "#f43f5e", "#6366f1", "#65a30d", "#d946ef"];

// "07:30" -> "7:30", do jeito q o app ja mostra
const hora = (min: number) => hhmm(min).replace(/^0/, "");

type AulaPublicada = {
  dia: number; ordem: number; turno: Turno; aulasPorDia: number;
  disciplinaId: number; disciplina: string; sigla: string; turma: string; sala: string;
};

async function professorDoId(id: number) {
  const [p] = await select<{ id: number; nome: string; escolaId: number }>(
    "SELECT id, nome, escola_id AS escolaId FROM professor WHERE id = ?", [id],
  );
  if (!p) throw new HttpError(404, "Professor não encontrado.");
  return p;
}

async function aulasPublicadas(professorId: number, escolaId: number) {
  return select<AulaPublicada>(
    `SELECT ga.dia, ga.ordem, g.turno, g.aulas_por_dia AS aulasPorDia, d.id AS disciplinaId, d.nome AS disciplina, d.sigla,
            t.codigo AS turma, s.nome AS sala
     FROM grade_aula ga
     JOIN grade g ON g.id = ga.grade_id
     JOIN disciplina d ON d.id = ga.disciplina_id
     JOIN turma t ON t.id = ga.turma_id
     JOIN sala s ON s.id = ga.sala_id
     WHERE g.status = 'PUBLICADA' AND g.escola_id = ? AND ga.professor_id = ?
     ORDER BY ga.dia, FIELD(g.turno, 'MANHA', 'TARDE', 'NOITE'), ga.ordem`,
    [escolaId, professorId],
  );
}

// dia (0 = segunda) e minutos de agora no horario de sao paulo. da pra forcar com ?agora=2026-12-09T10:30 (teste e apresentacao)
function agora(param: unknown) {
  if (typeof param === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(param)) {
    const d = new Date(`${param.slice(0, 16)}:00`);
    return { dia: (d.getDay() + 6) % 7, minutos: d.getHours() * 60 + d.getMinutes() };
  }
  const partes = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date()).map((p) => [p.type, p.value]));
  const dia = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(partes.weekday);
  return { dia, minutos: Number(partes.hour) * 60 + Number(partes.minute) };
}

const detalhe = (a: AulaPublicada) => {
  const { inicio, fim } = intervaloAula(a.turno, a.ordem);
  return { inicio, fim, cor: CORES[a.disciplinaId % CORES.length] };
};

export const appRouter = Router();

// tela inicial do app: aulas do dia, carga da semana, horarios livres e quantidade de aulas por dia
appRouter.get("/professores/:id/inicio", async (req, res) => {
  const { id } = parse(idParam, req.params);
  const prof = await professorDoId(id);
  const aulas = await aulasPublicadas(id, prof.escolaId);
  const hoje = agora(req.query.agora);

  const aulasDoDia = aulas.filter((a) => a.dia === hoje.dia).map((a) => {
    const { inicio, fim, cor } = detalhe(a);
    return {
      id: `${a.turno}-${a.dia}-${a.ordem}`,
      materia: a.disciplina,
      inicio: hora(inicio),
      fim: hora(fim),
      // o cartao do app mostra essa linha embaixo da materia. pro proprio professor faz mais sentido turma e sala
      professor: `${a.turma} · ${a.sala}`,
      turma: a.turma,
      sala: a.sala,
      cor,
      passada: fim <= hoje.minutos,
    };
  });

  const jaDadas = aulas.filter((a) => a.dia < hoje.dia || (a.dia === hoje.dia && intervaloAula(a.turno, a.ordem).fim <= hoje.minutos));

  // horario livre: aula vaga num turno em q ele da aula na semana
  const turnos = [...new Map(aulas.map((a) => [a.turno, a.aulasPorDia])).entries()];
  const horariosLivres = CURTO.map((curto, dia) => ({
    dia: curto,
    horarios: turnos.flatMap(([turno, aulasPorDia]) =>
      Array.from({ length: aulasPorDia }, (_, ordem) => ordem)
        .filter((ordem) => !aulas.some((a) => a.dia === dia && a.turno === turno && a.ordem === ordem))
        .map((ordem) => hora(intervaloAula(turno, ordem).inicio))),
  }));

  res.json({
    professor: { id: prof.id, nome: prof.nome },
    hoje: DIAS[hoje.dia] ?? null,
    aulasDoDia,
    cargaCumprida: jaDadas.length,
    cargaSemanal: aulas.length,
    horariosLivres,
    quantidadeAulas: CURTO.map((curto, dia) => ({ dia: curto, total: aulas.filter((a) => a.dia === dia).length })),
  });
});

// aba Grade do app: a semana inteira, dia por dia
appRouter.get("/professores/:id/grade", async (req, res) => {
  const { id } = parse(idParam, req.params);
  const prof = await professorDoId(id);
  const aulas = await aulasPublicadas(id, prof.escolaId);
  res.json({
    professor: { id: prof.id, nome: prof.nome },
    dias: DIAS.map((nome, dia) => ({
      dia,
      nome,
      curto: CURTO[dia],
      aulas: aulas.filter((a) => a.dia === dia).map((a) => {
        const { inicio, fim, cor } = detalhe(a);
        return { turno: a.turno, ordem: a.ordem, inicio: hora(inicio), fim: hora(fim), materia: a.disciplina, sigla: a.sigla, turma: a.turma, sala: a.sala, cor };
      }),
    })),
  });
});

// disponibilidade: o app pergunta onde o professor ESTA disponivel, o banco guarda onde ele NAO esta (indisponibilidade)
const slot = z.object({ turno: z.enum(TURNOS), dia: z.number().int().min(0).max(4), ordem: z.number().int().min(0).max(AULAS_NO_QUADRO - 1) });
const chave = (s: { turno: string; dia: number; ordem: number }) => `${s.turno}:${s.dia}:${s.ordem}`;
const TODOS = TURNOS.flatMap((turno) => [0, 1, 2, 3, 4].flatMap((dia) => Array.from({ length: AULAS_NO_QUADRO }, (_, ordem) => ({ turno, dia, ordem }))));

// a tela Informacoes do app marca cada horario com uma chave tipo "IIIs": a aula em romano (I a VI manha,
// VII a XII tarde, XIII a XVIII noite) + o dia (s, t, q, qi, sx). "segunda", "manhaS" etc sao as caixinhas
// q abrem o dia e o turno. a api entende isso direto, assim o app manda o proprio `selecoes` sem converter nada
const ROMANOS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII"];
const SUFIXO_DIA = ["s", "t", "q", "qi", "sx"];
const CAIXA_DIA = ["segunda", "Terça", "Quarta", "Quinta", "Sexta"];
const PREFIXO_TURNO: Record<Turno, string> = { MANHA: "manha", TARDE: "tarde", NOITE: "noite" };

const chaveApp = (s: { turno: Turno; dia: number; ordem: number }) => ROMANOS[TURNOS.indexOf(s.turno) * AULAS_NO_QUADRO + s.ordem] + SUFIXO_DIA[s.dia];
const caixaTurno = (turno: Turno, dia: number) => PREFIXO_TURNO[turno] + SUFIXO_DIA[dia][0].toUpperCase() + SUFIXO_DIA[dia].slice(1);

/** horario so conta se ta marcado e o dia e o turno dele tao abertos (o q o professor ve na tela) */
export function disponiveisDasSelecoes(selecoes: string[]) {
  const marcadas = new Set(selecoes);
  return TODOS.filter((s) => marcadas.has(chaveApp(s)) && marcadas.has(CAIXA_DIA[s.dia]) && marcadas.has(caixaTurno(s.turno, s.dia)));
}

/** o contrario: monta o `selecoes` do app a partir dos horarios livres */
export function selecoesDosDisponiveis(disponiveis: { turno: Turno; dia: number; ordem: number }[]) {
  const chaves = new Set<string>();
  for (const s of disponiveis) {
    chaves.add(CAIXA_DIA[s.dia]).add(caixaTurno(s.turno, s.dia)).add(chaveApp(s));
  }
  return [...chaves];
}

export const disponibilidadeSchema = z.union([
  z.object({ disponiveis: z.array(slot) }).strict(),
  z.object({ indisponiveis: z.array(slot) }).strict(),
  z.object({ selecoes: z.array(z.string().max(20)).max(500) }).strict(),
]);

/** quem nao ta na lista de disponiveis fica indisponivel */
export function indisponiveisDe(d: z.infer<typeof disponibilidadeSchema>) {
  if ("indisponiveis" in d) return [...new Map(d.indisponiveis.map((s) => [chave(s), s])).values()];
  const livres = new Set(("selecoes" in d ? disponiveisDasSelecoes(d.selecoes) : d.disponiveis).map(chave));
  return TODOS.filter((s) => !livres.has(chave(s)));
}

async function disponibilidade(id: number) {
  const prof = await professorDoId(id);
  const indisponiveis = await select<{ turno: Turno; dia: number; ordem: number }>(
    "SELECT turno, dia, ordem FROM indisponibilidade WHERE professor_id = ? ORDER BY FIELD(turno, 'MANHA', 'TARDE', 'NOITE'), dia, ordem", [id],
  );
  const preferencias = await select<{ turno: Turno; dia: number; ordem: number; tipo: string }>(
    "SELECT turno, dia, ordem, tipo FROM preferencia WHERE professor_id = ?", [id],
  );
  const bloqueados = new Set(indisponiveis.map(chave));
  const disponiveis = TODOS.filter((s) => !bloqueados.has(chave(s)));
  return {
    professor: { id: prof.id, nome: prof.nome },
    // horario de cada aula do quadro, pro app nao precisar deixar fixo
    horarios: Object.fromEntries(TURNOS.map((t) => [t, Array.from({ length: AULAS_NO_QUADRO }, (_, ordem) => {
      const { inicio, fim } = intervaloAula(t, ordem);
      return { ordem, inicio: hora(inicio), fim: hora(fim) };
    })])),
    disponiveis,
    // mesmo formato do useState `selecoes` da tela Informacoes do app
    selecoes: selecoesDosDisponiveis(disponiveis),
    indisponiveis,
    preferencias,
  };
}

appRouter.get("/professores/:id/disponibilidade", async (req, res) => {
  const { id } = parse(idParam, req.params);
  res.json(await disponibilidade(id));
});

// ---------- aluno ----------

// mesma regra do login do professor no spring: codigo da escola + RM + e-mail + senha (a q a coordenacao cadastra no web)
export const loginAlunoSchema = z.object({
  codEscola: z.string().trim().min(1, "Informe o código da escola.").max(10),
  rm: z.string().trim().min(1, "Informe o RM.").max(5),
  email: z.string().trim().toLowerCase().min(1, "Informe o e-mail.").max(100),
  senha: z.string().min(1, "Informe a senha.").max(72),
});

// o app manda o RM e o e-mail, entao da pra ficar chutando senha. 5 erros seguidos travam 15 min, igual o login do web
export const limiteLoginAluno = new LimiteTentativas();

appRouter.post("/alunos/login", async (req, res) => {
  const d = parse(loginAlunoSchema, req.body);
  const chave = `${req.ip}|${d.codEscola}|${d.rm}`;
  if (limiteLoginAluno.espera(chave)) throw new HttpError(429, "Muitas tentativas com senha errada. Tente de novo mais tarde.");
  const [a] = await select<{ id: number; nome: string; senhaHash: string | null }>(
    `SELECT a.id, a.nome, a.senha_hash AS senhaHash FROM aluno a JOIN escola e ON e.id = a.escola_id
     WHERE e.cod_escola = ? AND a.rm = ? AND LOWER(a.email) = ?`,
    [d.codEscola, d.rm, d.email],
  );
  // compara mesmo sem aluno, pra resposta demorar igual e nao dar pra descobrir RM pelo tempo
  const senhaCerta = await bcrypt.compare(d.senha, a?.senhaHash ?? HASH_FALSO);
  if (!a?.senhaHash || !senhaCerta) {
    limiteLoginAluno.falhou(chave);
    throw new HttpError(401, "Dados de acesso inválidos.");
  }
  limiteLoginAluno.acertou(chave);
  res.json({ id: a.id, nome: a.nome });
});

async function alunoDoId(id: number) {
  const [a] = await select<{ id: number; nome: string; email: string; rm: string; escola: string; codEscola: string | null }>(
    `SELECT a.id, a.nome, a.email, a.rm, CONCAT(e.tipo, ' ', e.nome) AS escola, e.cod_escola AS codEscola
     FROM aluno a JOIN escola e ON e.id = a.escola_id WHERE a.id = ?`, [id],
  );
  if (!a) throw new HttpError(404, "Aluno não encontrado.");
  return a;
}

type TurmaDoAluno = { id: number; codigo: string; curso: string; turno: Turno };

// o aluno pode estar em mais de uma turma (turma_aluno). o app mostra uma so: a primeira q tem grade publicada
async function turmaDoAluno(alunoId: number) {
  const [t] = await select<TurmaDoAluno>(
    `SELECT t.id, t.codigo, c.nome AS curso, t.turno
     FROM turma_aluno ta JOIN turma t ON t.id = ta.turma_id JOIN curso c ON c.id = t.curso_id
     WHERE ta.aluno_id = ?
     ORDER BY EXISTS (SELECT 1 FROM grade_aula ga JOIN grade g ON g.id = ga.grade_id
                      WHERE ga.turma_id = t.id AND g.status = 'PUBLICADA') DESC, t.codigo
     LIMIT 1`, [alunoId],
  );
  return t ?? null;
}

const nomeDaTurma = (t: TurmaDoAluno | null) => (t ? `${t.codigo} · ${t.curso}` : "Sem turma");

type AulaDaTurma = {
  dia: number; ordem: number; turno: Turno; aulasPorDia: number;
  disciplinaId: number; disciplina: string; sigla: string; professorId: number; professor: string;
};

async function aulasDaTurma(turmaId: number) {
  return select<AulaDaTurma>(
    `SELECT ga.dia, ga.ordem, g.turno, g.aulas_por_dia AS aulasPorDia, d.id AS disciplinaId, d.nome AS disciplina, d.sigla,
            p.id AS professorId, p.nome AS professor
     FROM grade_aula ga
     JOIN grade g ON g.id = ga.grade_id
     JOIN disciplina d ON d.id = ga.disciplina_id
     JOIN professor p ON p.id = ga.professor_id
     WHERE g.status = 'PUBLICADA' AND ga.turma_id = ?
     ORDER BY ga.dia, ga.ordem`, [turmaId],
  );
}

/** aulas seguidas da mesma materia com o mesmo professor viram um bloco so, igual o desenho da grade do app */
export function blocosDaGrade(aulas: Pick<AulaDaTurma, "dia" | "ordem" | "disciplinaId" | "sigla" | "professorId" | "professor">[]) {
  const blocos: { dia: number; linhaInicial: number; duracao: number; sigla: string; professor: string }[] = [];
  const ordenadas = [...aulas].sort((a, b) => a.dia - b.dia || a.ordem - b.ordem);
  let anterior: (typeof ordenadas)[number] | null = null;
  for (const a of ordenadas) {
    const ultimo = blocos.at(-1);
    const continua = anterior && ultimo && anterior.dia === a.dia && anterior.ordem + 1 === a.ordem
      && anterior.disciplinaId === a.disciplinaId && anterior.professorId === a.professorId;
    if (continua) ultimo.duracao++;
    else blocos.push({ dia: a.dia, linhaInicial: a.ordem, duracao: 1, sigla: a.sigla, professor: `Prof. ${a.professor}` });
    anterior = a;
  }
  return blocos;
}

// tela inicial e "informacoes pessoais" do aluno: dados dele, da turma e as aulas de hoje
appRouter.get("/alunos/:id/inicio", async (req, res) => {
  const { id } = parse(idParam, req.params);
  const aluno = await alunoDoId(id);
  const turma = await turmaDoAluno(id);
  const aulas = turma ? await aulasDaTurma(turma.id) : [];
  const materias = turma
    ? await select<{ nome: string }>(
      `SELECT DISTINCT d.nome FROM turma_disciplina_professor tdp JOIN disciplina d ON d.id = tdp.disciplina_id
       WHERE tdp.turma_id = ? ORDER BY d.nome`, [turma.id])
    : [];
  const hoje = agora(req.query.agora);
  const minutos = aulas.reduce((total, a) => {
    const { inicio, fim } = intervaloAula(a.turno, a.ordem);
    return total + fim - inicio;
  }, 0);

  res.json({
    aluno: {
      id: aluno.id,
      nome: aluno.nome,
      turma: nomeDaTurma(turma),
      email: aluno.email,
      instituicao: aluno.escola,
      rm: aluno.rm,
      codigoEscola: aluno.codEscola ?? "",
      materias: materias.map((m) => m.nome),
      gradesDisponiveis: aulas.length > 0,
      horasSemanais: Math.round(minutos / 60),
    },
    hoje: DIAS[hoje.dia] ?? null,
    aulasDoDia: aulas.filter((a) => a.dia === hoje.dia).map((a) => {
      const { inicio, fim } = intervaloAula(a.turno, a.ordem);
      return {
        id: `${a.dia}-${a.ordem}`,
        materia: a.disciplina,
        inicio: hora(inicio),
        fim: hora(fim),
        professor: `Prof. ${a.professor}`,
        cor: CORES[a.disciplinaId % CORES.length],
        passada: fim <= hoje.minutos,
      };
    }),
  });
});

// aba Grade do aluno: horarios do turno e os blocos de aula da semana (formato do `BLOCOS` da tela)
appRouter.get("/alunos/:id/grade", async (req, res) => {
  const { id } = parse(idParam, req.params);
  await alunoDoId(id);
  const turma = await turmaDoAluno(id);
  const aulas = turma ? await aulasDaTurma(turma.id) : [];
  // sem grade publicada mostra o quadro do turno vazio
  const turno = aulas[0]?.turno ?? turma?.turno ?? "MANHA";
  const linhas = aulas[0]?.aulasPorDia ?? AULAS_NO_QUADRO;
  res.json({
    turma: nomeDaTurma(turma),
    horarios: Array.from({ length: linhas }, (_, ordem) => hhmm(intervaloAula(turno, ordem).inicio)),
    blocos: blocosDaGrade(aulas),
  });
});

// notificacoes q a coordenacao mandou pelo web. o app pergunta de tempos em tempos e marca como lida qnd abre a tela

const DONOS = [
  { quem: "professor", caminho: "/professores/:id", conferir: professorDoId },
  { quem: "aluno", caminho: "/alunos/:id", conferir: alunoDoId },
] as const;

for (const { quem, caminho, conferir } of DONOS) {
  appRouter.get(`${caminho}/notificacoes`, async (req, res) => {
    const { id } = parse(idParam, req.params);
    await conferir(id);
    res.json(await notificacoesDoApp(quem, id));
  });

  // sem `ids` marca todas as q ja chegaram
  appRouter.put(`${caminho}/notificacoes/lidas`, async (req, res) => {
    const { id } = parse(idParam, req.params);
    const { ids } = parse(lidasSchema, req.body ?? {});
    await conferir(id);
    await marcarLidas(quem, id, ids);
    res.json(await notificacoesDoApp(quem, id));
  });
}

// troca a disponibilidade do professor. o web le da mesma tabela, entao aparece la na hora
appRouter.put("/professores/:id/disponibilidade", async (req, res) => {
  const { id } = parse(idParam, req.params);
  const d = parse(disponibilidadeSchema, req.body);
  await professorDoId(id);
  const bloqueados = indisponiveisDe(d);
  await transaction(async (conn) => {
    await exec("DELETE FROM indisponibilidade WHERE professor_id = ?", [id], conn);
    if (bloqueados.length) {
      await exec("INSERT INTO indisponibilidade (professor_id, turno, dia, ordem) VALUES ?", [bloqueados.map((s) => [id, s.turno, s.dia, s.ordem])], conn);
    }
    // preferencia num horario q virou indisponivel nao faz mais sentido
    if (bloqueados.length) {
      await exec(
        "DELETE FROM preferencia WHERE professor_id = ? AND (turno, dia, ordem) IN (?)",
        [id, bloqueados.map((s) => [s.turno, s.dia, s.ordem])], conn,
      );
    }
  });
  res.json(await disponibilidade(id));
});
