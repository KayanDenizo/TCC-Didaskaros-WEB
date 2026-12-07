import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { iniciais } from "../lib/format";
import { restaurarGeracao, statusDe, useGeracao, type StatusGeracao } from "../lib/geracao";
import { Icons, type IconName } from "./icons";
import { Logo } from "./Logo";

const NAV: { section: string; items: { label: string; icon: IconName; to: string }[] }[] = [
  { section: "Geral", items: [{ label: "Painel Principal", icon: "Grid", to: "/painel" }] },
  {
    section: "Planejamento",
    items: [
      { label: "Grades Horárias", icon: "Calendar", to: "/grades" },
      { label: "Gerar Grade", icon: "Sparkles", to: "/gerar-grade" },
    ],
  },
  {
    section: "Cadastros",
    items: [
      { label: "Professores", icon: "Users", to: "/professores" },
      { label: "Turmas", icon: "Layers", to: "/turmas" },
      { label: "Alunos", icon: "Capelo", to: "/alunos" },
      { label: "Disciplinas", icon: "Book", to: "/disciplinas" },
      { label: "Salas", icon: "Door", to: "/salas" },
    ],
  },
  { section: "Comunicação", items: [{ label: "Notificações", icon: "Bell", to: "/notificacoes" }] },
  { section: "Sistema", items: [{ label: "Configurações", icon: "Settings", to: "/configuracoes" }] },
];

/** selo do item "Gerar Grade": mostra o andamento da geracao mesmo em outras paginas */
function SeloGeracao({ status }: { status: StatusGeracao }) {
  const base = "ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ring-1 ring-inset";
  if (status === "gerando") {
    return (
      <span role="status" title="Gerando a grade em segundo plano" className={`${base} bg-blue-400/25 text-blue-100 ring-blue-300/30`}>
        <span className="h-2.5 w-2.5 animate-spin rounded-full border-[1.5px] border-blue-200/40 border-t-blue-100" />
        Gerando
      </span>
    );
  }
  if (status === "pronta") {
    return (
      <span role="status" title="A grade ficou pronta" className={`${base} animate-pop-in bg-emerald-400/25 text-emerald-100 ring-emerald-300/40`}>
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
        Pronta
      </span>
    );
  }
  if (status === "erro") {
    return <span role="status" title="A geração falhou" className={`${base} animate-pop-in bg-red-400/25 text-red-100 ring-red-300/40`}>Erro</span>;
  }
  return <span className={`${base} bg-white/10 text-blue-100 ring-white/10`}>IA</span>;
}

export function Sidebar({ aberto = false, onFechar }: { aberto?: boolean; onFechar?: () => void }) {
  const { usuario, sair } = useAuth();
  const { pathname } = useLocation();
  const statusGeracao = statusDe(useGeracao());

  // retoma a geracao guardada, se der F5 no meio dela
  useEffect(() => { void restaurarGeracao(); }, []);
  const links = useRef(new Map<string, HTMLAnchorElement>());
  const [marcador, setMarcador] = useState<{ top: number; height: number } | null>(null);

  // o destaque do item ativo desliza ate o link da pagina atual
  // (e recalcula quando a janela muda de altura, pq os itens encolhem em tela baixa)
  useLayoutEffect(() => {
    const medir = () => {
      const ativo = [...links.current].find(([to]) => pathname.startsWith(to))?.[1];
      setMarcador(ativo ? { top: ativo.offsetTop, height: ativo.offsetHeight } : null);
    };
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [pathname]);

  // gaveta aberta: Esc fecha
  useEffect(() => {
    if (!aberto) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") onFechar?.(); };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [aberto, onFechar]);

  return (
    <>
    {/* fundo escuro atras da gaveta (so em tela estreita) */}
    <div aria-hidden onClick={onFechar}
      className={`fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] transition-opacity duration-300 lg:hidden print:hidden ${aberto ? "opacity-100" : "pointer-events-none opacity-0"}`} />
    <aside className={`sidebar transicao-menu fixed left-0 top-0 bottom-0 w-60 flex flex-col z-50 print:hidden transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:translate-x-0 ${aberto ? "translate-x-0 shadow-2xl" : "-translate-x-full"}`}>
      <div className="px-5 h-[60px] shrink-0 border-b border-white/[0.08] flex items-center">
        <Link to="/painel" aria-label="Ir para o Painel Principal" className="cursor-pointer rounded-md">
          <Logo className="brand-mark w-32 select-none" />
        </Link>
        <button type="button" onClick={onFechar} aria-label="Fechar menu"
          className="ml-auto grid h-8 w-8 place-items-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white lg:hidden">
          <Icons.X />
        </button>
      </div>

      <nav className="sidebar-nav relative flex-1 min-h-0 px-3 py-1 overflow-y-auto">
        {marcador && (
          <span aria-hidden className="nav-marker absolute left-3 right-3 rounded-xl bg-white/[0.09] ring-1 ring-inset ring-white/[0.08] shadow-[0_8px_24px_-12px_rgba(0,0,0,0.5)] pointer-events-none"
            style={{ top: marcador.top, height: marcador.height }}>
            <span className="absolute -left-3 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-blue-300 shadow-[0_0_12px_rgba(147,197,253,0.9)]" />
          </span>
        )}
        {NAV.map((group) => (
          <div key={group.section}>
            <p className="nav-secao text-[10px] font-semibold tracking-[1.4px] text-white/30 uppercase">{group.section}</p>
            {group.items.map((item) => {
              const Icon = Icons[item.icon];
              return (
                <NavLink key={item.to} to={item.to}
                  ref={(el) => { if (el) links.current.set(item.to, el); else links.current.delete(item.to); }}
                  className={({ isActive }) => `nav-item group relative flex items-center gap-3 rounded-xl text-[13px] outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-blue-300/60 ${isActive
                    ? "text-white font-semibold"
                    : "text-white/55 hover:text-white hover:bg-white/[0.04]"}`}>
                  {({ isActive }) => (
                    <>
                      <span className={`transition-all duration-300 ${isActive ? "text-blue-200" : "group-hover:scale-110"} ${item.icon === "Settings" ? (isActive ? "rotate-90" : "group-hover:rotate-90") : ""}`}><Icon /></span>
                      <span className="transition-transform duration-200 group-hover:translate-x-0.5">{item.label}</span>
                      {item.to === "/gerar-grade" && <SeloGeracao status={statusGeracao} />}
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      {/* conta fica no rodape */}
      <div className="sidebar-conta shrink-0 m-3 rounded-2xl bg-white/[0.05] ring-1 ring-inset ring-white/[0.07] p-2.5">
        <div className="flex items-center gap-2.5 px-1">
          <div className="relative w-9 h-9 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
            {iniciais(usuario?.nome ?? "")}
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-[#16306a]" title="Conectado" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-white text-[12px] font-semibold leading-tight truncate">{usuario?.nome}</p>
            <p className="text-white/45 text-[10px] leading-tight truncate mt-0.5">{usuario?.unidade}</p>
          </div>
          <button onClick={() => { sair(); window.location.assign("/login"); }} title="Sair" aria-label="Sair"
            className="grid h-8 w-8 place-items-center rounded-lg text-white/45 transition-colors hover:bg-white/10 hover:text-white">
            <Icons.LogOut />
          </button>
        </div>
      </div>
    </aside>
    </>
  );
}
