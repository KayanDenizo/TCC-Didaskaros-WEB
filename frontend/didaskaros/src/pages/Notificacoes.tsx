import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { api, campoDoErro, mensagemErro } from "../api/client";
import type { Destinatarios, Notificacao, OpcoesDestinatario, PublicoNotificacao } from "../api/types";
import { Field, Input, TextArea } from "../components/form";
import { Icons } from "../components/icons";
import { Alert, Button, Card, CardHeader, Empty, PageHeader, Skeleton } from "../components/ui";
import { useApi } from "../hooks/useApi";

// RF016 + RF023: a coordenacao escreve aqui e chega no app de quem foi escolhido.
// a lista de baixo se atualiza sozinha, entao o "% leram" sobe qnd a pessoa abre no celular

type Escolha = { tipo: "todos" } | { tipo: "turma"; id: number } | { tipo: "pessoa"; id: number };
type Opcao = { escolha: Escolha; grupo: string; rotulo: string; detalhe: string };

const chave = (e: Escolha) => (e.tipo === "todos" ? "todos" : `${e.tipo}:${e.id}`);
const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const NOMES: Record<PublicoNotificacao, { um: string; varios: string; grupo: string }> = {
  PROFESSOR: { um: "professor", varios: "professores", grupo: "Professores" },
  ALUNO: { um: "aluno", varios: "alunos", grupo: "Alunos" },
};
const quantos = (n: number, p: PublicoNotificacao) => `${n} ${n === 1 ? NOMES[p].um : NOMES[p].varios}`;

/** ids de quem vai receber com as escolhas de agora */
function quemRecebe(escolhas: Escolha[], dados: OpcoesDestinatario | undefined) {
  if (!dados) return new Set<number>();
  if (escolhas.some((e) => e.tipo === "todos")) return new Set(dados.pessoas.map((p) => p.id));
  const ids = new Set<number>();
  for (const e of escolhas) {
    if (e.tipo === "turma") dados.turmas.find((t) => t.id === e.id)?.pessoaIds.forEach((id) => ids.add(id));
    if (e.tipo === "pessoa") ids.add(e.id);
  }
  return ids;
}

// datas
const doisDigitos = (n: number) => String(n).padStart(2, "0");
const diaMes = (d: Date) => `${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}`;
const horaMin = (d: Date) => `${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;
/** valor do <input type="datetime-local"> */
const paraCampo = (d: Date) => `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}T${horaMin(d)}`;

function quando(ms: number, agora: number) {
  const d = new Date(ms);
  const min = Math.floor((agora - ms) / 60_000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  if (d.toDateString() === new Date(agora).toDateString()) return `hoje, ${horaMin(d)}`;
  return `${diaMes(d)}, ${horaMin(d)}`;
}

/** proxima meia hora cheia dps de daqui 1h, pra ja vir um horario q faz sentido no agendar */
function sugestaoAgendamento() {
  const d = new Date(Date.now() + 60 * 60_000);
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  return paraCampo(d);
}

/** relogio do celular da pre-visualizacao */
function useRelogio() {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  return agora;
}

function SeletorDestinatarios({ publico, dados, escolhas, onChange, erro }: {
  publico: PublicoNotificacao;
  dados: OpcoesDestinatario | undefined;
  escolhas: Escolha[];
  onChange: (e: Escolha[]) => void;
  erro?: string;
}) {
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const caixa = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const nomes = NOMES[publico];

  const rotulo = (e: Escolha) => {
    if (e.tipo === "todos") return `Todos os ${nomes.varios}`;
    if (e.tipo === "turma") return dados?.turmas.find((t) => t.id === e.id)?.rotulo ?? "Turma";
    return dados?.pessoas.find((p) => p.id === e.id)?.nome ?? nomes.grupo;
  };

  const opcoes = useMemo<Opcao[]>(() => {
    if (!dados || escolhas.some((e) => e.tipo === "todos")) return [];
    const ja = new Set(escolhas.map(chave));
    const q = normalizar(busca.trim());
    const todas: Opcao[] = [
      { escolha: { tipo: "todos" }, grupo: "Geral", rotulo: `Todos os ${nomes.varios}`, detalhe: quantos(dados.pessoas.length, publico) },
      ...dados.turmas.map((t): Opcao => ({
        escolha: { tipo: "turma", id: t.id }, grupo: "Turmas", rotulo: t.rotulo,
        detalhe: t.pessoaIds.length ? quantos(t.pessoaIds.length, publico) : `nenhum ${nomes.um} ainda`,
      })),
      ...dados.pessoas.map((p): Opcao => ({ escolha: { tipo: "pessoa", id: p.id }, grupo: nomes.grupo, rotulo: p.nome, detalhe: p.detalhe ?? "" })),
    ];
    return todas.filter((o) => !ja.has(chave(o.escolha)) && (!q || normalizar(`${o.rotulo} ${o.detalhe}`).includes(q)));
  }, [dados, escolhas, busca, publico, nomes]);

  useEffect(() => setAtivo(0), [busca, aberto]);

  // clicou fora fecha a lista
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false); };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberto]);

  function escolher(o: Opcao) {
    // "todos" ja cobre o resto, entao fica sozinho
    onChange(o.escolha.tipo === "todos" ? [o.escolha] : [...escolhas, o.escolha]);
    setBusca("");
    campo.current?.focus();
  }

  function teclado(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setAberto(true);
      if (opcoes.length) setAtivo((a) => (a + (e.key === "ArrowDown" ? 1 : opcoes.length - 1)) % opcoes.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (aberto && opcoes[ativo]) escolher(opcoes[ativo]);
    } else if (e.key === "Escape") {
      setAberto(false);
    } else if (e.key === "Backspace" && !busca && escolhas.length) {
      onChange(escolhas.slice(0, -1));
    }
  }

  // rola a lista junto com a setinha do teclado
  useEffect(() => {
    caixa.current?.querySelector(`[data-indice="${ativo}"]`)?.scrollIntoView({ block: "nearest" });
  }, [ativo]);

  const idLista = `lista-destinatarios-${publico}`;
  return (
    <div ref={caixa} className="relative">
      <div onClick={() => { campo.current?.focus(); setAberto(true); }}
        className={`flex min-h-[44px] cursor-text flex-wrap items-center gap-2 rounded-xl border bg-white px-2.5 py-2 transition-all focus-within:ring-2
          ${erro ? "border-red-400 focus-within:ring-red-100" : "border-gray-200 focus-within:border-blue-500 focus-within:ring-blue-100"}`}>
        {escolhas.map((e) => (
          <span key={chave(e)} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-2.5 py-1 text-[12px] font-semibold text-[#1E4DA1] ring-1 ring-inset ring-blue-100">
            {rotulo(e)}
            <button type="button" aria-label={`Tirar ${rotulo(e)}`} onClick={(ev) => { ev.stopPropagation(); onChange(escolhas.filter((x) => chave(x) !== chave(e))); }}
              className="text-blue-400 hover:text-blue-700">×</button>
          </span>
        ))}
        <input ref={campo} value={busca} onChange={(e) => { setBusca(e.target.value); setAberto(true); }}
          onFocus={() => setAberto(true)} onKeyDown={teclado}
          role="combobox" aria-expanded={aberto} aria-controls={idLista} aria-autocomplete="list"
          aria-activedescendant={aberto && opcoes[ativo] ? `${idLista}-${ativo}` : undefined}
          aria-label="Adicionar destinatário"
          placeholder={escolhas.length ? "+ Adicionar" : "Escolha turmas ou pessoas"}
          className="min-w-[160px] flex-1 bg-transparent px-1.5 text-[13px] text-gray-800 placeholder-gray-400 outline-none" />
      </div>

      {aberto && (
        <ul id={idLista} role="listbox" aria-label="Destinatários"
          className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-gray-200 bg-white p-1.5 shadow-[0_12px_32px_-12px_rgba(15,36,86,0.25)]">
          {!dados && <li className="px-3 py-2.5 text-[12px] text-gray-400">Carregando…</li>}
          {dados && !opcoes.length && (
            <li className="px-3 py-2.5 text-[12px] text-gray-400">
              {escolhas.some((e) => e.tipo === "todos") ? `Todos os ${nomes.varios} já estão escolhidos.` : "Nada encontrado."}
            </li>
          )}
          {opcoes.map((o, i) => (
            <li key={chave(o.escolha)} role="presentation">
              {(i === 0 || opcoes[i - 1].grupo !== o.grupo) && (
                <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[1.2px] text-gray-400">{o.grupo}</p>
              )}
              <div id={`${idLista}-${i}`} data-indice={i} role="option" aria-selected={i === ativo}
                onMouseDown={(e) => e.preventDefault()} onClick={() => escolher(o)} onMouseMove={() => setAtivo(i)}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-[13px] ${i === ativo ? "bg-blue-50 text-[#1E4DA1]" : "text-gray-700"}`}>
                <span className="truncate font-medium">{o.rotulo}</span>
                <span className="shrink-0 text-[11px] text-gray-400">{o.detalhe}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Celular({ titulo, mensagem }: { titulo: string; mensagem: string }) {
  const agora = useRelogio();
  const data = agora.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  return (
    <div className="mx-auto w-[214px] rounded-[36px] bg-[#111214] p-[7px] shadow-[0_10px_30px_-12px_rgba(15,23,42,0.45)]">
      <div className="relative h-[420px] overflow-hidden rounded-[30px] bg-[#16306a]">
        <div className="absolute left-1/2 top-2.5 h-[22px] w-[70px] -translate-x-1/2 rounded-full bg-black" />
        <p className="mt-14 text-center text-[46px] font-semibold leading-none text-white tabular-nums">{horaMin(agora)}</p>
        <p className="mt-2 text-center text-[11px] font-medium text-white/70">{data}</p>
        <div className="mx-2.5 mt-7 rounded-2xl bg-white/95 p-3">
          <div className="flex items-center gap-1.5">
            <span className="grid h-4 w-4 place-items-center rounded-[5px] bg-[#1E4DA1] text-[9px] font-bold text-white">D</span>
            <span className="text-[10px] font-semibold tracking-wide text-gray-500">DIDÁSKAROS</span>
            <span className="ml-auto text-[10px] text-gray-400">agora</span>
          </div>
          <p className={`mt-1.5 break-words text-[12px] font-bold leading-snug ${titulo ? "text-gray-900" : "text-gray-400"}`}>{titulo || "Título da notificação"}</p>
          <p className={`mt-0.5 line-clamp-3 break-words text-[11px] leading-snug ${mensagem ? "text-gray-600" : "text-gray-400"}`}>{mensagem || "A mensagem aparece aqui."}</p>
        </div>
        <div className="absolute bottom-2 left-1/2 h-1 w-24 -translate-x-1/2 rounded-full bg-white/60" />
      </div>
    </div>
  );
}

function LinhaEnviada({ n, agora, onCancelar }: { n: Notificacao; agora: number; onCancelar: () => void }) {
  const pct = n.destinatarios ? Math.round((n.lidas / n.destinatarios) * 100) : 0;
  const publico = n.publico === "PROFESSOR" ? "Professores" : "Alunos";
  const momento = n.agendada ? `sai em ${diaMes(new Date(n.enviarEm))}, ${horaMin(new Date(n.enviarEm))}` : quando(n.enviarEm, agora);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_220px_96px] items-center gap-4 px-5 py-3.5">
      <div className="min-w-0">
        <p className="truncate text-[13px] font-semibold text-gray-900" title={n.mensagem}>{n.titulo}</p>
        <p className="mt-0.5 truncate text-[11px] text-gray-400">{publico} · {n.alvo} · {momento}</p>
      </div>
      {n.agendada ? (
        <div className="flex items-center gap-3 text-[12px]">
          <span className="text-gray-400">Ainda não saiu</span>
          <button type="button" onClick={onCancelar} className="font-semibold text-red-600 hover:underline">Cancelar</button>
        </div>
      ) : (
        <div className="flex items-center gap-3" title={`${n.lidas} de ${quantos(n.destinatarios, n.publico)} abriram no app`}>
          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-gray-100">
            <div className="h-full rounded-full bg-[#1E4DA1] transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
          <span className="text-[12px] text-gray-500 tabular-nums">{pct}% leram</span>
        </div>
      )}
      <span className={`justify-self-end rounded-md px-2 py-0.5 text-[11px] font-semibold ${n.agendada ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>
        {n.agendada ? "Agendada" : "Entregue"}
      </span>
    </li>
  );
}

const NA_LISTA = 5;

export default function Notificacoes() {
  const destinos = useApi<Destinatarios>("/notificacoes/destinatarios");
  // de 5 em 5 s, pra ver o "% leram" subir qnd abrem no celular
  const enviadas = useApi<Notificacao[]>("/notificacoes", 5000);

  const [publico, setPublico] = useState<PublicoNotificacao>("PROFESSOR");
  const [escolhas, setEscolhas] = useState<Escolha[]>([]);
  const [titulo, setTitulo] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [agendando, setAgendando] = useState(false);
  const [horario, setHorario] = useState(sugestaoAgendamento);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<{ msg: string; campo?: string } | null>(null);
  const [aviso, setAviso] = useState("");
  const [verTodas, setVerTodas] = useState(false);
  const [agora, setAgora] = useState(() => Date.now());

  // "ha 3 min" anda sozinho
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(""), 8000);
    return () => clearTimeout(t);
  }, [aviso]);

  const dados = destinos.data?.[publico];
  const recebem = quemRecebe(escolhas, dados).size;
  const nomes = NOMES[publico];

  function trocarPublico(p: PublicoNotificacao) {
    if (p === publico) return;
    setPublico(p);
    // turma e pessoa de professor nao servem pra aluno
    setEscolhas([]);
    setErro(null);
  }

  async function enviar() {
    setErro(null);
    const enviarEm = agendando ? new Date(horario).getTime() : undefined;
    if (agendando && !Number.isFinite(enviarEm)) {
      setErro({ msg: "Escolha o dia e a hora do envio.", campo: "enviarEm" });
      return;
    }
    setEnviando(true);
    try {
      const { data } = await api.post<{ destinatarios: number; agendada: boolean }>("/notificacoes", {
        publico,
        todos: escolhas.some((e) => e.tipo === "todos"),
        turmaIds: escolhas.flatMap((e) => (e.tipo === "turma" ? [e.id] : [])),
        pessoaIds: escolhas.flatMap((e) => (e.tipo === "pessoa" ? [e.id] : [])),
        titulo,
        mensagem,
        enviarEm,
      });
      const pra = quantos(data.destinatarios, publico);
      setAviso(data.agendada
        ? `Notificação agendada para ${diaMes(new Date(enviarEm!))} às ${horaMin(new Date(enviarEm!))} (${pra})`
        : `Notificação enviada para ${pra}`);
      setEscolhas([]);
      setTitulo("");
      setMensagem("");
      setAgendando(false);
      await enviadas.recarregar();
    } catch (err) {
      setErro({ msg: mensagemErro(err), campo: campoDoErro(err) });
    } finally {
      setEnviando(false);
    }
  }

  async function cancelar(n: Notificacao) {
    try {
      await api.delete(`/notificacoes/${n.id}`);
      setAviso(`Envio de "${n.titulo}" cancelado`);
    } catch (err) {
      setErro({ msg: mensagemErro(err) });
    }
    await enviadas.recarregar();
  }

  const podeEnviar = !!titulo.trim() && !!mensagem.trim() && recebem > 0;
  const lista = enviadas.data ?? [];
  const visiveis = verTodas ? lista : lista.slice(0, NA_LISTA);
  const erroCampo = (c: string) => (erro?.campo === c ? erro.msg : undefined);
  const erroGeral = erro && !["destinatarios", "titulo", "mensagem", "enviarEm"].includes(erro.campo ?? "") ? erro.msg : "";

  return (
    <div>
      <PageHeader title="Notificações" description="Envie avisos para professores e alunos. Eles recebem no aplicativo Didáskaros.">
        {aviso && (
          <div role="status" className="animate-fade-in-up flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2 text-[13px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
            <Icons.Check /> {aviso}
          </div>
        )}
      </PageHeader>

      <div className="grid grid-cols-[minmax(0,1fr)_330px] items-start gap-5">
        <Card>
          <CardHeader title="Nova notificação" subtitle="Chega como aviso no celular de quem você escolher" />
          <form className="flex flex-col gap-5 px-5 py-5" onSubmit={(e) => { e.preventDefault(); if (podeEnviar) void enviar(); }}>
            <Field label="Para">
              <div className="inline-flex rounded-xl bg-gray-100 p-1" role="group" aria-label="Para quem">
                {([["PROFESSOR", "Professores", Icons.Users], ["ALUNO", "Alunos", Icons.Capelo]] as const).map(([id, rotulo, Icone]) => (
                  <button key={id} type="button" onClick={() => trocarPublico(id)} aria-pressed={publico === id}
                    className={`inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-[13px] font-semibold transition-colors ${publico === id ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"}`}>
                    <span className="text-gray-500"><Icone /></span>{rotulo}
                  </button>
                ))}
              </div>
            </Field>

            <Field label="Destinatários" error={erroCampo("destinatarios") ?? (destinos.erro || undefined)}
              hint={escolhas.length ? undefined : `Dá pra escolher turmas inteiras ou ${nomes.varios} um por um.`}>
              <SeletorDestinatarios publico={publico} dados={dados} escolhas={escolhas}
                onChange={(e) => { setEscolhas(e); if (erro?.campo === "destinatarios") setErro(null); }}
                erro={erroCampo("destinatarios")} />
              {escolhas.length > 0 && (
                recebem > 0 ? (
                  <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-gray-500">
                    <Icons.Users /> {quantos(recebem, publico)} {recebem === 1 ? "vai" : "vão"} receber
                  </p>
                ) : (
                  <p className="mt-1.5 text-[12px] text-amber-700">
                    {publico === "PROFESSOR"
                      ? "Ninguém vai receber: essas turmas ainda não têm professor na grade publicada."
                      : "Ninguém vai receber: essas turmas ainda não têm alunos matriculados."}
                  </p>
                )
              )}
            </Field>

            <Field label="Título" error={erroCampo("titulo")}>
              <Input value={titulo} onChange={setTitulo} placeholder="Ex.: Reunião pedagógica na quinta" maxLength={80} />
            </Field>

            <Field label="Mensagem" error={erroCampo("mensagem")}>
              <TextArea value={mensagem} onChange={setMensagem} rows={4} maxLength={1000} placeholder="Escreva o aviso que vai chegar no celular" />
            </Field>

            {erroGeral && <Alert>{erroGeral}</Alert>}

            <div className="flex flex-wrap items-end justify-end gap-2.5 border-t border-gray-100 pt-4">
              {agendando ? (
                <>
                  <Field label="Enviar em" error={erroCampo("enviarEm")} className="mr-auto">
                    <Input type="datetime-local" value={horario} onChange={setHorario} min={paraCampo(new Date())} className="w-[220px]" />
                  </Field>
                  <Button onClick={() => { setAgendando(false); if (erro?.campo === "enviarEm") setErro(null); }}>Voltar</Button>
                  <Button type="submit" variant="primary" loading={enviando} disabled={!podeEnviar}><Icons.Clock /> Agendar envio</Button>
                </>
              ) : (
                <>
                  <Button onClick={() => { setHorario(sugestaoAgendamento()); setAgendando(true); }}><Icons.Clock /> Agendar</Button>
                  <Button type="submit" variant="primary" loading={enviando} disabled={!podeEnviar}><Icons.Send /> Enviar notificação</Button>
                </>
              )}
            </div>
          </form>
        </Card>

        <Card>
          <CardHeader title="Pré-visualização" subtitle="Assim aparece na tela bloqueada" />
          <div className="py-6">
            <Celular titulo={titulo.trim()} mensagem={mensagem.trim()} />
          </div>
        </Card>
      </div>

      <Card className="mt-5">
        <CardHeader title="Enviadas recentemente" subtitle="Quantos já abriram o aviso no aplicativo">
          {lista.length > NA_LISTA && (
            <button type="button" onClick={() => setVerTodas(!verTodas)}
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#1E4DA1] hover:underline">
              {verTodas ? "Ver menos" : "Ver todas"} <span className={verTodas ? "-rotate-90" : ""}><Icons.ChevronRight /></span>
            </button>
          )}
        </CardHeader>
        {enviadas.carregando && !enviadas.data ? (
          <div className="flex flex-col gap-3 px-5 py-4">
            <Skeleton className="h-9" /><Skeleton className="h-9" /><Skeleton className="h-9" />
          </div>
        ) : enviadas.erro && !enviadas.data ? (
          <div className="p-5"><Alert>{enviadas.erro}</Alert></div>
        ) : !lista.length ? (
          <Empty>Nenhuma notificação enviada ainda.</Empty>
        ) : (
          <ul className="divide-y divide-gray-100">
            {visiveis.map((n) => <LinhaEnviada key={n.id} n={n} agora={agora} onCancelar={() => void cancelar(n)} />)}
          </ul>
        )}
      </Card>
    </div>
  );
}
