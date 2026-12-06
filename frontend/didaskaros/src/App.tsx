import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";
import { RequireAuth } from "./auth/AuthContext";
import { Layout } from "./components/Layout";
import type { RouteHandle } from "./components/Topbar";
import CadastroCoordenador from "./pages/CadastroCoordenador";
import Configuracoes from "./pages/Configuracoes";
import Disciplinas from "./pages/Disciplinas";
import GerarGrade from "./pages/GerarGrade";
import Grades from "./pages/Grades";
import Landing from "./pages/Landing";
import LandingAntes from "./pages/LandingAntes";
import Login from "./pages/Login";
import Notificacoes from "./pages/Notificacoes";
import Painel from "./pages/Painel";
import Perfil from "./pages/Perfil";
import Professores from "./pages/Professores";
import RecuperarSenha from "./pages/RecuperarSenha";
import Salas from "./pages/Salas";
import Turmas from "./pages/Turmas";
import Alunos from "./pages/Alunos";

const pagina = (path: string, element: React.ReactNode, handle: RouteHandle) => ({ path, element, handle });

const router = createBrowserRouter([
  { path: "/", element: <Landing /> },
  { path: "/landing-antes", element: <LandingAntes /> },
  { path: "/login", element: <Login /> },
  { path: "/cadastro", element: <CadastroCoordenador /> },
  { path: "/recuperar-senha", element: <RecuperarSenha /> },
  {
    element: <RequireAuth />,
    children: [{
      element: <Layout />,
      children: [
        pagina("/painel", <Painel />, { title: "Painel Principal" }),
        pagina("/grades", <Grades />, { title: "Grades Horárias", section: "Planejamento" }),
        pagina("/gerar-grade", <GerarGrade />, { title: "Gerar Grade", section: "Planejamento" }),
        pagina("/professores", <Professores />, { title: "Professores", section: "Cadastros" }),
        pagina("/turmas", <Turmas />, { title: "Turmas", section: "Cadastros" }),
        pagina("/alunos", <Alunos />, { title: "Alunos", section: "Cadastros" }),
        pagina("/disciplinas", <Disciplinas />, { title: "Disciplinas", section: "Cadastros" }),
        pagina("/salas", <Salas />, { title: "Salas", section: "Cadastros" }),
        pagina("/notificacoes", <Notificacoes />, { title: "Notificações", section: "Comunicação" }),
        pagina("/perfil", <Perfil />, { title: "Meu Perfil", section: "Conta" }),
        pagina("/configuracoes", <Configuracoes />, { title: "Configurações", section: "Sistema" }),
      ],
    }],
  },
  { path: "*", element: <Navigate to="/painel" replace /> },
]);

// toda troca de pagina (link, menu, redirect) passa pela view transition do navegador.
// o react router so faz isso link por link, entao liga aqui de uma vez. navegador sem suporte troca na hora, como antes
const navegar = router.navigate.bind(router) as (to: unknown, opts?: { viewTransition?: boolean }) => Promise<void>;
router.navigate = ((to: unknown, opts?: { viewTransition?: boolean }) =>
  navegar(to, { ...opts, viewTransition: opts?.viewTransition ?? true })) as typeof router.navigate;

export default function App() {
  return <RouterProvider router={router} />;
}
