import type { Aluno, Turma } from "../api/types";
import { CrudPage } from "../components/CrudPage";
import { Chips, Field, Input, PasswordInput } from "../components/form";
import { useApi } from "../hooks/useApi";
import { TURNO_LABEL } from "../lib/format";
import { maskCPF, validarCPF } from "../lib/masks";

type Form = Omit<Aluno, "id">;

// o aluno usa o app, aqui a coordenacao cadastra, diz em quais turmas ele ta e cria a senha q ele usa pra entrar
export default function Alunos() {
  const turmas = useApi<Turma[]>("/turmas").data ?? [];
  const codigo = (id: number) => turmas.find((t) => t.id === id)?.codigo ?? "?";

  return (
    <CrudPage<Aluno, Form>
      title="Alunos"
      singular="Aluno"
      description="Alunos da unidade e as turmas de cada um. Eles acessam a grade pelo aplicativo."
      recurso="/alunos"
      vazio={{ rm: "", cpf: "", nome: "", email: "", turmaIds: [], senha: "" }}
      paraForm={({ id: _, ...a }) => ({ ...a, cpf: maskCPF(a.cpf), senha: "" })}
      validar={(f) =>
        f.nome.trim().length < 3 ? "Informe o nome do aluno."
          : !/^\d{1,5}$/.test(f.rm) ? "O RM tem até 5 números."
            : !validarCPF(f.cpf) ? "CPF inválido."
              : !f.email.includes("@") ? "Informe um e-mail válido."
                : f.senha && f.senha.length < 6 ? "A senha do app precisa ter pelo menos 6 caracteres."
                  : null}
      colunas={[
        {
          titulo: "Aluno", render: (a) => (
            <div><p className="font-semibold text-gray-900">{a.nome}</p><p className="text-[11px] text-gray-400">{a.email}</p></div>
          ),
        },
        { titulo: "RM", render: (a) => a.rm, className: "tabular-nums" },
        { titulo: "CPF", render: (a) => maskCPF(a.cpf), className: "tabular-nums whitespace-nowrap" },
        { titulo: "Turmas", render: (a) => a.turmaIds.map(codigo).sort().join(" · ") || "Sem turma" },
      ]}
      renderForm={(f, set) => (
        <>
          <Field label="Nome completo" required><Input value={f.nome} onChange={(nome) => set({ nome })} placeholder="Ex: Gabriel Souza" maxLength={100} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="RM" required hint="Registro de matrícula">
              <Input value={f.rm} onChange={(v) => set({ rm: v.replace(/\D/g, "").slice(0, 5) })} placeholder="24001" inputMode="numeric" />
            </Field>
            <Field label="CPF" required>
              <Input value={f.cpf} onChange={(v) => set({ cpf: maskCPF(v) })} placeholder="000.000.000-00" inputMode="numeric" />
            </Field>
          </div>
          <Field label="E-mail" required><Input type="email" value={f.email} onChange={(email) => set({ email })} placeholder="aluno@etec.sp.gov.br" maxLength={100} /></Field>
          <Field label="Senha do app" hint={f.temSenha ? "Já tem senha. Em branco mantém a atual" : "O aluno entra no app com o código da escola, o RM, o e-mail e essa senha"}>
            <PasswordInput value={f.senha ?? ""} onChange={(senha) => set({ senha })} placeholder={f.temSenha ? "••••••" : "Mínimo 6 caracteres"} />
          </Field>
          <Field label="Turmas" hint="Pode marcar mais de uma">
            {turmas.length
              ? <Chips options={turmas.map((t) => t.id)} selected={f.turmaIds} onChange={(turmaIds) => set({ turmaIds })}
                label={(id) => { const t = turmas.find((x) => x.id === id); return t ? `${t.codigo} · ${TURNO_LABEL[t.turno]}` : ""; }} />
              : <p className="text-[12px] text-gray-400">Cadastre as turmas primeiro.</p>}
          </Field>
        </>
      )}
    />
  );
}
