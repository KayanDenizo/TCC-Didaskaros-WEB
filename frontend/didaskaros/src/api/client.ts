import axios from "axios";

const TOKEN_KEY = "didaskaros.token";

export const api = axios.create({ baseURL: "/api" });

/** token vai pro localStorage se marcar "manter conectado", senao fica so na sessao da aba */
export const token = {
  get: () => localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY),
  set: (valor: string, lembrar: boolean) => (lembrar ? localStorage : sessionStorage).setItem(TOKEN_KEY, valor),
  clear: () => {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
  },
};

api.interceptors.request.use((config) => {
  const t = token.get();
  if (t) config.headers.Authorization = `Bearer ${t}`;
  return config;
});

api.interceptors.response.use(undefined, (err) => {
  // sessao expirou no meio do uso: limpa e volta pro login avisando. as rotas /auth tratam o 401 na propria tela
  const rotaDeAuth = String(err.config?.url ?? "").startsWith("/auth/");
  if (err.response?.status === 401 && token.get() && !rotaDeAuth) {
    token.clear();
    window.location.assign("/login?sessao=expirada");
  }
  return Promise.reject(err);
});

/** msg legivel de um erro da api */
export function mensagemErro(err: unknown): string {
  if (axios.isAxiosError(err)) {
    if (err.response?.data?.erro) return err.response.data.erro;
    if (!err.response) return "Não foi possível falar com o servidor. O backend está rodando?";
  }
  return "Algo deu errado. Tente novamente.";
}

/** campo do formulario q a api apontou como errado (vem junto com a msg), se tiver */
export function campoDoErro(err: unknown): string | undefined {
  return axios.isAxiosError(err) ? err.response?.data?.campo : undefined;
}
