import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { api, token } from "../api/client";
import type { Usuario } from "../api/types";
import { Abertura } from "../components/Abertura";
import { Loading } from "../components/ui";

interface Auth {
  usuario: Usuario | null;
  carregando: boolean;
  entrar: (tokenRecebido: string, usuario: Usuario, lembrar: boolean) => void;
  sair: () => void;
  /** mostra a abertura (logo + relogio) logo dps do login */
  abertura: boolean;
  encerrarAbertura: () => void;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [carregando, setCarregando] = useState(() => !!token.get());
  const [abertura, setAbertura] = useState(false);
  const encerrarAbertura = useCallback(() => setAbertura(false), []);

  // se tiver token salvo, busca o usuario qnd abre a pagina. token vencido ou invalido: apaga e pede login
  useEffect(() => {
    if (!token.get()) return;
    api.get<Usuario>("/auth/me")
      .then((r) => setUsuario(r.data))
      .catch(() => token.clear())
      .finally(() => setCarregando(false));
  }, []);

  const auth: Auth = {
    usuario,
    carregando,
    entrar: (t, u, lembrar) => {
      token.clear();
      token.set(t, lembrar);
      setUsuario(u);
      setAbertura(true);
    },
    sair: () => {
      token.clear();
      setUsuario(null);
    },
    abertura,
    encerrarAbertura,
  };
  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth fora do AuthProvider");
  return ctx;
}

/** rotas q precisam de login. sem login vai pra /login e depois volta pra pagina q tentou abrir */
export function RequireAuth() {
  const { usuario, carregando, abertura, encerrarAbertura } = useAuth();
  const { pathname, search } = useLocation();
  if (carregando) return <Loading />;
  if (!usuario) return <Navigate to="/login" replace state={{ de: pathname + search }} />;
  return (
    <>
      <Outlet />
      {abertura && <Abertura onFim={encerrarAbertura} />}
    </>
  );
}
