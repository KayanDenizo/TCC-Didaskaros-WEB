import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link, Navigate, useLocation, useSearchParams } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Mail } from "lucide-react";
import { api } from "../api/client";
import type { Usuario } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Loading, Spinner } from "../components/ui";
import {
  avisoDoErro, botaoAcesso, CaixaAviso, campoClasse, cartaoAcesso, rotuloClasse, TelaAcesso, type Aviso,
} from "../components/TelaAcesso";
import { destinoDepoisDoLogin, validarLogin, type ErrosLogin } from "./login-validacao";

// conta criada pelo npm run db:setup. so aparece rodando em modo dev (npm run dev)
const CONTA_DEMO = { nome: "Maria Costa", email: "maria.costa@etec.sp.gov.br", senha: "didaskaros123" };

// o q a tela de recuperar senha manda qnd volta pro login
type EstadoLogin = { de?: unknown; email?: unknown; senhaAlterada?: unknown } | null;

export default function Login() {
  const { usuario, carregando, entrar } = useAuth();
  const location = useLocation();
  const [params] = useSearchParams();
  const estado = location.state as EstadoLogin;
  const destino = destinoDepoisDoLogin(estado?.de);

  const [email, setEmail] = useState(() => (typeof estado?.email === "string" ? estado.email : ""));
  const [senha, setSenha] = useState("");
  const [lembrar, setLembrar] = useState(false);
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [erros, setErros] = useState<ErrosLogin>({});
  const [aviso, setAviso] = useState<Aviso | null>(() => {
    if (estado?.senhaAlterada) return { tom: "sucesso", texto: "Senha alterada. Entre com a senha nova." };
    if (params.get("sessao") === "expirada") return { tom: "info", texto: "Sua sessão expirou. Entre de novo para continuar de onde parou." };
    return null;
  });
  const [enviando, setEnviando] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const senhaRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = "Entrar · Didáskaros";
    return () => { document.title = "Didáskaros"; };
  }, []);

  if (carregando) return <Loading />;
  // ja logado (ou acabou de entrar): segue pra pagina q queria abrir
  if (usuario) return <Navigate to={destino} replace />;

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    const e = validarLogin(email, senha);
    setErros(e);
    if (e.email) return emailRef.current?.focus();
    if (e.senha) return senhaRef.current?.focus();

    setEnviando(true);
    setAviso(null);
    try {
      const { data } = await api.post<{ token: string; usuario: Usuario }>("/auth/login", {
        email: email.trim(), senha, manterConectado: lembrar,
      });
      entrar(data.token, data.usuario, lembrar);
    } catch (err) {
      setAviso(avisoDoErro(err));
      // volta pra senha ja selecionada, pra digitar de novo por cima
      senhaRef.current?.focus();
      senhaRef.current?.select();
    } finally {
      setEnviando(false);
    }
  }

  function verCapsLock(ev: KeyboardEvent<HTMLInputElement>) {
    setCapsLock(ev.getModifierState("CapsLock"));
  }

  function preencherDemo() {
    setEmail(CONTA_DEMO.email);
    setSenha(CONTA_DEMO.senha);
    setErros({});
    setAviso(null);
  }

  return (
    <TelaAcesso>
      <div className={cartaoAcesso}>
        <h1 className="text-[25px] font-bold tracking-[-0.02em]">Entrar no Didáskaros</h1>
        <p className="mt-1.5 text-[14px] leading-relaxed text-slate-500">
          Use o e-mail institucional e a senha da sua conta de coordenação.
        </p>

        {aviso && <CaixaAviso aviso={aviso} />}

        <form onSubmit={enviar} noValidate className="mt-6">
          <div>
            <div className="relative">
              <input ref={emailRef} id="login-email" type="email" inputMode="email" autoComplete="username" placeholder=" "
                value={email} onChange={(ev) => { setEmail(ev.target.value); setErros((e) => ({ ...e, email: undefined })); }}
                aria-invalid={!!erros.email} aria-describedby={erros.email ? "login-email-erro" : undefined}
                className={campoClasse(erros.email)} />
              <label htmlFor="login-email" className={rotuloClasse}>E-mail institucional</label>
              <Mail aria-hidden className="pointer-events-none absolute right-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" strokeWidth={1.75} />
            </div>
            {erros.email && <p id="login-email-erro" className="mt-1.5 text-[12.5px] text-red-600">{erros.email}</p>}
          </div>

          <div className="mt-4">
            <div className="relative">
              {/* voltou da troca de senha com o e-mail ja preenchido: o foco ja vai pra senha */}
              <input ref={senhaRef} id="login-senha" type={mostrarSenha ? "text" : "password"} autoComplete="current-password" placeholder=" "
                autoFocus={!!estado?.senhaAlterada}
                value={senha} onChange={(ev) => { setSenha(ev.target.value); setErros((e) => ({ ...e, senha: undefined })); }}
                onKeyDown={verCapsLock} onKeyUp={verCapsLock} onBlur={() => setCapsLock(false)}
                aria-invalid={!!erros.senha}
                aria-describedby={[erros.senha && "login-senha-erro", capsLock && "login-caps"].filter(Boolean).join(" ") || undefined}
                className={campoClasse(erros.senha)} />
              <label htmlFor="login-senha" className={rotuloClasse}>Senha</label>
              <button type="button" onClick={() => setMostrarSenha((m) => !m)}
                aria-label={mostrarSenha ? "Ocultar senha" : "Mostrar senha"} aria-pressed={mostrarSenha}
                className="absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700">
                {mostrarSenha ? <EyeOff className="h-[18px] w-[18px]" strokeWidth={1.75} /> : <Eye className="h-[18px] w-[18px]" strokeWidth={1.75} />}
              </button>
            </div>
            {erros.senha && <p id="login-senha-erro" className="mt-1.5 text-[12.5px] text-red-600">{erros.senha}</p>}
            {capsLock && <p id="login-caps" className="mt-1.5 text-[12.5px] text-amber-700">O Caps Lock está ligado.</p>}
          </div>

          <div className="mt-4 flex items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer select-none items-center gap-2.5 text-[13.5px] text-slate-600">
              <input type="checkbox" checked={lembrar} onChange={(ev) => setLembrar(ev.target.checked)}
                className="h-4 w-4 cursor-pointer rounded accent-[#1E4DA1]" />
              Lembrar acesso
            </label>
            <Link to="/recuperar-senha" state={{ email: email.trim() }}
              className="-my-1 rounded px-1 py-1 text-[13.5px] font-medium text-[#2563EB] underline-offset-2 hover:text-[#1E4DA1] hover:underline">
              Esqueci minha senha
            </Link>
          </div>

          <button type="submit" disabled={enviando} className={`${botaoAcesso} mt-6`}>
            {enviando ? <><Spinner /> Entrando…</> : <>Entrar <ArrowRight aria-hidden className="h-[18px] w-[18px] transition-transform group-hover:translate-x-0.5" /></>}
          </button>
        </form>

        {import.meta.env.DEV && (
          <button type="button" onClick={preencherDemo}
            className="mt-6 block w-full rounded-xl border border-dashed border-[#C8D3EC] bg-[#F7F9FE] px-4 py-3 text-left transition-colors hover:border-[#9FB2DD] hover:bg-white">
            <span className="block text-[12.5px] font-semibold text-[#1E4DA1]">Usar a conta de demonstração ({CONTA_DEMO.nome})</span>
            <span className="mt-0.5 block truncate font-mono text-[11.5px] text-slate-500">{CONTA_DEMO.email} · {CONTA_DEMO.senha}</span>
          </button>
        )}

        <p className="mt-6 border-t border-slate-100 pt-5 text-center text-[13.5px] text-slate-600">
          Primeiro acesso?{" "}
          <Link to="/cadastro" className="font-semibold text-[#1E4DA1] underline-offset-2 hover:underline">Cadastrar coordenador</Link>
        </p>
      </div>

      <p className="mt-5 max-w-[440px] text-center text-[12.5px] text-slate-500">
        Professores e alunos usam o aplicativo Didáskaros no celular.
      </p>
    </TelaAcesso>
  );
}
