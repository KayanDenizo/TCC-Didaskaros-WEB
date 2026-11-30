import { createContext, isValidElement, useContext, useEffect, useId, useState, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { lerDecimal, limparDecimal } from "../lib/masks";

export const inputClass = (error?: string) =>
  `w-full px-4 py-2.5 rounded-xl border text-[13px] font-medium text-gray-800 bg-white placeholder-gray-300 outline-none transition-all
   disabled:bg-gray-50 disabled:text-gray-400 disabled:cursor-not-allowed focus:ring-2
   ${error ? "border-red-400 focus:border-red-500 focus:ring-red-100" : "border-gray-200 focus:border-blue-500 focus:ring-blue-100"}`;

// liga o <label> do Field ao campo de dentro (leitor de tela le o nome do campo e a msg de erro)
const FieldContext = createContext<{ id: string; descricao?: string; invalido: boolean } | null>(null);

/** props de acessibilidade pro campo q esta dentro de um Field (id, aria-invalid, aria-describedby) */
export function useCampo() {
  const ctx = useContext(FieldContext);
  if (!ctx) return {};
  return { id: ctx.id, "aria-invalid": ctx.invalido || undefined, "aria-describedby": ctx.descricao };
}

/** label + campo + msg de erro/dica */
export function Field({ label, required, error, hint, className = "", children }: {
  label: string; required?: boolean; error?: string; hint?: string; className?: string; children: ReactNode;
}) {
  const id = useId();
  const descricao = error || hint ? `${id}-desc` : undefined;
  // so liga qnd dentro tem um campo so (Input, Select, PasswordInput ou TextArea). com varios campos o id ia repetir
  const ligavel = isValidElement(children) && CAMPOS_LIGAVEIS.includes(children.type as never);
  return (
    <div className={className} data-error={!!error}>
      <label htmlFor={ligavel ? id : undefined} className="block text-[12px] font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">
        {label}
        {required && <span className="text-blue-500 ml-1" aria-hidden>*</span>}
      </label>
      {ligavel ? <FieldContext.Provider value={{ id, descricao, invalido: !!error }}>{children}</FieldContext.Provider> : children}
      {error && <p id={descricao} className="text-[11px] text-red-500 mt-1 font-medium">{error}</p>}
      {hint && !error && <p id={descricao} className="text-[11px] text-gray-400 mt-1">{hint}</p>}
    </div>
  );
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & {
  value: string | number;
  onChange: (v: string) => void;
  error?: string;
};

export function Input({ onChange, error, className = "", ...props }: InputProps) {
  const campo = useCampo();
  return <input {...campo} {...props} onChange={(e) => onChange(e.target.value)} className={`${inputClass(error)} ${className}`} />;
}

/** numero com virgula, tipo 92,5. o type="number" travava: apagar virava 0 e ficava "092.5".
 * aqui guarda o texto do jeito q a pessoa digita e so manda o numero pra fora */
export function InputDecimal({ value, onChange, casas = 2, ...props }: Omit<InputProps, "value" | "onChange" | "type"> & {
  value: number;
  onChange: (v: number) => void;
  casas?: number;
}) {
  const formatar = (n: number) => (Number.isFinite(n) ? String(n).replace(".", ",") : "");
  const [texto, setTexto] = useState(() => formatar(value));

  // valor mudou por fora (abriu outro professor, limpou o form): mostra o novo
  useEffect(() => {
    if (lerDecimal(texto) !== value) setTexto(formatar(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  function digitar(v: string) {
    const t = limparDecimal(v, casas);
    setTexto(t);
    const n = lerDecimal(t);
    if (Number.isFinite(n)) onChange(n);
  }

  return <Input {...props} inputMode="decimal" value={texto} onChange={digitar} />;
}

export function TextArea({ onChange, error, className = "", ...props }: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange" | "value"> & {
  value: string;
  onChange: (v: string) => void;
  error?: string;
}) {
  const campo = useCampo();
  return <textarea {...campo} {...props} onChange={(e) => onChange(e.target.value)} className={`${inputClass(error)} resize-none ${className}`} />;
}

export function PasswordInput(props: InputProps) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={show ? "text" : "password"} className="pr-20" />
      <button type="button" onClick={() => setShow(!show)} aria-pressed={show} aria-label={show ? "Ocultar senha" : "Mostrar senha"}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-blue-500 hover:text-blue-700">
        {show ? "Ocultar" : "Mostrar"}
      </button>
    </div>
  );
}

export function Select({ value, onChange, options, placeholder, error, disabled }: {
  value: string | number;
  onChange: (v: string) => void;
  options: readonly (string | { value: string | number; label: string })[];
  placeholder?: string;
  error?: string;
  disabled?: boolean;
}) {
  const campo = useCampo();
  return (
    <select {...campo} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}
      className={`${inputClass(error)} cursor-pointer ${value === "" ? "text-gray-400" : ""}`}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => {
        const { value: v, label } = typeof o === "string" ? { value: o, label: o } : o;
        return <option key={v} value={v}>{label}</option>;
      })}
    </select>
  );
}

/** grupo de botoes liga/desliga (da pra marcar varios) */
export function Chips<T extends string | number>({ options, selected, onChange, label = String }: {
  options: readonly T[];
  selected: T[];
  onChange: (v: T[]) => void;
  label?: (v: T) => string;
}) {
  const toggle = (o: T) => onChange(selected.includes(o) ? selected.filter((s) => s !== o) : [...selected, o]);
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o} type="button" onClick={() => toggle(o)} aria-pressed={selected.includes(o)}
          className={`px-3.5 py-2 rounded-xl text-[12px] font-semibold border transition-all ${selected.includes(o)
            ? "bg-blue-600 border-blue-600 text-white shadow-sm"
            : "bg-white border-gray-200 text-gray-500 hover:border-blue-300 hover:text-blue-600"}`}>
          {label(o)}
        </button>
      ))}
    </div>
  );
}

export function SectionTitle({ step, title, desc }: { step: number; title: string; desc: string }) {
  return (
    <div className="flex items-start gap-3.5 mb-6">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gray-100 text-[13px] font-semibold text-gray-700 ring-1 ring-inset ring-gray-200">{step}</span>
      <div>
        <h2 className="text-[16px] font-semibold text-gray-900 leading-7">{title}</h2>
        <p className="text-[13px] text-gray-500">{desc}</p>
      </div>
    </div>
  );
}

const CAMPOS_LIGAVEIS = [Input, Select, PasswordInput, TextArea];
