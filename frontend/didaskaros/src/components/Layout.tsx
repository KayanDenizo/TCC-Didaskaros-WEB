import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { PaletaComandos } from "./PaletaComandos";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

// com view transition a entrada da pagina fica no css (::view-transition-new(conteudo)),
// a animate-page-in so fica de reserva pra navegador sem suporte
const temTransicao = typeof document !== "undefined" && "startViewTransition" in document;

/** moldura das paginas de dentro: menu lateral + barra de cima */
export function Layout() {
  const { pathname } = useLocation();
  // em tela estreita o menu vira gaveta: abre pelo botao da barra de cima e fecha ao trocar de pagina
  const [menuAberto, setMenuAberto] = useState(false);
  useEffect(() => setMenuAberto(false), [pathname]);

  return (
    <div className="painel-fundo flex min-h-screen">
      <Sidebar aberto={menuAberto} onFechar={() => setMenuAberto(false)} />
      <main className="flex-1 lg:ml-60 min-w-0 print:ml-0">
        <Topbar onAbrirMenu={() => setMenuAberto(true)} />
        <div key={pathname} className={`transicao-conteudo p-4 sm:p-7 print:p-0 ${temTransicao ? "" : "animate-page-in"}`}>
          <Outlet />
        </div>
      </main>
      <PaletaComandos />
    </div>
  );
}
