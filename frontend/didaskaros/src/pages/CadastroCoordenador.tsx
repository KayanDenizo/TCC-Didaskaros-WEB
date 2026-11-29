import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CircleCheck } from "lucide-react";
import { api, campoDoErro, mensagemErro } from "../api/client";
import type { Usuario } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Chips, Field, Input, PasswordInput, SectionTitle, Select, TextArea } from "../components/form";
import { Logo } from "../components/Logo";
import { Alert, Button, Loading, LinkButton } from "../components/ui";
import { calcStrength, FORCA_SENHA as FORCA, maskCPF, maskPhone, maskRF } from "../lib/masks";
import { CATEGORIAS, CURSOS, INITIAL, NIVEIS_ACESSO, TIPOS_INST, TURNOS, type FormCadastro } from "./cadastro-data";
import { validar, type Erros } from "./cadastro-validacao";

function Secao({ step, title, desc, children }: { step: number; title: string; desc: string; children: ReactNode }) {
  return (
    <section className="mb-5 rounded-2xl border border-slate-200/80 bg-white p-7 shadow-[0_1px_2px_rgba(15,36,86,0.04)]">
      <SectionTitle step={step} title={title} desc={desc} />
      <div className="grid grid-cols-2 gap-x-4 gap-y-5">{children}</div>
    </section>
  );
}

/** quem ja esta logado cadastra um colega na propria unidade: os dados da escola vem preenchidos */
function formInicial(usuario: Usuario | null): FormCadastro {
  if (!usuario?.escola) return INITIAL;
  return { ...INITIAL, tipoInstituicao: usuario.escola.tipo, unidade: usuario.escola.nome, municipio: usuario.escola.municipio };
}

export default function CadastroCoordenador() {
  const { usuario, carregando, entrar } = useAuth();
  if (carregando) return <Loading />;
  // a key recria o formulario se a pessoa entrar ou sair com a pagina aberta
  return <Formulario key={usuario?.id ?? "visitante"} usuario={usuario} entrar={entrar} />;
}

function Formulario({ usuario, entrar }: { usuario: Usuario | null; entrar: ReturnType<typeof useAuth>["entrar"] }) {
  const logado = !!usuario;
  const unidadeTravada = !!usuario?.escola;
  const [form, setForm] = useState(() => formInicial(usuario));
  const [erros, setErros] = useState<Erros>({});
  const [erroApi, setErroApi] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [criado, setCriado] = useState<{ nome: string; email: string } | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    document.title = "Cadastrar coordenador · Didáskaros";
    return () => { document.title = "Didáskaros"; };
  }, []);

  function set<K extends keyof FormCadastro>(campo: K, valor: FormCadastro[K]) {
    setForm((f) => ({ ...f, [campo]: valor }));
    setErros((e) => ({ ...e, [campo]: undefined }));
  }

  function rolarAteErro() {
    setTimeout(() => {
      const bloco = document.querySelector<HTMLElement>("[data-error='true']");
      bloco?.scrollIntoView({ behavior: "smooth", block: "center" });
      bloco?.querySelector<HTMLElement>("input, select, textarea")?.focus({ preventScroll: true });
    }, 50);
  }

  async function handleSubmit(ev: FormEvent) {
    ev.preventDefault();
    const e = validar(form);
    setErros(e);
    if (Object.keys(e).length) return rolarAteErro();

    setEnviando(true);
    setErroApi("");
    try {
      const { confirmarSenha: _, ...dados } = form;
      const { data } = await api.post<{ token: string; usuario: Usuario }>("/auth/cadastro", dados);
      if (logado) {
        // quem cadastrou continua logado com a propria conta
        setCriado({ nome: data.usuario.nome, email: data.usuario.email });
        window.scrollTo({ top: 0 });
      } else {
        entrar(data.token, data.usuario, false);
        navigate("/painel", { replace: true });
      }
    } catch (err) {
      const campo = campoDoErro(err) as keyof FormCadastro | undefined;
      const msg = mensagemErro(err).replace(/^\w+: /, "");
      if (campo && campo in form) {
        setErros({ [campo]: msg });
        rolarAteErro();
      } else {
        setErroApi(mensagemErro(err));
      }
    } finally {
      setEnviando(false);
    }
  }

  function recomecar() {
    setForm(formInicial(usuario));
    setErros({});
    setErroApi("");
    setCriado(null);
  }

  const forca = form.senha ? calcStrength(form.senha) : 0;
  const qtdErros = Object.values(erros).filter(Boolean).length;
  const campo = (k: keyof FormCadastro) => ({ error: erros[k] });

  return (
    <div className="min-h-screen bg-[#F3F6FC]">
      <header className="sticky top-0 z-40 flex h-[60px] items-center border-b border-slate-200 bg-white px-8">
        <Link to={logado ? "/painel" : "/"} aria-label={logado ? "Ir para o painel" : "Didáskaros, página inicial"} className="flex items-center">
          <Logo cor="#0F172A" className="w-32" />
        </Link>
        <span className="ml-8 text-[12.5px] text-slate-400">
          {logado ? <>Coordenadores <span aria-hidden>›</span> <span className="font-medium text-slate-700">Novo cadastro</span></> : "Primeiro acesso"}
        </span>
        <div className="ml-auto flex items-center gap-3">
          {logado
            ? <LinkButton to="/painel">Cancelar</LinkButton>
            : <><span className="hidden text-[13px] text-slate-500 sm:inline">Já tem conta?</span><LinkButton to="/login">Entrar</LinkButton></>}
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-10">
        {criado ? (
          <div role="status" className="animate-fade-in-up rounded-2xl border border-slate-200/80 bg-white p-8">
            <CircleCheck aria-hidden className="h-8 w-8 text-emerald-600" strokeWidth={1.75} />
            <h1 className="mt-4 text-[22px] font-bold tracking-tight text-slate-900">Coordenador cadastrado</h1>
            <p className="mt-2 max-w-lg text-[14px] leading-relaxed text-slate-600">
              <strong className="font-semibold text-slate-800">{criado.nome}</strong> já pode entrar no Didáskaros com o e-mail{" "}
              <strong className="font-semibold text-slate-800">{criado.email}</strong> e a senha que você definiu. Combine com essa pessoa
              para ela trocar a senha no primeiro acesso.
            </p>
            <div className="mt-6 flex gap-3">
              <LinkButton to="/painel" variant="primary">Voltar ao painel</LinkButton>
              <Button onClick={recomecar}>Cadastrar outra pessoa</Button>
            </div>
          </div>
        ) : (
          <>
            <div className="mb-8">
              <h1 className="text-[26px] font-bold tracking-[-0.02em] text-slate-900">Cadastrar coordenador</h1>
              <p className="mt-1.5 max-w-xl text-[14px] leading-relaxed text-slate-500">
                {logado
                  ? "Dê acesso a outra pessoa da coordenação. Ela vai entrar com o e-mail institucional e a senha definidos aqui."
                  : "Crie a conta de quem vai montar as grades da unidade."}{" "}
                Campos com <span className="font-semibold text-blue-600">*</span> são obrigatórios.
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate>
              <Secao step={1} title="Dados pessoais" desc="Identificação de quem vai usar a conta">
                <Field label="Nome completo" required className="col-span-2" {...campo("nomeCompleto")}>
                  <Input value={form.nomeCompleto} onChange={(v) => set("nomeCompleto", v)} placeholder="Ex.: Maria Aparecida Costa"
                    autoComplete="name" maxLength={120} error={erros.nomeCompleto} />
                </Field>
                <Field label="CPF" required {...campo("cpf")}>
                  <Input value={form.cpf} onChange={(v) => set("cpf", maskCPF(v))} placeholder="000.000.000-00" inputMode="numeric" error={erros.cpf} />
                </Field>
                <Field label="Data de nascimento" required {...campo("dataNascimento")}>
                  <Input type="date" value={form.dataNascimento} onChange={(v) => set("dataNascimento", v)} autoComplete="bday" error={erros.dataNascimento} />
                </Field>
                <Field label="Telefone / WhatsApp" required {...campo("telefone")}>
                  <Input type="tel" value={form.telefone} onChange={(v) => set("telefone", maskPhone(v))} placeholder="(11) 99999-0000"
                    autoComplete="tel-national" error={erros.telefone} />
                </Field>
                <Field label="E-mail institucional" required hint="É com ele que você entra no sistema" {...campo("emailInstitucional")}>
                  <Input type="email" value={form.emailInstitucional} onChange={(v) => set("emailInstitucional", v)} placeholder="nome@etec.sp.gov.br"
                    autoComplete="email" maxLength={160} error={erros.emailInstitucional} />
                </Field>
                <Field label="E-mail pessoal (opcional)" className="col-span-2" hint="Para recuperar a conta, quando essa opção existir" {...campo("emailPessoal")}>
                  <Input type="email" value={form.emailPessoal} onChange={(v) => set("emailPessoal", v)} placeholder="nome@exemplo.com"
                    maxLength={160} error={erros.emailPessoal} />
                </Field>
              </Secao>

              <Secao step={2} title="Dados institucionais"
                desc={unidadeTravada ? "A nova conta fica na mesma unidade que a sua" : "Unidade do Centro Paula Souza onde a pessoa atua"}>
                <Field label="Tipo de instituição" required {...campo("tipoInstituicao")}>
                  <Select value={form.tipoInstituicao} options={TIPOS_INST} placeholder="Selecione o tipo" error={erros.tipoInstituicao} disabled={unidadeTravada}
                    onChange={(v) => { set("tipoInstituicao", v as FormCadastro["tipoInstituicao"]); set("curso", ""); }} />
                </Field>
                <Field label="Município" required {...campo("municipio")}>
                  <Input value={form.municipio} onChange={(v) => set("municipio", v)} placeholder="Ex.: São Paulo" disabled={unidadeTravada}
                    maxLength={80} error={erros.municipio} />
                </Field>
                <Field label="Nome da unidade" required className="col-span-2" hint={unidadeTravada ? undefined : "Sem o tipo. Ex.: Uirapuru"} {...campo("unidade")}>
                  <Input value={form.unidade} onChange={(v) => set("unidade", v)} disabled={unidadeTravada || !form.tipoInstituicao} maxLength={100}
                    placeholder={form.tipoInstituicao ? "Ex.: Uirapuru" : "Selecione o tipo de instituição primeiro"} error={erros.unidade} />
                </Field>
                <Field label="Curso sob coordenação" required className="col-span-2" {...campo("curso")}>
                  <Select value={form.curso} onChange={(v) => set("curso", v)} options={form.tipoInstituicao ? CURSOS[form.tipoInstituicao] : []}
                    disabled={!form.tipoInstituicao} placeholder={form.tipoInstituicao ? "Selecione o curso" : "Selecione o tipo de instituição primeiro"} error={erros.curso} />
                </Field>
                <Field label="Turnos sob responsabilidade" required className="col-span-2" {...campo("turnosResponsavel")}>
                  <Chips options={TURNOS} selected={form.turnosResponsavel} onChange={(v) => set("turnosResponsavel", v)} />
                </Field>
              </Secao>

              <Secao step={3} title="Dados funcionais" desc="Registro e categoria dentro do CPS">
                <Field label="Registro funcional (RF)" required hint="Só números, de 6 a 8 dígitos" {...campo("registroFuncional")}>
                  <Input value={form.registroFuncional} onChange={(v) => set("registroFuncional", maskRF(v))} placeholder="Ex.: 12345678" inputMode="numeric" error={erros.registroFuncional} />
                </Field>
                <Field label="Início na função" required {...campo("dataInicio")}>
                  <Input type="date" value={form.dataInicio} onChange={(v) => set("dataInicio", v)} error={erros.dataInicio} />
                </Field>
                <Field label="Categoria funcional" required className="col-span-2" {...campo("categoriaFuncional")}>
                  <Select value={form.categoriaFuncional} onChange={(v) => set("categoriaFuncional", v)} options={CATEGORIAS} placeholder="Selecione a categoria" error={erros.categoriaFuncional} />
                </Field>
                <Field label="Observações (opcional)" className="col-span-2" hint={`${form.observacoes.length}/500`}>
                  <TextArea value={form.observacoes} onChange={(v) => set("observacoes", v)} rows={3} maxLength={500}
                    placeholder="Ex.: coordenadora substituta durante a licença de março a junho." />
                </Field>
              </Secao>

              <Secao step={4} title="Acesso ao sistema" desc="Senha e nível de permissão">
                <Field label="Senha de acesso" required {...campo("senha")}>
                  <PasswordInput value={form.senha} onChange={(v) => set("senha", v)} placeholder="Mínimo de 8 caracteres" autoComplete="new-password"
                    maxLength={72} error={erros.senha} />
                </Field>
                <Field label="Confirmar senha" required {...campo("confirmarSenha")}>
                  <PasswordInput value={form.confirmarSenha} onChange={(v) => set("confirmarSenha", v)} placeholder="Repita a senha" autoComplete="new-password"
                    maxLength={72} error={erros.confirmarSenha} />
                </Field>
                {form.senha && (
                  <div className="col-span-2 -mt-2" aria-live="polite">
                    <div className="mb-1.5 flex gap-1.5" aria-hidden>
                      {[1, 2, 3, 4].map((n) => <div key={n} className={`h-1.5 flex-1 rounded-full ${n <= forca ? FORCA[forca].cor : "bg-slate-100"}`} />)}
                    </div>
                    <p className="text-[12px] text-slate-500">Força da senha: {FORCA[forca].label}</p>
                  </div>
                )}
                <fieldset className="col-span-2">
                  <legend className="mb-1.5 block text-[12px] font-semibold uppercase tracking-wide text-gray-600">
                    Nível de acesso <span className="ml-1 text-blue-500" aria-hidden>*</span>
                  </legend>
                  <div className="grid grid-cols-2 gap-3">
                    {NIVEIS_ACESSO.map((n) => {
                      const marcado = form.nivelAcesso === n.value;
                      return (
                        // radio de verdade escondido: setas do teclado e leitor de tela funcionam sozinhos
                        <label key={n.value}
                          className={`cursor-pointer rounded-xl border px-4 py-3.5 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-blue-500 ${marcado ? "border-blue-500 bg-blue-50/70 ring-1 ring-inset ring-blue-500" : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"}`}>
                          <input type="radio" name="nivelAcesso" value={n.value} checked={marcado} onChange={() => set("nivelAcesso", n.value)} className="sr-only" />
                          <span className={`block text-[13.5px] font-semibold ${marcado ? "text-blue-800" : "text-slate-800"}`}>{n.label}</span>
                          <span className="mt-0.5 block text-[12px] leading-snug text-slate-500">{n.desc}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              </Secao>

              <div className="mb-5 space-y-3" aria-live="polite">
                {qtdErros > 0 && <Alert title="Faltam alguns ajustes">{qtdErros === 1 ? "1 campo precisa de correção" : `${qtdErros} campos precisam de correção`}, marcado em vermelho.</Alert>}
                {erroApi && <Alert>{erroApi}</Alert>}
              </div>

              <div className="flex items-center justify-between gap-3">
                <button type="button" onClick={recomecar}
                  className="rounded-lg px-2 py-1.5 text-[13px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800">
                  Limpar formulário
                </button>
                <Button type="submit" variant="primary" loading={enviando} className="px-7 py-2.5">
                  {logado ? "Cadastrar coordenador" : "Cadastrar e entrar"}
                </Button>
              </div>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
