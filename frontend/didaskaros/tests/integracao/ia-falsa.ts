// IA falsa dos testes de integracao: finge ser a api da Anthropic (responde em SSE) pro backend
// gerar e ajustar grade sem chave e sem pagar nada. monta a grade com busca gulosa + reinicios
// e passa no validador do sistema antes de responder
import { createServer } from "node:http";
import { validarGrade } from "../../../../backend/src/grade/validador.ts";
import { REGRAS_CPS, type Aula, type DadosGeracao } from "../../../../backend/src/grade/tipos.ts";

const PORTA = Number(process.env.PORTA_IA ?? 4600);
const min = (s: string) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };

function extrairJson(txt: string, marcador: string) {
  const i = txt.indexOf(marcador);
  const ini = txt.indexOf("{", i);
  let prof = 0;
  for (let j = ini; j < txt.length; j++) {
    if (txt[j] === "{") prof++;
    else if (txt[j] === "}" && --prof === 0) return JSON.parse(txt.slice(ini, j + 1));
  }
  throw new Error("json nao achado");
}

function paraDados(e: any): DadosGeracao {
  return {
    turno: e.turno, aulasPorDia: e.aulasPorDia, turmas: e.turmas, disciplinas: e.disciplinas, salas: e.salas,
    preferencias: e.preferenciasDaCoordenacao ?? [],
    professores: e.professores.map((p: any) => ({
      ...p,
      ocupacoes: p.ocupacoes.map((o: any) => ({
        dia: o.dia, inicio: min(o.inicio), fim: min(o.fim), origem: o.origem,
        minutosContados: o.origem.startsWith("aula no turno") ? REGRAS_CPS.minutosPorAula : min(o.fim) - min(o.inicio),
      })),
    })),
  };
}

// sorteio com semente fixa (mulberry32): o mesmo pedido sempre gera a mesma grade,
// ai rodar os testes de novo da os mesmos numeros do relatorio
let estado = 1;
function semear(texto: string) {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619);
  estado = h >>> 0;
}
function aleatorio() {
  estado = (estado + 0x6d2b79f5) >>> 0;
  let t = estado;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rnd = (n: number) => Math.floor(aleatorio() * n);
const embaralhar = <T,>(a: T[]) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function resolver(d: DadosGeracao, extrasIndisp: Map<number, Set<string>> = new Map()): Aula[] | null {
  const salasNormais = d.salas.filter((s) => s.tipo === "SALA");
  const labs = d.salas.filter((s) => s.tipo === "LABORATORIO");
  const disc = new Map(d.disciplinas.map((x) => [x.id, x]));
  for (let tentativa = 0; tentativa < 4000; tentativa++) {
    const carga = new Map(d.professores.map((p) => [p.id, p.aulasEmOutrosTurnos]));
    const ocupado = new Set<string>();
    const aulas: Aula[] = [];
    // sala fixa de cada turma (a q cabe), pra ficar parecido com escola de verdade
    const salaDaTurma = new Map<number, number>();
    const usadas = new Set<number>();
    for (const t of d.turmas) {
      const s = salasNormais.filter((x) => x.capacidade >= t.qtdAlunos && !usadas.has(x.id))[0] ?? salasNormais.find((x) => x.capacidade >= t.qtdAlunos)!;
      salaDaTurma.set(t.id, s.id); usadas.add(s.id);
    }
    const tarefas: { turmaId: number; disciplinaId: number; professorId: number; lab: boolean }[] = [];
    let falhou = false;
    for (const t of d.turmas) {
      for (const c of t.cargas) {
        let pid = c.professorId;
        if (!pid) {
          const cands = d.professores
            .filter((p) => p.disciplinaIds.includes(c.disciplinaId) && carga.get(p.id)! + c.aulasSemanais <= REGRAS_CPS.aulasSemanaisMax)
            .sort((a, b) => (a.contrato === b.contrato ? b.pontuacaoCps - a.pontuacaoCps : a.contrato === "INDETERMINADO" ? -1 : 1));
          if (!cands.length) { falhou = true; break; }
          pid = (aleatorio() < 0.75 ? cands[0] : cands[rnd(cands.length)]).id;
        }
        carga.set(pid, carga.get(pid)! + c.aulasSemanais);
        for (let k = 0; k < c.aulasSemanais; k++) tarefas.push({ turmaId: t.id, disciplinaId: c.disciplinaId, professorId: pid, lab: !!disc.get(c.disciplinaId)?.exigeLaboratorio });
      }
    }
    if (falhou) continue;
    const restr = (pid: number) => {
      const p = d.professores.find((x) => x.id === pid)!;
      return p.indisponiveis.length + p.ocupacoes.length + (extrasIndisp.get(pid)?.size ?? 0);
    };
    embaralhar(tarefas).sort((a, b) => Number(b.lab) - Number(a.lab) || restr(b.professorId) - restr(a.professorId));
    for (const tf of tarefas) {
      const p = d.professores.find((x) => x.id === tf.professorId)!;
      const slots: { dia: number; ordem: number; peso: number }[] = [];
      for (let dia = 0; dia < 5; dia++) for (let ordem = 0; ordem < d.aulasPorDia; ordem++) {
        const k = `${dia}:${ordem}`;
        if (ocupado.has(`T${tf.turmaId}:${k}`) || ocupado.has(`P${p.id}:${k}`)) continue;
        if (p.indisponiveis.some((s) => s.dia === dia && s.ordem === ordem)) continue;
        if (p.evitar.some((s) => s.dia === dia && s.ordem === ordem)) continue;
        if (extrasIndisp.get(p.id)?.has(k)) continue;
        const mesmoDia = aulas.filter((a) => a.turmaId === tf.turmaId && a.disciplinaId === tf.disciplinaId && a.dia === dia).length;
        if (mesmoDia >= 2) continue;
        let peso = ordem * 3 + aleatorio() * 4 + mesmoDia * 6;
        if (p.preferidos.some((s) => s.dia === dia && s.ordem === ordem)) peso -= 12;
        slots.push({ dia, ordem, peso });
      }
      slots.sort((a, b) => a.peso - b.peso);
      let ok = false;
      for (const s of slots) {
        const k = `${s.dia}:${s.ordem}`;
        const opcoes = tf.lab ? labs : [d.salas.find((x) => x.id === salaDaTurma.get(tf.turmaId))!, ...salasNormais];
        const sala = opcoes.find((x) => !ocupado.has(`S${x.id}:${k}`) && x.capacidade >= d.turmas.find((t) => t.id === tf.turmaId)!.qtdAlunos);
        if (!sala) continue;
        const aula: Aula = { turmaId: tf.turmaId, disciplinaId: tf.disciplinaId, professorId: p.id, salaId: sala.id, dia: s.dia, ordem: s.ordem };
        // confere as regras de jornada so desse professor antes de aceitar
        const doProf = [...aulas.filter((a) => a.professorId === p.id), aula];
        const dadosProf = { ...d, turmas: d.turmas.map((t) => ({ ...t, cargas: [] })), professores: [p] };
        const v = validarGrade(dadosProf as DadosGeracao, doProf).filter((x) => ["compromisso-externo", "jornada-diaria", "refeicao", "interjornada", "limite-semanal"].includes(x.regra));
        if (v.length) continue;
        aulas.push(aula);
        ocupado.add(`T${tf.turmaId}:${k}`); ocupado.add(`P${p.id}:${k}`); ocupado.add(`S${sala.id}:${k}`);
        ok = true; break;
      }
      if (!ok) { falhou = true; break; }
    }
    if (falhou) continue;
    if (validarGrade(d, aulas).length === 0) return aulas;
  }
  return null;
}

function observacoes(d: DadosGeracao, aulas: Aula[]) {
  const nome = (id: number) => d.professores.find((p) => p.id === id)!.nome;
  const frases: string[] = ["Respeitei a atribuição de aulas do CPS e as indisponibilidades cadastradas."];
  for (const p of d.professores) {
    if (p.preferidos.length) {
      const minhas = aulas.filter((a) => a.professorId === p.id);
      if (!minhas.length) continue;
      const nasPref = minhas.filter((a) => p.preferidos.some((s) => s.dia === a.dia && s.ordem === a.ordem)).length;
      frases.push(`${nome(p.id)} ficou com ${nasPref} de ${minhas.length} aulas nos horários que prefere.`);
    }
    if (p.evitar.length && aulas.some((a) => a.professorId === p.id))
      frases.push(`${nome(p.id)} não ficou com nenhuma aula nos horários que pediu para evitar.`);
  }
  frases.push("As aulas de laboratório foram distribuídas entre os dois laboratórios sem choque.");
  return frases.slice(0, 5).join(" ");
}

function ajustar(d: DadosGeracao, atual: Aula[], pedido: string) {
  const prof = d.professores.find((p) => pedido.toLowerCase().includes(p.nome.split(" ")[0].toLowerCase()));
  const dias = ["segunda", "terça", "quarta", "quinta", "sexta"];
  const dia = dias.findIndex((x) => pedido.toLowerCase().includes(x));
  if (!prof || dia < 0) {
    return { resposta: "Não encontrei um professor e um dia no pedido. Pode dizer, por exemplo: \"tire as aulas da Beatriz das segundas\"?", alterou: false, aulas: [] };
  }
  const aulas = atual.map((a) => ({ ...a }));
  const alvo = aulas.filter((a) => a.professorId === prof.id && a.dia === dia);
  let trocas = 0;
  for (const a of alvo) {
    const candidatos = embaralhar(aulas.filter((b) => b.turmaId === a.turmaId && b.dia !== dia && b.professorId !== prof.id));
    for (const b of candidatos) {
      const [da, oa, db, ob, sa, sb] = [a.dia, a.ordem, b.dia, b.ordem, a.salaId, b.salaId];
      a.dia = db; a.ordem = ob; b.dia = da; b.ordem = oa;
      if (validarGrade(d, aulas).length === 0) { trocas++; break; }
      a.dia = da; a.ordem = oa; b.dia = db; b.ordem = ob; a.salaId = sa; b.salaId = sb;
    }
  }
  const nomeDia = ["segunda", "terça", "quarta", "quinta", "sexta"][dia];
  const qtd = alvo.length === 1 ? "a única aula" : `as ${alvo.length} aulas`;
  return {
    resposta: trocas === alvo.length
      ? `Pronto. Tirei ${qtd} de ${prof.nome} da ${nomeDia}-feira, trocando de horário com outra aula da mesma turma em outro dia. Nenhum conflito novo apareceu.`
      : `Consegui mover ${trocas} de ${alvo.length} aulas de ${prof.nome} da ${nomeDia}-feira. As outras não têm troca possível sem criar conflito.`,
    alterou: trocas > 0,
    aulas,
  };
}

createServer((req, res) => {
  let corpo = "";
  req.on("data", (c) => (corpo += c));
  req.on("end", async () => {
    const body = JSON.parse(corpo || "{}");
    const primeira = body.messages?.[0]?.content;
    const texto = typeof primeira === "string" ? primeira : primeira?.map((b: any) => b.text ?? "").join("");
    semear(texto);
    let saida: object;
    if (texto.includes("gradeAtual:")) {
      const d = paraDados(extrairJson(texto, "Dados do turno:"));
      const atual = JSON.parse(texto.slice(texto.indexOf("gradeAtual:") + 11, texto.indexOf("problemasNosCadastros:")).trim());
      const pedido = texto.slice(texto.indexOf("Novo pedido do coordenador:") + 27).trim();
      saida = ajustar(d, atual, pedido);
    } else {
      const d = paraDados(extrairJson(texto, "Monte a grade"));
      const aulas = resolver(d) ?? [];
      saida = { aulas, observacoes: observacoes(d, aulas) };
      console.log(`[ia-falsa] ${d.turno}: ${aulas.length} aulas, ${validarGrade(d, aulas).length} violações`);
    }
    await new Promise((r) => setTimeout(r, 800));
    res.writeHead(200, { "content-type": "text/event-stream" });
    const ev = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    ev("message_start", { message: { id: "msg_integracao", type: "message", role: "assistant", model: "ia-falsa-integracao", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
    ev("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
    ev("content_block_delta", { index: 0, delta: { type: "text_delta", text: JSON.stringify(saida) } });
    ev("content_block_stop", { index: 0 });
    ev("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 1 } });
    ev("message_stop", {});
    res.end();
  });
}).listen(PORTA, () => console.log(`[ia-falsa] ouvindo na ${PORTA}`));
