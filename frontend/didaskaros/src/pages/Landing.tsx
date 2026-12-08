import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  GraduationCap,
  Sparkles,
  Calendar,
  Bell,
  Shield,
  TrendingUp,
  ArrowRight,
  Check,
  AlertTriangle,
  Clock,
  Plus,
  HelpCircle,
  RefreshCw,
  MessageSquareOff,
  Eye,
  ClipboardList,
  Settings2,
  History,
  LayoutDashboard,
  FileBarChart,
  CalendarSync,
  ShieldCheck,
  UserCheck,
  ChevronLeft,
  ChevronRight,
  Github,
  Linkedin,
  Twitter,
  Mail,
  ArrowUp,
} from "lucide-react";
import { AnimatedNumber } from "../components/AnimatedNumber";
import { Logo } from "../components/Logo";
import { TelaAppCelular } from "../components/TelaAppCelular";
import { useReveal } from "../hooks/useReveal";
import { useEfeitosLanding } from "../hooks/useEfeitosLanding";
import shotGrades from "../assets/landing/app-grades.jpg";
import shotProfessores from "../assets/landing/app-professores.jpg";
import shotPainel from "../assets/landing/app-painel.jpg";
import shotGerarGrade from "../assets/landing/app-gerar-grade.jpg";

// header
const LINKS_NAV = [
  { id: "problemas", rotulo: "Problemas" },
  { id: "solucao", rotulo: "Solução" },
  { id: "funcionalidades", rotulo: "Funcionalidades" },
  { id: "cps", rotulo: "Diferencial CPS" },
  { id: "faq", rotulo: "FAQ" },
];

function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [ativo, setAtivo] = useState("");
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // destaca na navbar a secao q ta no meio da tela
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) if (e.isIntersecting) setAtivo(e.target.id);
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    for (const { id } of LINKS_NAV) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${scrolled ? "py-3" : "py-5"
        }`}
    >
      <div className="barra-rolagem" aria-hidden />
      <div
        className={`mx-auto flex max-w-7xl items-center justify-between gap-6 rounded-2xl px-4 sm:px-6 transition-all duration-300 ${scrolled ? "glass-card mx-3 py-2.5 sm:mx-auto" : "py-2"
          }`}
      >
        <a href="#top" className="logo-landing flex items-center py-1" aria-label="Didáskaros, início">
          <Logo cor="#0F172A" className="w-36 sm:w-40" />
        </a>
        <nav className="hidden items-center gap-1 text-sm font-medium text-muted-foreground lg:flex">
          {LINKS_NAV.map(({ id, rotulo }) => (
            <a key={id} href={`#${id}`} className={`nav-link ${ativo === id ? "ativo" : ""}`}>
              {rotulo}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link
            to="/cadastro"
            className="hidden rounded-xl px-3 py-2 text-sm font-semibold text-ink transition-colors hover:bg-ink/5 sm:inline-flex"
          >
            Cadastrar
          </Link>
          <Link
            to="/login"
            className="group inline-flex items-center gap-1.5 rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand"
          >
            Entrar
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </header>
  );
}

// check padrao da landing toda: circulo cinza com o tique escuro (no fundo escuro inverte)
function IconeCheck({ escuro = false }: { escuro?: boolean }) {
  return (
    <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${escuro ? "bg-white/10 text-white" : "bg-ink/5 text-ink"}`}>
      <Check className="h-3 w-3" strokeWidth={3} />
    </span>
  );
}

// print do app numa janela de navegador
function JanelaApp({ src, alt, url, eager }: { src: string; alt: string; url: string; eager?: boolean }) {
  return (
    <div className="janela-app overflow-hidden rounded-2xl border border-border/80 bg-white shadow-float ring-1 ring-ink/5">
      <div className="flex items-center gap-3 border-b border-border bg-muted/70 px-4 py-2.5">
        <div className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#28C840]" />
        </div>
        <div className="mx-auto flex min-w-0 max-w-xs flex-1 items-center justify-center gap-1.5 rounded-md bg-white px-3 py-1 text-[11px] font-medium text-muted-foreground ring-1 ring-border">
          <Shield className="h-3 w-3 shrink-0 text-muted-foreground" />
          <span className="truncate">{url}</span>
        </div>
        <div className="w-[42px]" />
      </div>
      <div className="overflow-hidden">
        <img src={src} alt={alt} width={1920} height={1200} loading={eager ? "eager" : "lazy"} className="block w-full" />
      </div>
    </div>
  );
}

// tela do app mobile dentro de um iphone. a moldura e de titanio escuro com a borda
// preta fina, a ilha dinamica e a barra de status ficam no svg da tela (TelaAppCelular)
function Celular({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative mx-auto w-full max-w-[290px]">
      {/* esquerda: botao de acao, volume + e volume -. direita: botao lateral */}
      <span className="absolute -left-[2px] top-[15%] h-7 w-[3px] rounded-l-[2px] bg-[#3d3d42]" />
      <span className="absolute -left-[2px] top-[23%] h-11 w-[3px] rounded-l-[2px] bg-[#3d3d42]" />
      <span className="absolute -left-[2px] top-[31%] h-11 w-[3px] rounded-l-[2px] bg-[#3d3d42]" />
      <span className="absolute -right-[2px] top-[25%] h-16 w-[3px] rounded-r-[2px] bg-[#3d3d42]" />
      <div className="rounded-[3.1rem] bg-[#4b4b51] p-[2.5px] shadow-float ring-1 ring-ink/20">
        <div className="rounded-[2.95rem] bg-[#050506] p-[7px]">
          <div className="relative overflow-hidden rounded-[2.5rem] bg-white">{children}</div>
        </div>
      </div>
    </div>
  );
}

// inclinacao 3D seguindo o mouse
type EstadoTilt = { rx: number; ry: number; mx: number; my: number; s: number };
const TILT_REPOUSO: EstadoTilt = { rx: 0, ry: 0, mx: 0.5, my: 0.5, s: 0 };

/*
 * o mouse define um "alvo" e a cada frame o estado anda um pedaco do caminho
 * ate ele (amortecimento). assim a peca tem peso: segue o mouse sem tremer
 * e volta pro lugar desacelerando, em vez de parar seco.
 * a area q pega o mouse (palco) nao gira, so o conteudo, senao treme nas bordas
 */
function Inclinavel({
  children,
  max = 9,
  className = "",
}: {
  children: React.ReactNode;
  max?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const alvo = useRef<EstadoTilt>({ ...TILT_REPOUSO });
  const atual = useRef<EstadoTilt>({ ...TILT_REPOUSO });
  const quadro = useRef(0);

  useEffect(() => () => cancelAnimationFrame(quadro.current), []);

  function animar() {
    const el = ref.current;
    if (!el) return;
    const a = atual.current;
    const t = alvo.current;
    let parado = true;
    for (const k of Object.keys(a) as (keyof EstadoTilt)[]) {
      a[k] += (t[k] - a[k]) * 0.11;
      if (Math.abs(t[k] - a[k]) > 0.002) parado = false;
    }
    el.style.setProperty("--rx", a.rx.toFixed(3));
    el.style.setProperty("--ry", a.ry.toFixed(3));
    el.style.setProperty("--mx", a.mx.toFixed(4));
    el.style.setProperty("--my", a.my.toFixed(4));
    el.style.setProperty("--s", a.s.toFixed(4));
    quadro.current = parado ? 0 : requestAnimationFrame(animar);
  }

  function iniciar() {
    if (!quadro.current) quadro.current = requestAnimationFrame(animar);
  }

  function mover(e: React.PointerEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el || e.pointerType === "touch") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    const x = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1);
    const y = Math.min(Math.max((e.clientY - r.top) / r.height, 0), 1);
    alvo.current = { rx: (0.5 - y) * 2 * max, ry: (x - 0.5) * 2 * max, mx: x, my: y, s: 1 };
    iniciar();
  }

  function sair() {
    alvo.current = { ...TILT_REPOUSO, mx: atual.current.mx, my: atual.current.my };
    iniciar();
  }

  return (
    <div ref={ref} onPointerMove={mover} onPointerLeave={sair} className={`tilt-palco relative ${className}`}>
      <div className="tilt-sombra pointer-events-none absolute" aria-hidden />
      <div className="tilt relative">{children}</div>
    </div>
  );
}

/* etiqueta q flutua na frente da imagem inclinada */
function Etiqueta({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <div className={`tilt-camada pointer-events-none absolute hidden sm:block ${className}`}>
      <div className="flex items-center gap-2 whitespace-nowrap rounded-xl border border-white bg-white/95 px-3.5 py-2.5 text-xs font-semibold text-ink shadow-float ring-1 ring-ink/5">
        {children}
      </div>
    </div>
  );
}

// hero
function Hero() {
  return (
    <section id="top" className="relative overflow-hidden pt-36 pb-24 sm:pt-40 lg:pt-44">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-6 lg:grid-cols-[1fr_1.05fr]">
        <div className="animate-fade-up">
          <p className="text-sm font-semibold text-brand">Feito para as ETECs e FATECs do Centro Paula Souza</p>
          <h1 className="mt-4 text-balance font-display text-[2.6rem] font-extrabold leading-[1.05] tracking-tight text-ink sm:text-6xl">
            Grade horária sem conflito, montada em minutos
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
            Cadastre professores, turmas e salas. O Didáskaros monta a grade do turno seguindo as regras do CPS,
            e a coordenação revisa, ajusta e publica.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to="/cadastro"
              className="group inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-ink"
            >
              Cadastrar
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <a
              href="#funcionalidades"
              className="inline-flex items-center gap-2 rounded-xl border border-border bg-white px-5 py-3 text-sm font-semibold text-ink transition-colors hover:bg-muted"
            >
              Conhecer a plataforma
            </a>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm text-muted-foreground">
            {[
              "Compatível com ETECs e FATECs",
              "Regras institucionais CPS",
              "Conflitos conferidos antes de publicar",
            ].map((t) => (
              <li key={t} className="inline-flex items-center gap-2">
                <IconeCheck />
                {t}
              </li>
            ))}
          </ul>
        </div>

        {/* print do sistema */}
        <div className="animate-fade-up">
          <JanelaApp src={shotGrades} alt="Grade horária publicada no Didáskaros" url="didaskaros.app/grades" eager />
        </div>
      </div>

      <div className="mx-auto mt-20 max-w-5xl px-6">
        <p className="text-center text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          Construído para a realidade do Centro Paula Souza
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-12 gap-y-4 text-ink/60">
          <span className="font-display text-lg font-bold tracking-tight">ETEC</span>
          <span className="font-display text-lg font-bold tracking-tight">FATEC</span>
          <span className="font-display text-lg font-bold tracking-tight">CPS</span>
          <span className="font-display text-lg font-bold tracking-tight">TCC 2026</span>
        </div>
      </div>
    </section>
  );
}

// titulo das secoes
function SectionEyebrow({
  eyebrow,
  title,
  description,
  light,
  esquerda,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  light?: boolean;
  esquerda?: boolean;
}) {
  return (
    <div className={`reveal reveal-titulo ${esquerda ? "max-w-xl text-left" : "mx-auto max-w-3xl text-center"}`}>
      <p className={`text-sm font-semibold ${light ? "text-white/60" : "text-brand"}`}>{eyebrow}</p>
      <h2
        className={`mt-3 text-balance font-display text-3xl font-extrabold tracking-tight sm:text-4xl ${light ? "text-white" : "text-ink"
          }`}
      >
        {title}
      </h2>
      {description && (
        <p
          className={`mt-4 text-pretty text-base leading-relaxed sm:text-lg ${light ? "text-white/70" : "text-muted-foreground"
            }`}
        >
          {description}
        </p>
      )}
    </div>
  );
}

// problemas
function Problems() {
  const items = [
    { icon: AlertTriangle, title: "Conflitos de Horários", desc: "Sobreposições entre disciplinas, salas e professores." },
    { icon: Clock, title: "Montagem Manual Demorada", desc: "Semanas de planilhas, retrabalho e revisões intermináveis." },
    { icon: RefreshCw, title: "Mudanças de Última Hora", desc: "Ajustes constantes que quebram a grade já publicada." },
    { icon: MessageSquareOff, title: "Comunicação Descentralizada", desc: "Avisos espalhados em e-mails, grupos e murais físicos." },
    { icon: Eye, title: "Falta de Visibilidade", desc: "Coordenação sem painel único da operação acadêmica." },
    { icon: ClipboardList, title: "Regras Docentes Complexas", desc: "Difícil respeitar pontuação, vínculos e restrições do CPS." },
  ];
  return (
    <section id="problemas" className="relative py-28">
      <div className="mx-auto grid max-w-7xl gap-12 px-6 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20">
        {/* titulo fica parado enquanto a lista passa */}
        <div className="lg:sticky lg:top-32 lg:self-start">
          <SectionEyebrow
            esquerda
            eyebrow="Problemas"
            title="Os desafios da gestão acadêmica atual"
            description="Coordenadores e secretarias do CPS enfrentam diariamente uma combinação de processos manuais, regras complexas e falta de visibilidade."
          />
          <a
            href="#solucao"
            className="reveal group mt-8 inline-flex items-center gap-2 text-sm font-semibold text-brand"
          >
            Veja como resolvemos
            <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
          </a>
        </div>

        <ol className="border-t border-border">
          {items.map(({ icon: Icon, title, desc }, i) => (
            <li
              key={title}
              className="reveal problema group relative grid grid-cols-[3rem_1fr_auto] items-start gap-4 border-b border-border py-7 sm:grid-cols-[4rem_1fr_auto]"
              style={{ transitionDelay: `${i * 50}ms` }}
            >
              <span className="problema-numero pt-0.5 font-display text-sm font-bold tabular-nums text-muted-foreground/70">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <h3 className="problema-titulo font-display text-lg font-bold text-ink sm:text-xl">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground sm:text-base">{desc}</p>
              </div>
              <span className="problema-icone grid h-10 w-10 place-items-center rounded-xl border border-border bg-white text-muted-foreground">
                <Icon className="h-[18px] w-[18px]" />
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// solucao / timeline
function Solution() {
  const steps = [
    { title: "Disponibilidade", desc: "Professor informa janelas e restrições." },
    { title: "Análise", desc: "Sistema interpreta vínculos e prioridades." },
    { title: "Motor CPS", desc: "Processa regras institucionais e pontuação." },
    { title: "Validação", desc: "Detecta conflitos antes da publicação." },
    { title: "Geração", desc: "Cria horários otimizados em segundos." },
    { title: "Publicação", desc: "Distribuição em todas as unidades." },
    { title: "Notificações", desc: "Alertas automáticos para todos os públicos." },
  ];
  return (
    <section id="solucao" className="relative py-28 bg-muted/40">
      <div className="mx-auto max-w-7xl px-6">
        <SectionEyebrow
          eyebrow="Solução"
          title="Como o Didaskaros resolve isso"
          description="Um fluxo orquestrado de ponta a ponta, do levantamento de disponibilidade à publicação do horário oficial."
        />
        <ol className="mt-16 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.title} className="relative rounded-2xl border border-border bg-white p-6">
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-ink/5 text-sm font-bold text-ink">
                  {i + 1}
                </span>
                <h3 className="font-display text-base font-bold text-ink">{s.title}</h3>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{s.desc}</p>
              {i < steps.length - 1 && (
                <ChevronRight className="absolute -right-3 top-1/2 hidden h-5 w-5 -translate-y-1/2 text-ink/20 lg:block" />
              )}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// funcionalidades
/* mini-interfaces feitas em codigo pros blocos maiores do bento */
const GRADE_DEMO = [
  ["PW", "BD", "ES", "MAT", "PW"],
  ["PW", "BD", "POR", "MAT", "ING"],
  ["ES", "ING", "POR", "SO", "BD"],
  ["ES", "SO", "PW", "SO", "BD"],
];
const COR_DISCIPLINA: Record<string, string> = {
  PW: "bg-brand text-white",
  BD: "bg-brand-2 text-white",
  ES: "bg-brand-accent/80 text-ink",
  MAT: "bg-indigo-100 text-indigo-700",
  POR: "bg-sky-100 text-sky-700",
  ING: "bg-slate-200 text-slate-700",
  SO: "bg-blue-100 text-blue-700",
};

function DemoGrade() {
  const dias = ["Seg", "Ter", "Qua", "Qui", "Sex"];
  return (
    <div className="demo-grade mt-6 rounded-xl border border-border bg-background/60 p-3 sm:p-4">
      <div className="mb-3 flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
        <span>2º DS · Manhã</span>
        <span className="demo-grade-ok inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-success">
          <Check className="h-3 w-3" strokeWidth={3} /> 0 conflitos
        </span>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {dias.map((d) => (
          <span key={d} className="pb-1 text-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {d}
          </span>
        ))}
        {GRADE_DEMO.flatMap((linha, l) =>
          linha.map((sigla, c) => (
            <span
              key={`${l}-${c}`}
              className={`demo-celula grid h-8 place-items-center rounded-md text-[10px] font-bold sm:h-9 ${COR_DISCIPLINA[sigla]}`}
              // ordem "embaralhada" pra parecer o motor preenchendo e nao uma varredura
              style={{ "--ordem": (c * 7 + l * 3) % 20 } as React.CSSProperties}
            >
              {sigla}
            </span>
          )),
        )}
      </div>
    </div>
  );
}

function DemoConflito() {
  return (
    <div className="demo-conflito mt-6 rounded-xl border border-border bg-background/60 p-4">
      <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
        <span>Prof. Ana · Segunda</span>
        <span className="relative h-5 w-28">
          <span className="demo-conflito-erro absolute inset-0 inline-flex items-center justify-end gap-1 text-red-500">
            <AlertTriangle className="h-3 w-3" /> Conflito
          </span>
          <span className="demo-conflito-ok absolute inset-0 inline-flex items-center justify-end gap-1 text-success">
            <Check className="h-3 w-3" strokeWidth={3} /> Resolvido
          </span>
        </span>
      </div>
      <div className="relative mt-3 h-9 rounded-lg bg-white ring-1 ring-border">
        <div className="absolute inset-y-0 left-1/4 w-px bg-border" />
        <div className="absolute inset-y-0 left-2/4 w-px bg-border" />
        <div className="absolute inset-y-0 left-3/4 w-px bg-border" />
        <span className="absolute inset-y-1 left-[6%] grid w-[34%] place-items-center rounded-md bg-brand text-[10px] font-bold text-white">
          PW · Lab 2
        </span>
        <span className="demo-conflito-bloco absolute inset-y-1 left-[28%] grid w-[34%] place-items-center rounded-md text-[10px] font-bold text-white">
          BD · Lab 2
        </span>
      </div>
      <div className="mt-2 flex justify-between text-[10px] tabular-nums text-muted-foreground">
        <span>07:30</span>
        <span>09:10</span>
        <span>10:50</span>
        <span>12:30</span>
      </div>
    </div>
  );
}

function DemoNotificacoes() {
  const avisos = [
    { titulo: "Nova grade publicada", detalhe: "2º DS · Manhã" },
    { titulo: "Aula remanejada", detalhe: "Qui · 3ª aula → Lab 4" },
    { titulo: "Disponibilidade recebida", detalhe: "Prof. Carlos" },
  ];
  return (
    <ul className="mt-6 space-y-2">
      {avisos.map((a, i) => (
        <li
          key={a.titulo}
          className="demo-aviso flex items-center gap-3 rounded-xl border border-border bg-white px-3 py-2.5 shadow-sm"
          style={{ "--ordem": i } as React.CSSProperties}
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-ink/5 text-ink">
            <Bell className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-semibold text-ink">{a.titulo}</span>
            <span className="block truncate text-[11px] text-muted-foreground">{a.detalhe}</span>
          </span>
          <span className="text-[10px] tabular-nums text-muted-foreground">{i === 0 ? "agora" : `${i * 4} min`}</span>
        </li>
      ))}
    </ul>
  );
}

function DemoPainel() {
  const barras = [42, 58, 51, 74, 66, 88, 79];
  return (
    <div className="mt-6 flex items-end gap-4">
      <div className="shrink-0">
        <p className="text-[11px] font-semibold text-muted-foreground">Ocupação docente</p>
        <p className="font-display text-3xl font-extrabold tabular-nums text-ink">
          <AnimatedNumber to={87} suffix="%" />
        </p>
      </div>
      <div className="flex h-20 flex-1 items-end gap-1.5">
        {barras.map((h, i) => (
          <span
            key={i}
            className="demo-barra flex-1 rounded-t-md bg-brand"
            style={{ height: `${h}%`, "--ordem": i } as React.CSSProperties}
          />
        ))}
      </div>
    </div>
  );
}

function Features() {
  const destaques = [
    {
      icon: Sparkles,
      title: "Gerador Inteligente",
      desc: "Motor de otimização que monta horários completos em segundos, respeitando cada regra institucional.",
      demo: <DemoGrade />,
      classe: "md:col-span-2 lg:row-span-2",
    },
    {
      icon: AlertTriangle,
      title: "Controle de Conflitos",
      desc: "Sobreposições de sala e professor são detectadas e resolvidas antes de publicar.",
      demo: <DemoConflito />,
      classe: "md:col-span-2",
    },
  ];
  const simples = [
    { icon: Calendar, title: "Disponibilidade Docente", desc: "Coleta estruturada de janelas e restrições por professor." },
    { icon: TrendingUp, title: "Pontuação Docente CPS", desc: "Cálculo automático de prioridades conforme regras do CPS." },
  ];
  const simples2 = [
    { icon: ShieldCheck, title: "Validação de Restrições", desc: "Checagem em tempo real de regras, vínculos e contratos." },
    { icon: CalendarSync, title: "Integração com Calendários", desc: "Sincronização com Google, Apple e Outlook." },
  ];
  const simples3 = [
    { icon: History, title: "Histórico de Alterações", desc: "Auditoria completa de cada mudança de grade." },
    { icon: FileBarChart, title: "Relatórios Gerenciais", desc: "Indicadores para coordenação e gestão acadêmica." },
  ];

  const blocoSimples = ({ icon: Icon, title, desc }: (typeof simples)[number], i: number) => (
    <div
      key={title}
      className="reveal cartao group flex flex-col rounded-2xl border border-border bg-white p-6"
      style={{ transitionDelay: `${(i % 4) * 60}ms` }}
    >
      <div className="grid h-10 w-10 place-items-center rounded-lg bg-ink/5 text-ink">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="mt-5 font-display text-base font-bold text-ink">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{desc}</p>
    </div>
  );

  const blocoDestaque = (
    { icon: Icon, title, desc, demo, classe }: { icon: typeof Sparkles; title: string; desc: string; demo: React.ReactNode; classe: string },
    i: number,
  ) => (
    <div
      key={title}
      className={`reveal cartao group flex flex-col rounded-2xl border border-border bg-white p-6 sm:p-7 ${classe}`}
      style={{ transitionDelay: `${i * 60}ms` }}
    >
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-lg bg-ink/5 text-ink">
          <Icon className="h-5 w-5" />
        </div>
        <h3 className="font-display text-lg font-bold text-ink">{title}</h3>
      </div>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">{desc}</p>
      <div className="mt-auto">{demo}</div>
    </div>
  );

  return (
    <section id="funcionalidades" className="relative py-28">
      <div className="mx-auto max-w-7xl px-6">
        <SectionEyebrow
          eyebrow="Funcionalidades"
          title="Tudo o que a gestão acadêmica precisa"
          description="Um produto coeso, projetado para coordenadores, professores e secretarias do Centro Paula Souza."
        />
        <div className="mt-14 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {blocoDestaque(destaques[0], 0)}
          {blocoDestaque(destaques[1], 1)}
          {simples.map(blocoSimples)}
          {blocoDestaque(
            {
              icon: Bell,
              title: "Notificações em Tempo Real",
              desc: "Professores e alunos recebem cada mudança no celular, na hora.",
              demo: <DemoNotificacoes />,
              classe: "md:col-span-2",
            },
            0,
          )}
          {simples2.map(blocoSimples)}
          {simples3.map(blocoSimples)}
          {blocoDestaque(
            {
              icon: LayoutDashboard,
              title: "Dashboard Estratégico",
              desc: "Visão consolidada da operação de cada unidade.",
              demo: <DemoPainel />,
              classe: "md:col-span-2",
            },
            1,
          )}
        </div>
      </div>
    </section>
  );
}

// diferencial CPS (parte escura)
function CPSDifferential() {
  const items = [
    "Prioridade para professores indeterminados",
    "Sistema de pontuação docente",
    "Validação de deslocamento entre unidades",
    "Intervalo mínimo de 11 horas",
    "Limite diário de aulas",
    "Compatibilidade com ETEC e FATEC",
    "Configuração de regras institucionais",
  ];
  return (
    <section id="cps" className="relative overflow-hidden py-28 bg-dark-section">
      <div className="relative mx-auto max-w-7xl px-6">
        <SectionEyebrow
          eyebrow="Diferencial CPS"
          title="Desenvolvido para a realidade do Centro Paula Souza"
          description="Cada regra, prioridade e restrição institucional já vem modelada no produto."
          light
        />
        <div className="mt-14 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((t, i) => (
            <div
              key={t}
              className="reveal rounded-2xl border border-white/10 bg-white/[0.04] p-5"
              style={{ transitionDelay: `${i * 60}ms` }}
            >
              <div className="flex items-start gap-3">
                <IconeCheck escuro />
                <p className="text-sm font-medium text-white/90">{t}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// vista explodida: as telas se separam qnd rola
const CAMADAS_EXPLOSAO = [
  { img: shotProfessores, url: "didaskaros.app/professores", etapa: "1 · Disponibilidade", nome: "Professores informam a disponibilidade", z: "0px" },
  { img: shotGerarGrade, url: "didaskaros.app/gerar-grade", etapa: "2 · Geração", nome: "O motor monta a grade com as regras CPS", z: "150px" },
  { img: shotPainel, url: "didaskaros.app/painel", etapa: "3 · Acompanhamento", nome: "A coordenação acompanha tudo no painel", z: "300px" },
];
// ponto da rolagem (--f) em q as telas terminam de abrir, tem q bater com o --b do index.css
const EXPLOSAO_ABERTA = 0.74;

/*
 * qnd rola, a pilha isometrica separa e abre (no css, via --f). dps de aberta
 * vira um carrossel em anel: cada tela fica num angulo do anel e trocar de tela so
 * gira esse angulo, a q da a volta passa por tras das outras.
 */
function Explosao() {
  const ref = useRef<HTMLElement>(null);
  const [aberto, setAberto] = useState(false);
  // posicao do anel. nao volta pra 0..2 de proposito: crescendo sem limite o giro vai sempre pelo caminho mais curto
  const [giro, setGiro] = useState(1);
  const total = CAMADAS_EXPLOSAO.length;
  const ativa = ((giro % total) + total) % total;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setAberto(true);
      return;
    }
    let quadro = 0;
    const medir = () => {
      quadro = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const f = -r.top / Math.max(r.height - window.innerHeight, 1);
      setAberto(f >= EXPLOSAO_ABERTA);
    };
    const agendar = () => {
      if (!quadro) quadro = requestAnimationFrame(medir);
    };
    window.addEventListener("scroll", agendar, { passive: true });
    window.addEventListener("resize", agendar);
    medir();
    return () => {
      window.removeEventListener("scroll", agendar);
      window.removeEventListener("resize", agendar);
      cancelAnimationFrame(quadro);
    };
  }, []);

  function irPara(i: number) {
    const passo = (((i - giro) % total) + total) % total; // 0, 1 ou 2
    if (passo === 1) setGiro(giro + 1);
    else if (passo === total - 1) setGiro(giro - 1);
  }

  return (
    <section ref={ref} data-fixo className={`explosao relative h-[300vh] bg-background ${aberto ? "aberta" : ""}`}>
      {/* pt-24 desconta o menu fixo do topo, senao o titulo ficava escondido atras dele */}
      <div className="sticky top-0 flex h-svh flex-col items-center justify-center overflow-hidden px-6 pb-6 pt-24">
        <div className="explosao-titulo mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold text-brand">Por dentro da plataforma</p>
          <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Três telas, um só fluxo
          </h2>
          <p className="mt-3 text-base text-muted-foreground">Role para desmontar a plataforma camada por camada.</p>
        </div>

        {/* a largura tb depende da altura da tela, pra titulo, telas e botoes caberem juntos no notebook */}
        <div className="explosao-palco relative mt-6 aspect-[16/10] w-[min(78vw,720px,calc((100svh-400px)*1.6))] sm:mt-8">
          <div className="explosao-pilha absolute inset-0">
            {CAMADAS_EXPLOSAO.map((c, i) => {
              const centro = i === ativa;
              return (
                <div
                  key={c.url}
                  role={aberto && !centro ? "button" : undefined}
                  tabIndex={aberto && !centro ? 0 : -1}
                  aria-label={aberto && !centro ? `Mostrar: ${c.nome}` : undefined}
                  onClick={() => aberto && irPara(i)}
                  onKeyDown={(e) => {
                    if (aberto && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      irPara(i);
                    }
                  }}
                  className={`explosao-camada absolute inset-0 ${centro ? "centro" : ""}`}
                  style={{ "--z": c.z, "--ang": `${(i - giro) * (360 / total)}deg` } as React.CSSProperties}
                >
                  <JanelaApp src={c.img} alt={c.nome} url={c.url} />
                  <div className="explosao-veu pointer-events-none absolute inset-0 rounded-2xl" />
                  <span className="explosao-etapa pointer-events-none absolute -right-3 top-6 hidden rounded-lg bg-ink px-2.5 py-1 text-[11px] font-semibold text-white shadow-float sm:block">
                    {c.etapa}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* botoes do carrossel, so aparecem dps q as telas abrem */}
        <div className="explosao-controles mt-8 flex flex-col items-center gap-4 sm:mt-10" aria-hidden={!aberto}>
          <p key={ativa} className="explosao-nome text-center text-sm font-semibold text-ink sm:text-base">
            <span className="text-brand">{CAMADAS_EXPLOSAO[ativa].etapa}</span>
            <span className="mx-2 text-muted-foreground">·</span>
            {CAMADAS_EXPLOSAO[ativa].nome}
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setGiro(giro - 1)}
              tabIndex={aberto ? 0 : -1}
              aria-label="Tela anterior"
              className="grid h-10 w-10 place-items-center rounded-full border border-border bg-white text-ink shadow-sm transition-all hover:-translate-x-0.5 hover:border-brand/40 hover:text-brand"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2">
              {CAMADAS_EXPLOSAO.map((c, i) => (
                <button
                  key={c.url}
                  type="button"
                  onClick={() => irPara(i)}
                  tabIndex={aberto ? 0 : -1}
                  aria-label={`Ir para: ${c.nome}`}
                  aria-current={i === ativa}
                  className={`h-2 rounded-full transition-all duration-500 ${i === ativa ? "w-7 bg-ink" : "w-2 bg-ink/20 hover:bg-ink/40"
                    }`}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => setGiro(giro + 1)}
              tabIndex={aberto ? 0 : -1}
              aria-label="Próxima tela"
              className="grid h-10 w-10 place-items-center rounded-full border border-border bg-white text-ink shadow-sm transition-all hover:translate-x-0.5 hover:border-brand/40 hover:text-brand"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

      </div>
    </section>
  );
}

// mockups alternados
function Mockups() {
  const rows = [
    {
      eyebrow: "Visão Estratégica",
      title: "Dashboard Estratégico",
      desc: "Acompanhe indicadores de horários, ocupação docente e conflitos em uma única tela pensada para a coordenação.",
      img: shotPainel,
      url: "didaskaros.app/painel",
      reverse: false,
      itens: ["Totais de professores, turmas e salas", "Aulas de hoje das grades publicadas", "Carga semanal de cada professor"],
      etiquetas: (
        <Etiqueta className="-left-6 bottom-[14%] [--z:45px]">
          <LayoutDashboard className="h-3.5 w-3.5 text-ink" />
          Visão por unidade
        </Etiqueta>
      ),
    },
    {
      eyebrow: "Coleta Inteligente",
      title: "Disponibilidade Docente",
      desc: "Professores registram janelas e restrições em segundos; o sistema entende vínculos, deslocamentos e pontuação CPS.",
      img: shotProfessores,
      url: "didaskaros.app/professores",
      reverse: true,
      itens: ["Quadro de horários por turno", "Compromissos em outras unidades", "Pontuação CPS e tipo de contrato"],
      etiquetas: (
        <Etiqueta className="-left-6 top-[24%] [--z:65px]">
          <IconeCheck />
          Disponibilidade registrada
        </Etiqueta>
      ),
    },
    {
      eyebrow: "Motor Inteligente",
      title: "Gerador de Horários",
      desc: "A IA monta a grade do turno inteiro respeitando as regras institucionais, e um validador confere cada conflito.",
      img: shotGerarGrade,
      url: "didaskaros.app/gerar-grade",
      reverse: false,
      itens: ["Preferências da coordenação", "Validador de conflitos antes de publicar", "Ajuste da grade conversando com a IA"],
      etiquetas: (
        <Etiqueta className="-right-6 bottom-[22%] [--z:70px]">
          <ShieldCheck className="h-3.5 w-3.5 text-ink" />
          Regras CPS validadas
        </Etiqueta>
      ),
    },
    {
      eyebrow: "Aplicativo Mobile",
      title: "Central na palma da mão",
      desc: "Professores e alunos recebem o horário atualizado, notificações e avisos institucionais no celular.",
      img: "",
      url: "",
      reverse: true,
      portrait: true,
      itens: ["Grade publicada no celular", "Avisos da coordenação", "Para professores e alunos"],
      etiquetas: (
        // fica embaixo pra nao tampar o "Ola, professor" da tela do app
        <Etiqueta className="-left-16 bottom-[16%] [--z:80px]">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-ink/5 text-ink">
            <Bell className="h-3.5 w-3.5" />
          </span>
          <span className="flex flex-col leading-tight">
            Nova grade publicada
            <span className="text-[10px] font-medium text-muted-foreground">Didáskaros · agora</span>
          </span>
        </Etiqueta>
      ),
    },
  ];
  return (
    <section className="relative py-28 bg-muted/40">
      <div className="mx-auto max-w-7xl px-6">
        <SectionEyebrow
          eyebrow="Produto"
          title="Uma plataforma, todas as visões"
          description="Cada perfil vê o que precisa: a coordenação na web, professores e alunos no celular."
        />
        <div className="mt-20 space-y-28">
          {rows.map((r) => (
            <div
              key={r.title}
              className={`grid grid-cols-1 items-center gap-10 lg:grid-cols-2 ${r.reverse ? "lg:[&>div:first-child]:order-2" : ""
                }`}
            >
              <div className="reveal">
                <p className="text-sm font-semibold text-brand">{r.eyebrow}</p>
                <h3 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
                  {r.title}
                </h3>
                <p className="mt-4 text-base leading-relaxed text-muted-foreground">{r.desc}</p>
                <ul className="mt-6 space-y-2 text-sm text-ink">
                  {r.itens.map((t) => (
                    <li key={t} className="flex items-center gap-2">
                      <IconeCheck /> {t}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="reveal relative">
                {/* gira em 3D junto com a rolagem, o lado diz pra onde aponta */}
                <div data-rolagem className="rola-3d" style={{ "--lado": r.reverse ? 1 : -1 } as React.CSSProperties}>
                  {r.portrait ? (
                    <Inclinavel max={10} className="mx-auto max-w-[290px]">
                      <Celular>
                        <TelaAppCelular />
                      </Celular>
                      {r.etiquetas}
                    </Inclinavel>
                  ) : (
                    <Inclinavel max={7}>
                      <JanelaApp src={r.img} alt={r.title} url={r.url} />
                      {r.etiquetas}
                    </Inclinavel>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// publico-alvo
function Audiences() {
  const items = [
    { icon: GraduationCap, role: "Professor", desc: "Informe disponibilidade, acompanhe sua grade e receba avisos." },
    { icon: Settings2, role: "Coordenador", desc: "Gere, valide e publique horários institucionais em minutos." },
    { icon: UserCheck, role: "Aluno", desc: "Acesse o horário oficial, mudanças e notificações em tempo real." },
  ];
  return (
    <section className="relative py-28 bg-muted/40">
      <div className="mx-auto max-w-7xl px-6">
        <SectionEyebrow
          eyebrow="Público-alvo"
          title="Uma experiência para cada perfil"
        />
        <div className="mx-auto mt-14 grid max-w-5xl grid-cols-1 gap-5 sm:grid-cols-3">
          {items.map(({ icon: Icon, role, desc }, i) => (
            <div
              key={role}
              className="reveal cartao group rounded-2xl border border-border bg-white p-6 text-center"
              style={{ transitionDelay: `${i * 70}ms` }}
            >
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-ink/5 text-ink">
                <Icon className="h-7 w-7" />
              </div>
              <h3 className="mt-5 font-display text-lg font-bold text-ink">{role}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// faq
function FAQ() {
  const faqs = [
    {
      q: "O Didaskaros é compatível com as regras do Centro Paula Souza?",
      a: "Sim. O motor foi desenhado a partir das diretrizes do CPS: pontuação docente, intervalo mínimo de 11h, prioridade para indeterminados, vínculo único e restrições de jornada são aplicados automaticamente em cada geração.",
    },
    {
      q: "Quanto tempo leva para gerar uma grade completa?",
      a: "De minutos a poucos segundos por unidade, dependendo do volume. Uma ETEC de porte médio sai com a grade validada em menos de 30 segundos após o fechamento das disponibilidades.",
    },
    {
      q: "Funciona tanto em ETECs quanto em FATECs?",
      a: "Sim. As particularidades de cada modalidade (turnos, regime docente e calendário acadêmico) são tratadas em perfis institucionais separados na mesma plataforma.",
    },
    {
      q: "Os professores precisam instalar algo?",
      a: "Não. O painel web é responsivo e há aplicativo mobile (iOS e Android) para registrar disponibilidade, ver a grade publicada e receber notificações.",
    },
    {
      q: "Como o sistema evita conflitos de horário?",
      a: "O validador roda em tempo real: sobreposição de sala, professor em dois locais, choque com restrições contratuais e quebra de intervalo são bloqueados antes da publicação.",
    },
    {
      q: "Quem pode acessar e o que cada perfil enxerga?",
      a: "A coordenação acessa a plataforma web e enxerga a operação completa. Professores e alunos usam o aplicativo e recebem apenas a grade pertinente e os avisos relevantes.",
    },
  ];
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section id="faq" className="relative overflow-hidden py-28">
      <div className="mx-auto max-w-4xl px-6">
        <SectionEyebrow
          eyebrow="Perguntas frequentes"
          title="Tudo o que você precisa saber"
          description="Respostas rápidas para as dúvidas mais comuns de coordenação, professores e equipes acadêmicas."
        />

        <div className="mt-14 space-y-3">
          {faqs.map((f, i) => {
            const isOpen = open === i;
            return (
              <div
                key={f.q}
                className="reveal group relative overflow-hidden rounded-2xl border border-border bg-white transition-colors duration-300 hover:border-ink/20"
                style={{ transitionDelay: `${i * 60}ms` }}
              >
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="flex w-full items-center gap-4 px-6 py-5 text-left"
                  aria-expanded={isOpen}
                >
                  <span
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors duration-300 ${isOpen
                      ? "bg-ink text-white"
                      : "bg-ink/5 text-ink"
                      }`}
                  >
                    <HelpCircle className="h-5 w-5" />
                  </span>
                  <span className="flex-1 font-display text-base font-bold text-ink sm:text-lg">
                    {f.q}
                  </span>
                  <span
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border text-muted-foreground transition-transform duration-300 ${isOpen ? "rotate-45 border-ink/30 text-ink" : ""
                      }`}
                  >
                    <Plus className="h-4 w-4" />
                  </span>
                </button>
                <div
                  className="grid transition-[grid-template-rows] duration-500 ease-out"
                  style={{ gridTemplateRows: isOpen ? "1fr" : "0fr" }}
                >
                  <div className="overflow-hidden">
                    <p className="pb-6 pl-20 pr-6 text-sm leading-relaxed text-muted-foreground sm:text-base">
                      {f.a}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="reveal mt-10 flex flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-muted/60 px-6 py-8 text-center sm:flex-row sm:text-left">
          <div className="flex-1">
            <h3 className="font-display text-lg font-bold text-ink">Ficou alguma dúvida?</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Fale com a equipe do Didáskaros.
            </p>
          </div>
          <a
            href="#cta"
            className="inline-flex items-center gap-2 rounded-xl bg-ink px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand"
          >
            Falar com a equipe
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </div>
    </section>
  );
}

// cta final
function FinalCTA() {
  return (
    <section id="cta" className="relative overflow-hidden py-28">
      <div className="mx-auto max-w-6xl px-6">
        <div className="reveal relative overflow-hidden rounded-3xl bg-dark-section p-10 text-center sm:p-16">
          <div className="relative">
            <p className="text-sm font-semibold text-white/60">Centro Paula Souza</p>
            <h2 className="mx-auto mt-4 max-w-3xl font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
              Transformando a gestão acadêmica do Centro Paula Souza
            </h2>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-white/70 sm:text-lg">
              Cadastre a sua unidade e veja como ETECs e FATECs podem montar a grade com menos
              retrabalho e sem conflito de horário.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/cadastro"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-ink transition-colors hover:bg-blue-50"
              >
                Cadastrar
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#funcionalidades"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                Conhecer a plataforma
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// footer
function Footer() {
  return (
    <footer className="border-t border-border bg-white">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-6 py-16 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <a href="#top" className="logo-landing inline-flex" aria-label="Didáskaros, voltar ao início">
            <Logo cor="#0F172A" className="w-40" />
          </a>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Gestão de horários para as ETECs e FATECs do Centro Paula Souza.
          </p>
          <div className="mt-5 flex items-center gap-2">
            {[Github, Linkedin, Twitter, Mail].map((Icon, i) => (
              <a
                key={i}
                href="#"
                className="grid h-9 w-9 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-ink"
              >
                <Icon className="h-4 w-4" />
              </a>
            ))}
          </div>
        </div>

        <FooterCol
          title="Plataforma"
          links={["Funcionalidades", "Diferencial CPS", "Mobile"]}
        />
        <FooterCol
          title="Institucional"
          links={["Centro Paula Souza", "ETEC", "FATEC", "TCC 2026"]}
        />
        <FooterCol
          title="Contato"
          links={[["Cadastrar", "/cadastro"], "Suporte", "Equipe", "Imprensa"]}
        />
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-6 py-6 text-xs text-muted-foreground sm:flex-row">
          <p>© 2026 Didáskaros. Projeto acadêmico, TCC 2026.</p>
          <p className="flex items-center gap-2">
            <Shield className="h-3.5 w-3.5" /> Compatível com diretrizes do Centro Paula Souza.
          </p>
        </div>
      </div>
    </footer>
  );
}

// link pode ser so o texto (fica "#") ou [texto, rota]
function FooterCol({ title, links }: { title: string; links: (string | [string, string])[] }) {
  const classe = "text-sm text-muted-foreground transition-colors hover:text-ink";
  return (
    <div>
      <h4 className="font-display text-sm font-bold text-ink">{title}</h4>
      <ul className="mt-4 space-y-2">
        {links.map((l) =>
          typeof l === "string" ? (
            <li key={l}><a href="#" className={classe}>{l}</a></li>
          ) : (
            <li key={l[0]}><Link to={l[1]} className={classe}>{l[0]}</Link></li>
          ),
        )}
      </ul>
    </div>
  );
}

// botao de voltar pro topo
function VoltarAoTopo() {
  const [visivel, setVisivel] = useState(false);
  useEffect(() => {
    const onScroll = () => setVisivel(window.scrollY > 700);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label="Voltar ao topo"
      className={`voltar-topo group fixed bottom-6 right-6 z-50 grid h-12 w-12 place-items-center rounded-2xl bg-ink text-white shadow-float transition-colors hover:bg-brand ${visivel ? "" : "oculto"
        }`}
    >
      <ArrowUp className="h-5 w-5 transition-transform duration-300 group-hover:-translate-y-0.5" />
    </button>
  );
}

// pagina
export default function Landing() {
  useReveal();
  useEfeitosLanding();
  useEffect(() => {
    const anterior = document.title;
    document.title = "Didáskaros · Grade horária para ETECs e FATECs";
    return () => {
      document.title = anterior;
    };
  }, []);

  return (
    <div className="landing min-h-screen bg-background text-ink antialiased">
      <Header />
      <main>
        <Hero />
        <Problems />
        <Solution />
        <Features />
        <CPSDifferential />
        <Explosao />
        <Mockups />
        <Audiences />
        <FAQ />
        <FinalCTA />
      </main>
      <Footer />
      <VoltarAoTopo />
    </div>
  );
}
