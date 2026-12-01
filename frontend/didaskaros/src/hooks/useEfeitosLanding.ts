import { useEffect } from "react";

// efeitos da landing. o visual ta no index.css com variavel css, aqui so mede a rolagem:
// --rolagem e --hero na .landing (0 a 1), --p nos [data-rolagem] e --f nos [data-fixo].
// os efeitos q seguiam o mouse (luz nos cards, fundo mexendo) sairam
export function useEfeitosLanding() {
  useEffect(() => {
    const raiz = document.querySelector<HTMLElement>(".landing");
    if (!raiz) return;
    const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const limpar: (() => void)[] = [];
    function ouvir<E extends Event>(
      alvo: EventTarget,
      tipo: string,
      fn: (e: E) => void,
      opcoes?: AddEventListenerOptions,
    ) {
      alvo.addEventListener(tipo, fn as EventListener, opcoes);
      limpar.push(() => alvo.removeEventListener(tipo, fn as EventListener));
    }

    // elementos q animam com a rolagem. o valor medido serve so de alvo, o valor aplicado
    // vai correndo atras dele a cada frame, assim a rodinha do mouse (q pula de 100 em 100px)
    // vira um movimento continuo
    const rolaveis = [...document.querySelectorAll<HTMLElement>("[data-rolagem]")];
    const fixos = [...document.querySelectorAll<HTMLElement>("[data-fixo]")];
    const alvo = new Map<HTMLElement, number>();
    const atual = new Map<HTMLElement, number>();
    const limitar = (v: number) => Math.min(Math.max(v, 0), 1);

    let quadroSuave = 0;
    const suavizar = () => {
      quadroSuave = 0;
      let mexendo = false;
      for (const [el, t] of alvo) {
        let c = atual.get(el) ?? t;
        c += (t - c) * 0.14;
        if (Math.abs(t - c) < 0.0005) c = t;
        else mexendo = true;
        atual.set(el, c);
        el.style.setProperty(el.hasAttribute("data-fixo") ? "--f" : "--p", c.toFixed(4));
      }
      if (mexendo) quadroSuave = requestAnimationFrame(suavizar);
    };
    limpar.push(() => cancelAnimationFrame(quadroSuave));

    // rolagem: no maximo uma medicao por frame
    let quadro = 0;
    const medirRolagem = () => {
      quadro = 0;
      const vh = window.innerHeight;
      const max = document.documentElement.scrollHeight - vh;
      raiz.style.setProperty("--rolagem", (max > 0 ? window.scrollY / max : 0).toFixed(4));
      if (!reduzido) raiz.style.setProperty("--hero", Math.min(window.scrollY / 700, 1).toFixed(4));

      // --p: 0 qnd o elemento aparece embaixo, 0.5 no meio da tela, 1 qnd some em cima
      for (const el of rolaveis) {
        const r = el.getBoundingClientRect();
        alvo.set(el, reduzido ? 0.5 : limitar((vh - r.top) / (vh + r.height)));
      }
      // --f: progresso dentro de uma secao com conteudo fixo (sticky)
      for (const el of fixos) {
        const r = el.getBoundingClientRect();
        alvo.set(el, reduzido ? 1 : limitar(-r.top / Math.max(r.height - vh, 1)));
      }
      if (!quadroSuave) quadroSuave = requestAnimationFrame(suavizar);
    };
    const agendar = () => {
      if (!quadro) quadro = requestAnimationFrame(medirRolagem);
    };
    ouvir(window, "scroll", agendar, { passive: true });
    ouvir(window, "resize", agendar);
    medirRolagem();
    limpar.push(() => cancelAnimationFrame(quadro));

    return () => limpar.forEach((f) => f());
  }, []);
}
