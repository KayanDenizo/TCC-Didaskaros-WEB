import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { CircleAlert, CircleCheck, Info } from "lucide-react";
import { mensagemErro } from "../api/client";
import { Logo } from "./Logo";

// moldura das telas de fora do sistema (login e recuperar senha): painel azul na esquerda e o conteudo na direita
export function TelaAcesso({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen bg-[#EEF2FB] text-[#0B1F4B]">
      <PainelApresentacao />
      <main className="flex min-w-0 flex-1 flex-col items-center justify-center px-5 py-10 sm:px-10">
        <Link to="/" aria-label="Didáskaros, página inicial" className="mb-8 lg:hidden">
          <Logo cor="#0F172A" className="w-36" />
        </Link>
        {children}
      </main>
    </div>
  );
}

export const cartaoAcesso =
  "w-full max-w-[440px] animate-fade-in-up rounded-2xl border border-[#DCE3F3] bg-white px-7 py-9 shadow-[0_1px_2px_rgba(15,36,86,0.04),0_18px_40px_-20px_rgba(15,36,86,0.18)] sm:px-10";

export const botaoAcesso =
  "group inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1E4DA1] text-[15px] font-semibold text-white transition-colors hover:bg-[#193F87] active:bg-[#163674] disabled:cursor-wait disabled:opacity-80";

export const campoClasse = (erro?: string) =>
  `peer block h-14 w-full rounded-xl border bg-white pl-4 pr-12 pt-5 pb-1.5 text-base font-medium text-[#0B1F4B] sm:text-[15px]
   outline-none focus-visible:outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-transparent
   autofill:shadow-[inset_0_0_0_1000px_#fff] focus:ring-4
   ${erro ? "border-red-400 focus:border-red-500 focus:ring-red-500/10" : "border-[#D6DEEF] hover:border-[#BCC9E6] focus:border-[#2563EB] focus:ring-[#2563EB]/10"}`;

// o rotulo fica dentro do campo e sobe qnd tem foco ou texto
export const rotuloClasse =
  `pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[14px] font-medium text-slate-500 transition-all duration-150
   peer-focus:top-[15px] peer-focus:text-[11.5px] peer-focus:text-[#2563EB]
   peer-[:not(:placeholder-shown)]:top-[15px] peer-[:not(:placeholder-shown)]:text-[11.5px]
   peer-autofill:top-[15px] peer-autofill:text-[11.5px]`;

export type Aviso = { tom: "erro" | "info" | "atencao" | "sucesso"; texto: string };

const TOM_AVISO = {
  erro: { caixa: "border-red-200 bg-red-50 text-red-800", icone: "text-red-500", Icone: CircleAlert },
  atencao: { caixa: "border-amber-200 bg-amber-50 text-amber-900", icone: "text-amber-500", Icone: CircleAlert },
  info: { caixa: "border-blue-200 bg-blue-50 text-blue-900", icone: "text-blue-500", Icone: Info },
  sucesso: { caixa: "border-emerald-200 bg-emerald-50 text-emerald-900", icone: "text-emerald-600", Icone: CircleCheck },
};

/** 403 (conta do app) vira aviso azul, 429 (muitas tentativas) amarelo e o resto vermelho */
export function avisoDoErro(err: unknown): Aviso {
  const status = axios.isAxiosError(err) ? err.response?.status : undefined;
  const texto = mensagemErro(err);
  if (status === 403) return { tom: "info", texto };
  if (status === 429) return { tom: "atencao", texto };
  return { tom: "erro", texto };
}

export function CaixaAviso({ aviso, children }: { aviso: Aviso; children?: ReactNode }) {
  const estilo = TOM_AVISO[aviso.tom];
  return (
    <div role={aviso.tom === "erro" || aviso.tom === "atencao" ? "alert" : "status"}
      className={`mt-6 flex gap-2.5 rounded-xl border px-3.5 py-3 text-[13.5px] leading-snug ${estilo.caixa}`}>
      <estilo.Icone aria-hidden className={`mt-px h-[18px] w-[18px] shrink-0 ${estilo.icone}`} />
      <div>
        <p>{aviso.texto}</p>
        {children}
      </div>
    </div>
  );
}

// faixa de cor por area da disciplina, no mesmo estilo das celulas da grade do sistema
// (tecnicas, exatas, linguagens, humanas e biologicas)
const AREA: Record<string, string> = {
  PW: "border-sky-300", BD: "border-sky-300", DS: "border-sky-300", APS: "border-sky-300",
  MAT: "border-amber-300", FIS: "border-amber-300", QUI: "border-amber-300",
  POR: "border-violet-300", ING: "border-violet-300",
  HIS: "border-emerald-300", GEO: "border-emerald-300", BIO: "border-emerald-300",
};

const DIAS = ["Seg", "Ter", "Qua", "Qui", "Sex"];
// linhas = aulas do dia, colunas = segunda a sexta
const AULAS: { hora: string; siglas: string[] }[] = [
  { hora: "07:30", siglas: ["MAT", "POR", "DS", "APS", "PW"] },
  { hora: "08:20", siglas: ["MAT", "BD", "DS", "APS", "PW"] },
  { hora: "09:10", siglas: ["PW", "BD", "MAT", "POR", "BD"] },
  { hora: "10:20", siglas: ["PW", "ING", "FIS", "QUI", "ING"] },
  { hora: "11:10", siglas: ["POR", "HIS", "GEO", "BIO", "MAT"] },
];

// lado esquerdo: o q e o sistema + um pedaco de grade
function PainelApresentacao() {
  return (
    <aside className="relative hidden w-1/2 max-w-[760px] flex-col justify-between overflow-hidden bg-[linear-gradient(180deg,#0F2456_0%,#142E68_55%,#1B3A7A_100%)] px-14 py-10 text-white lg:flex xl:px-20">
      <Link to="/" aria-label="Didáskaros, página inicial" className="w-fit">
        <Logo className="w-40" />
      </Link>

      <div className="py-10">
        <p className="text-[40px] font-extrabold leading-[1.06] tracking-[-0.025em] xl:text-[44px]">
          Gestão de grades<br />
          <span className="text-blue-300">sem conflitos.</span>
        </p>
        <p className="mt-5 max-w-[420px] text-[15px] leading-relaxed text-white/60">
          Cadastre professores, turmas e salas. O Didáskaros monta a grade respeitando a disponibilidade de cada docente e as regras do Centro Paula Souza.
        </p>

        <figure aria-hidden className="mt-9 max-w-[440px] rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <figcaption className="mb-3 flex items-center justify-between text-[12px]">
            <span className="font-semibold text-white/85">2º DS · Manhã</span>
            <span className="text-emerald-300/90">Publicada</span>
          </figcaption>
          <div className="grid grid-cols-[44px_repeat(5,1fr)] gap-1 text-[10.5px]">
            <span />
            {DIAS.map((d) => <span key={d} className="pb-1 text-center font-medium uppercase tracking-wide text-white/40">{d}</span>)}
            {AULAS.map((linha, i) => (
              <div key={linha.hora} className="contents">
                {i === 3 && <span className="col-span-6 my-0.5 border-t border-dashed border-white/10" />}
                <span className="self-center font-mono text-white/40">{linha.hora}</span>
                {linha.siglas.map((s, d) => (
                  <span key={d} className={`flex h-7 items-center rounded-[5px] border-l-2 bg-white/[0.06] pl-2 font-semibold tracking-wide text-white/80 ${AREA[s]}`}>{s}</span>
                ))}
              </div>
            ))}
          </div>
        </figure>
      </div>

      <p className="text-[12px] text-white/60">© 2026 Didáskaros · Etec Uirapuru</p>
    </aside>
  );
}
