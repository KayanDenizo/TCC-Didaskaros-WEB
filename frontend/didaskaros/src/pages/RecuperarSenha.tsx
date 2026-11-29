import { Fragment, useEffect, useRef, useState, type FormEvent, type Ref } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Check, Eye, EyeOff, Mail } from "lucide-react";
import { api, campoDoErro, mensagemErro } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Loading, Spinner } from "../components/ui";
import {
  avisoDoErro, botaoAcesso, CaixaAviso, campoClasse, cartaoAcesso, rotuloClasse, TelaAcesso, type Aviso,
} from "../components/TelaAcesso";
import { calcStrength, FORCA_SENHA } from "../lib/masks";
import { erroEmail } from "./login-validacao";
import {
  digitosDoCodigo, erroCodigo, mascararEmail, relogio, validarNovaSenha, type ErrosNovaSenha,
} from "./recuperar-senha-validacao";

// 1. e-mail -> 2. codigo q chegou no e-mail -> 3. senha nova -> pronto
type Etapa = "email" | "codigo" | "senha" | "pronto";
const PASSO = { email: 1, codigo: 2, senha: 3 } as const;

const tituloClasse = "text-[25px] font-bold tracking-[-0.02em]";
const subtituloClasse = "mt-1.5 text-[14px] leading-relaxed text-slate-500";
const linkClasse = "rounded font-medium text-[#1E4DA1] underline underline-offset-[3px] hover:text-[#163674]";

export default function RecuperarSenha() {
  const { usuario, carregando } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const emailDoLogin = (location.state as { email?: unknown } | null)?.email;

  const [etapa, setEtapa] = useState<Etapa>("email");
  const [email, setEmail] = useState(typeof emailDoLogin === "string" ? emailDoLogin : "");
  // e-mail pro qual o codigo foi pedido. a etapa 2 usa esse, nao o q ta no campo
  const [emailEnviado, setEmailEnviado] = useState("");
  const [codigo, setCodigo] = useState("");
  // token de troca q a api devolve dps do codigo certo. so fica na memoria da tela
  const [token, setToken] = useState("");
  const [senha, setSenha] = useState("");
  const [repetir, setRepetir] = useState("");
  const [validadeMin, setValidadeMin] = useState(15);
  const [reenviarEm, setReenviarEm] = useState(0);
  const [erro, setErro] = useState<string>();
  const [errosSenha, setErrosSenha] = useState<ErrosNovaSenha>({});
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [tokenVenceu, setTokenVenceu] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const campoRef = useRef<HTMLInputElement>(null);
  const repetirRef = useRef<HTMLInputElement>(null);
  const botaoFimRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    document.title = "Recuperar senha · Didáskaros";
    return () => { document.title = "Didáskaros"; };
  }, []);

  // cada etapa nova ja comeca com o foco no campo dela (quem usa teclado ou leitor de tela nao se perde)
  useEffect(() => {
    if (etapa === "pronto") botaoFimRef.current?.focus();
    else campoRef.current?.focus();
  }, [etapa]);

  // contagem pra poder pedir outro codigo
  useEffect(() => {
    if (reenviarEm <= 0) return;
    const t = setTimeout(() => setReenviarEm((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [reenviarEm]);

  if (carregando) return <Loading />;
  if (usuario) return <Navigate to="/painel" replace />;

  function irPara(nova: Etapa) {
    setEtapa(nova);
    setErro(undefined);
    setAviso(null);
    setTokenVenceu(false);
  }

  async function pedirCodigo(reenvio = false) {
    const destino = reenvio ? emailEnviado : email.trim().toLowerCase();
    const e = erroEmail(destino);
    if (e) {
      setErro(e);
      campoRef.current?.focus();
      return;
    }
    // voltou pro passo 1 e mandou o mesmo e-mail: o codigo de antes ainda vale, so segue
    if (!reenvio && destino === emailEnviado && reenviarEm > 0) return irPara("codigo");

    setEnviando(true);
    setErro(undefined);
    setAviso(null);
    try {
      const { data } = await api.post<{ expiraEmMinutos: number; reenviarEmSegundos: number }>("/auth/recuperar-senha", { email: destino });
      setEmailEnviado(destino);
      setValidadeMin(data.expiraEmMinutos);
      setReenviarEm(data.reenviarEmSegundos);
      setCodigo("");
      if (reenvio) {
        setAviso({ tom: "info", texto: "Mandamos um código novo. O anterior não vale mais." });
        campoRef.current?.focus();
      } else irPara("codigo");
    } catch (err) {
      setAviso(avisoDoErro(err));
    } finally {
      setEnviando(false);
    }
  }

  async function conferirCodigo(valor: string) {
    const e = erroCodigo(valor);
    if (e) {
      setErro(e);
      campoRef.current?.focus();
      return;
    }
    setEnviando(true);
    setErro(undefined);
    setAviso(null);
    try {
      const { data } = await api.post<{ token: string }>("/auth/recuperar-senha/codigo", { email: emailEnviado, codigo: valor });
      setToken(data.token);
      irPara("senha");
    } catch (err) {
      // codigo errado: limpa as caixinhas pra digitar de novo
      if (campoDoErro(err) === "codigo") {
        setErro(mensagemErro(err));
        setCodigo("");
      } else setAviso(avisoDoErro(err));
      setTimeout(() => campoRef.current?.focus());
    } finally {
      setEnviando(false);
    }
  }

  async function salvarSenha(ev: FormEvent) {
    ev.preventDefault();
    const e = validarNovaSenha(senha, repetir);
    setErrosSenha(e);
    if (e.senha) return campoRef.current?.focus();
    if (e.repetir) return repetirRef.current?.focus();

    setEnviando(true);
    setAviso(null);
    try {
      await api.post("/auth/recuperar-senha/nova-senha", { token, senha });
      setToken("");
      setSenha("");
      setRepetir("");
      irPara("pronto");
    } catch (err) {
      if (campoDoErro(err) === "senha") {
        setErrosSenha({ senha: mensagemErro(err) });
        campoRef.current?.focus();
      } else {
        setAviso(avisoDoErro(err));
        setTokenVenceu(axios.isAxiosError(err) && err.response?.status === 400);
      }
    } finally {
      setEnviando(false);
    }
  }

  function recomecar() {
    setCodigo("");
    setToken("");
    setSenha("");
    setRepetir("");
    setErrosSenha({});
    irPara("email");
  }

  const forca = senha ? calcStrength(senha) : 0;
  const senhasIguais = !!repetir && repetir === senha;

  return (
    <TelaAcesso>
      {etapa !== "pronto" && (
        <div className="mb-4 w-full max-w-[440px]">
          <Link to="/login" state={{ email: email.trim() }}
            className="inline-flex items-center gap-1.5 rounded py-1 text-[13.5px] font-medium text-slate-600 transition-colors hover:text-[#1E4DA1]">
            <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={2} />
            Voltar para o login
          </Link>
        </div>
      )}

      {/* a key refaz a animacao de entrada a cada etapa */}
      <div key={etapa} className={cartaoAcesso}>
        {etapa !== "pronto" && <p className="mb-2 text-[13px] font-medium text-slate-500">Passo {PASSO[etapa]} de 3</p>}

        {etapa === "email" && (
          <>
            <h1 className={tituloClasse}>Redefinir senha</h1>
            <p className={subtituloClasse}>
              Digite o e-mail institucional que você usa para entrar. Vamos mandar um código de 6 dígitos para ele.
            </p>
            {aviso && <CaixaAviso aviso={aviso} />}

            <form onSubmit={(ev) => { ev.preventDefault(); pedirCodigo(); }} noValidate className="mt-6">
              <div className="relative">
                <input ref={campoRef} id="rec-email" type="email" inputMode="email" autoComplete="username" placeholder=" "
                  value={email} onChange={(ev) => { setEmail(ev.target.value); setErro(undefined); }}
                  aria-invalid={!!erro} aria-describedby={erro ? "rec-email-erro" : "rec-email-dica"}
                  className={campoClasse(erro)} />
                <label htmlFor="rec-email" className={rotuloClasse}>E-mail institucional</label>
                <Mail aria-hidden className="pointer-events-none absolute right-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" strokeWidth={1.75} />
              </div>
              {erro
                ? <p id="rec-email-erro" className="mt-1.5 text-[12.5px] text-red-600">{erro}</p>
                : <p id="rec-email-dica" className="mt-1.5 text-[12.5px] text-slate-500">Se você cadastrou um e-mail pessoal, ele também recebe o código.</p>}

              <button type="submit" disabled={enviando} className={`${botaoAcesso} mt-6`}>
                {enviando ? <><Spinner /> Enviando…</> : "Enviar código"}
              </button>
            </form>

            <p className="mt-6 border-t border-slate-100 pt-5 text-[13.5px] leading-relaxed text-slate-600">
              Não tem mais acesso a esse e-mail? Procure a secretaria da sua unidade.
            </p>
          </>
        )}

        {etapa === "codigo" && (
          <>
            <h1 className={tituloClasse}>Confira seu e-mail</h1>
            <p className={subtituloClasse}>
              Se <b className="font-semibold text-[#0B1F4B]">{mascararEmail(emailEnviado)}</b> tiver conta no Didáskaros,
              o código chega lá em instantes. Ele vale por {validadeMin} minutos.
            </p>
            {aviso && <CaixaAviso aviso={aviso} />}

            <form onSubmit={(ev) => { ev.preventDefault(); conferirCodigo(codigo); }} noValidate className="mt-6">
              <label htmlFor="rec-codigo" className="mb-2 block text-[13.5px] font-medium">Código de verificação</label>
              <CampoCodigo id="rec-codigo" ref={campoRef} valor={codigo} erro={erro} ocupado={enviando}
                onChange={(v) => {
                  setCodigo(v);
                  setErro(undefined);
                  // chegou no 6º digito (ou colou o codigo inteiro): ja confere
                  if (v.length === 6 && v !== codigo) conferirCodigo(v);
                }} />
              {erro && <p id="rec-codigo-erro" className="mt-2 text-[12.5px] text-red-600">{erro}</p>}

              <button type="submit" disabled={enviando} className={`${botaoAcesso} mt-6`}>
                {enviando ? <><Spinner /> Conferindo…</> : "Continuar"}
              </button>
            </form>

            <div className="mt-6 border-t border-slate-100 pt-5 text-[13.5px] leading-relaxed text-slate-600">
              <p>
                Não chegou? Veja na caixa de spam ou{" "}
                {reenviarEm > 0
                  ? <>peça outro código em <span className="font-medium tabular-nums text-slate-700">{relogio(reenviarEm)}</span>.</>
                  : <><button type="button" onClick={() => pedirCodigo(true)} disabled={enviando} className={linkClasse}>peça outro código</button>.</>}
              </p>
              <button type="button" onClick={() => irPara("email")} className={`${linkClasse} mt-2`}>Usar outro e-mail</button>
            </div>
          </>
        )}

        {etapa === "senha" && (
          <>
            <h1 className={tituloClasse}>Crie uma nova senha</h1>
            <p className={subtituloClasse}>Ela precisa ter pelo menos 8 caracteres.</p>
            {aviso && (
              <CaixaAviso aviso={aviso}>
                {tokenVenceu && <button type="button" onClick={recomecar} className="mt-1 font-semibold underline underline-offset-2">Pedir outro código</button>}
              </CaixaAviso>
            )}

            <form onSubmit={salvarSenha} noValidate className="mt-6">
              {/* o gerenciador de senhas do navegador usa isso pra saber de qual conta e a senha nova */}
              <input type="email" autoComplete="username" value={emailEnviado} readOnly hidden />

              <CampoSenha id="rec-senha" rotulo="Nova senha" ref={campoRef} valor={senha} erro={errosSenha.senha}
                onChange={(v) => { setSenha(v); setErrosSenha((e) => ({ ...e, senha: undefined })); }} />
              {senha && (
                <div className="mt-2" aria-live="polite">
                  <div className="flex gap-1" aria-hidden>
                    {[1, 2, 3, 4].map((n) => <span key={n} className={`h-1 flex-1 rounded-full ${n <= forca ? FORCA_SENHA[forca].cor : "bg-slate-200"}`} />)}
                  </div>
                  <p className="mt-1.5 text-[12.5px] text-slate-500">Força da senha: {FORCA_SENHA[forca].label}</p>
                </div>
              )}

              <div className="mt-4">
                <CampoSenha id="rec-repetir" rotulo="Repita a nova senha" ref={repetirRef} valor={repetir} erro={errosSenha.repetir}
                  onChange={(v) => { setRepetir(v); setErrosSenha((e) => ({ ...e, repetir: undefined })); }} />
                {senhasIguais && !errosSenha.repetir && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-emerald-700">
                    <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={2.6} /> As senhas são iguais
                  </p>
                )}
              </div>

              <button type="submit" disabled={enviando} className={`${botaoAcesso} mt-6`}>
                {enviando ? <><Spinner /> Salvando…</> : "Salvar nova senha"}
              </button>
            </form>
          </>
        )}

        {etapa === "pronto" && (
          <>
            <div className="mb-5 grid h-11 w-11 place-items-center rounded-full bg-emerald-50">
              <Check aria-hidden className="h-5 w-5 text-emerald-600" strokeWidth={2.6} />
            </div>
            <h1 className={tituloClasse}>Senha alterada</h1>
            <p className={subtituloClasse}>
              Pronto. A partir de agora, entre com a senha nova. Se a conta estava aberta em outro computador, lá também vai pedir para entrar de novo.
            </p>
            <button ref={botaoFimRef} type="button" className={`${botaoAcesso} mt-7`}
              onClick={() => navigate("/login", { state: { email: emailEnviado, senhaAlterada: true } })}>
              Ir para o login
            </button>
          </>
        )}
      </div>
    </TelaAcesso>
  );
}

/**
 * as 6 caixinhas do codigo. por baixo e um input so (invisivel, por cima das caixas):
 * colar, apagar e o preenchimento automatico do celular funcionam sem precisar de 6 campos
 */
function CampoCodigo({ id, ref, valor, erro, ocupado, onChange }: {
  id: string; ref: Ref<HTMLInputElement>; valor: string; erro?: string; ocupado: boolean; onChange: (v: string) => void;
}) {
  const [foco, setFoco] = useState(false);
  const atual = Math.min(valor.length, 5);

  return (
    <div className="relative">
      <input ref={ref} id={id} value={valor} readOnly={ocupado}
        type="text" inputMode="numeric" autoComplete="one-time-code" spellCheck={false}
        onChange={(ev) => onChange(digitosDoCodigo(ev.target.value))}
        onFocus={() => setFoco(true)} onBlur={() => setFoco(false)}
        aria-invalid={!!erro} aria-describedby={erro ? `${id}-erro` : undefined}
        className="absolute inset-0 z-10 h-full w-full cursor-text text-base opacity-0" />
      <div aria-hidden className="flex items-center gap-2">
        {Array.from({ length: 6 }, (_, i) => {
          const ativo = foco && i === atual;
          return (
            <Fragment key={i}>
              {i === 3 && <span className="mx-0.5 h-0.5 w-3 shrink-0 rounded-full bg-slate-400" />}
              <span className={`grid h-14 min-w-0 flex-1 place-items-center rounded-xl border bg-white text-[22px] font-semibold tabular-nums transition-[border-color,box-shadow] duration-150
                ${ativo ? "border-[#2563EB] ring-4 ring-[#2563EB]/10" : erro ? "border-red-400" : "border-[#D6DEEF]"}`}>
                {valor[i] ?? (ativo && !ocupado ? <span className="h-6 w-0.5 rounded-full bg-[#2563EB]" /> : null)}
              </span>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

/** campo de senha com o rotulo dentro e o olho pra mostrar, igual ao do login */
function CampoSenha({ id, rotulo, ref, valor, erro, onChange }: {
  id: string; rotulo: string; ref: Ref<HTMLInputElement>; valor: string; erro?: string; onChange: (v: string) => void;
}) {
  const [mostrar, setMostrar] = useState(false);
  return (
    <>
      <div className="relative">
        <input ref={ref} id={id} type={mostrar ? "text" : "password"} autoComplete="new-password" placeholder=" " maxLength={72}
          value={valor} onChange={(ev) => onChange(ev.target.value)}
          aria-invalid={!!erro} aria-describedby={erro ? `${id}-erro` : undefined}
          className={campoClasse(erro)} />
        <label htmlFor={id} className={rotuloClasse}>{rotulo}</label>
        <button type="button" onClick={() => setMostrar((m) => !m)}
          aria-label={mostrar ? "Ocultar senha" : "Mostrar senha"} aria-pressed={mostrar} aria-controls={id}
          className="absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700">
          {mostrar ? <EyeOff className="h-[18px] w-[18px]" strokeWidth={1.75} /> : <Eye className="h-[18px] w-[18px]" strokeWidth={1.75} />}
        </button>
      </div>
      {erro && <p id={`${id}-erro`} className="mt-1.5 text-[12.5px] text-red-600">{erro}</p>}
    </>
  );
}
