import { useCallback, useEffect, useState } from "react";
import { api, mensagemErro } from "../api/client";

/** GET com loading/erro e uma funcao pra recarregar.
 * com `atualizarCada` (ms) busca de novo sozinho, sem piscar o carregando (mudanca feita no app aparece aqui) */
export function useApi<T>(path: string | null, atualizarCada = 0) {
  const [data, setData] = useState<T | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(!!path);

  const recarregar = useCallback(async () => {
    if (!path) return;
    setCarregando(true);
    try {
      setData((await api.get<T>(path)).data);
      setErro("");
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setCarregando(false);
    }
  }, [path]);

  useEffect(() => {
    recarregar();
  }, [recarregar]);

  // busca quieta: so troca o dado se ele mudou de verdade, e erro de rede aqui nao apaga o q ja ta na tela
  const buscarQuieto = useCallback(async () => {
    if (!path) return;
    try {
      const novo = (await api.get<T>(path)).data;
      setData((atual) => (JSON.stringify(atual) === JSON.stringify(novo) ? atual : novo));
    } catch {
      // fica o q tinha
    }
  }, [path]);

  useEffect(() => {
    if (!atualizarCada || !path) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") buscarQuieto(); }, atualizarCada);
    window.addEventListener("focus", buscarQuieto);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", buscarQuieto);
    };
  }, [atualizarCada, path, buscarQuieto]);

  return { data, erro, carregando, recarregar };
}

/** lista de um cadastro (professores, turmas...) com salvar/excluir */
export function useRecurso<T extends { id: number }>(path: string, atualizarCada = 0) {
  const { data, erro, carregando, recarregar } = useApi<T[]>(path, atualizarCada);

  async function salvar(item: Omit<T, "id"> & { id?: number }) {
    const { id, ...corpo } = item;
    if (id) await api.put(`${path}/${id}`, corpo);
    else await api.post(path, corpo);
    await recarregar();
  }

  async function excluir(id: number) {
    await api.delete(`${path}/${id}`);
    await recarregar();
  }

  return { itens: data ?? [], erro, carregando, salvar, excluir };
}
