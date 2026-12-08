import { Settings, User } from "lucide-react";
import logoApp from "../assets/landing/logo-app.svg";

/*
 * tela inicial do app do professor desenhada em svg, pra ficar nitida em qualquer tela
 * (antes era uma print do celular toda borrada). as medidas sao as do app: a unidade aqui
 * e o escala() do constants/tema.ts do mobile, q usa um prototipo de 301 de largura.
 * cores, icones e textos copiados do app (tela (tabs)/home.tsx), so os dados sao de exemplo
 */

const L = 301;
const A = 651;

const cor = {
  fundo: "#e6e6e6",
  cartao: "#f3f3f3",
  borda: "#d2d2d2",
  texto: "#1c1c1c",
  apagado: "#6b6b6b",
  linha: "#bdbdbd",
  azul: "#2a4fc0",
  azulBarra: "#4c6ef5",
  azulFundo: "#c5cdf0",
  navAtivo: "#c9d0ea",
  vermelho: "#a3111b",
  ciano: "#27a6e0",
  onda: "#375abe",
};

const AULAS = [
  { materia: "Programação Web", hora: "07:30 - 08:20", local: "1DS · Lab. Informática 2", cor: cor.azulBarra, passada: true },
  { materia: "Programação Web", hora: "08:20 - 09:10", local: "1DS · Lab. Informática 2", cor: cor.azulBarra, passada: true },
  { materia: "Banco de Dados", hora: "09:10 - 10:00", local: "2DS · Lab. Informática 1", cor: cor.ciano },
  { materia: "Banco de Dados", hora: "10:20 - 11:10", local: "2DS · Lab. Informática 1", cor: cor.ciano },
  { materia: "Prog. Mobile", hora: "11:10 - 12:00", local: "3DS · Lab. Informática 2", cor: cor.vermelho },
  { materia: "Prog. Mobile", hora: "12:00 - 12:50", local: "3DS · Lab. Informática 2", cor: cor.vermelho },
];

const LIVRES = [
  { dia: "Seg", horas: ["13:00", "14:40"] },
  { dia: "Ter", horas: ["13:00"] },
  { dia: "Qua", horas: ["10:20", "13:50"] },
  { dia: "Qui", horas: ["07:30"] },
];

const QUANTIDADE = [
  { dia: "Seg", total: 5 },
  { dia: "Ter", total: 6 },
  { dia: "Qua", total: 4 },
  { dia: "Qui", total: 5 },
];

const CARGA = { feita: 14, semana: 24 };

// caminhos dos svgs do app (src/assets/svg do mobile)
const ONDA =
  "M595.8 296.4L594.8 289.6L593.8 282.9L592.8 276.1L591.8 269.3L590.8 262.6L589.8 255.9L588.7 249.2L587.6 242.5L586.5 235.9L585.4 229.4L584.3 222.9L583.1 216.4L581.8 210L580.5 203.7L579.2 197.5L577.8 191.3L576.4 185.2L574.9 179.2L573.4 173.3L571.8 167.5L570.1 161.8L568.4 156.2L566.6 150.7L564.7 145.3L562.8 140L560.8 134.9L558.7 129.8L556.5 124.9L554.3 120.1L552 115.5L549.5 111L547 106.6L544.5 102.3L541.8 98.2L539 94.3L536.2 90.5L533.2 86.8L530.2 83.3L527 79.9L523.8 76.7L520.5 73.6L517 70.7L513.5 67.9L509.9 65.3L506.2 62.9L502.4 60.6L498.4 58.4L494.4 56.5L490.3 54.6L486.1 52.9L481.8 51.4L477.4 50L473 48.8L468.4 47.7L463.7 46.8L458.9 46L454.1 45.4L449.1 44.9L444.1 44.5L439 44.3L433.8 44.2L428.5 44.2L423.1 44.4L417.7 44.7L412.2 45.1L406.6 45.6L400.9 46.2L395.2 47L389.4 47.8L383.5 48.8L377.6 49.9L371.6 51L365.5 52.3L359.4 53.6L353.3 55L347 56.5L340.8 58.1L334.5 59.7L328.2 61.4L321.8 63.2L315.4 65L309 66.9L302.5 68.8L296 70.7L289.5 72.7L283 74.7L276.5 76.7L269.9 78.7L263.4 80.8L256.8 82.8L250.3 84.9L243.7 86.9L237.2 88.9L230.6 90.9L224.1 92.9L217.6 94.9L211.1 96.8L204.7 98.7L198.2 100.6L191.8 102.4L185.5 104.2L179.1 105.9L172.8 107.5L166.6 109.1L160.4 110.6L154.2 112L148.1 113.3L142.1 114.6L136.1 115.7L130.2 116.8L124.3 117.8L118.5 118.6L112.7 119.4L107.1 120L101.5 120.5L96 121L90.5 121.2L85.1 121.4L79.9 121.4L74.7 121.3L69.5 121.1L64.5 120.7L59.6 120.2L54.7 119.6L49.9 118.8L45.3 117.9L40.7 116.8L36.2 115.6L31.8 114.2L27.5 112.7L23.3 111L19.2 109.1L15.2 107.2L11.3 105L7.5 102.7L3.8 100.3L0.1 97.7L-3.4 94.9L-6.8 92L-10.1 88.9L-13.4 85.7L-16.5 82.3L-19.6 78.8L-22.5 75.1L-25.4 71.3L-28.1 67.4L-30.8 63.3L-33.4 59L-35.9 54.6L-38.3 50.1L-40.6 45.5L-42.9 40.7L-45.1 35.8L-47.2 30.7L-49.2 25.6L-51.1 20.3L-53 14.9L-54.8 9.4L-56.5 3.8L-58.1 -1.9L-59.7 -7.7L-61.3 -13.6L-62.8 -19.6L-64.2 -25.7L-65.6 -31.9L-66.9 -38.1L-68.2 -44.4L-69.4 -50.8L-70.6 -57.3L-71.8 -63.8L-72.9 -70.3L-74 -76.9L-75.1 -83.6L-76.1 -90.2L-77.2 -97L-78.2 -103.7L-79.2 -110.5L-80.2 -117.3L-81.1 -124L-82.1 -130.8L37.1 -320L715 107.3L595.8 296.4Z";
const SINO =
  "M0.9 15.3C0.4 15.3 0 14.9 0 14.4V14.375C0 13.89 0.39 13.5 0.875 13.5C1.36 13.5 1.75 13.11 1.75 12.625V7.2C1.75 5.955 2.115 4.849 2.844 3.881C3.444 3.085 4.192 2.515 5.087 2.171C5.434 2.038 5.688 1.721 5.688 1.35C5.688 0.975 5.815 0.656 6.07 0.394C6.326 0.131 6.635 0 7 0C7.365 0 7.674 0.131 7.93 0.394C8.185 0.656 8.313 0.975 8.313 1.35C8.313 1.721 8.566 2.038 8.913 2.171C9.808 2.515 10.556 3.085 11.156 3.881C11.885 4.849 12.25 5.955 12.25 7.2V12.625C12.25 13.11 12.642 13.5 13.125 13.5C13.608 13.5 14 13.89 14 14.375V14.4C14 14.9 13.597 15.3 13.1 15.3H0.9ZM7 18C6.519 18 6.107 17.824 5.764 17.471C5.222 16.914 5.88 16.2 6.658 16.2H7.342C8.12 16.2 8.778 16.914 8.236 17.471C7.893 17.824 7.481 18 7 18Z";
const PRANCHETA =
  "M12 0H11.25V2.625H2.25V0H1.5C0.675 0 0 0.675 0 1.5V12.75C0 13.575 0.675 14.25 1.5 14.25H12C12.825 14.25 13.5 13.575 13.5 12.75V1.5C13.5 0.675 12.825 0 12 0ZM8.25 9.75H2.25V8.25H8.25V9.75ZM11.25 6.75H2.25V5.25H11.25V6.75Z";
const RELOGIO =
  "M8.75 0C4.0075 0 0 4.0075 0 8.75C0 13.4925 4.0075 17.5 8.75 17.5C13.4925 17.5 17.5 13.4925 17.5 8.75C17.5 4.0075 13.4925 0 8.75 0ZM13.125 9.625H7.875V4.375H9.625V7.875H13.125V9.625Z";
const ESTATISTICAS =
  "M0.75 11.72C0.75 11.05 1.3 10.5 1.99 10.5H4.46C5.14 10.5 5.7 11.05 5.7 11.72V19.03C5.7 19.7 5.14 20.25 4.46 20.25H1.99C1.31 20.25 0.75 19.7 0.75 19.03V11.72ZM8.17 6.84C8.17 6.17 8.72 5.63 9.4 5.63H11.88C12.56 5.63 13.11 6.17 13.11 6.84V19.03C13.11 19.7 12.56 20.25 11.88 20.25H9.4C8.72 20.25 8.17 19.7 8.17 19.03V6.84ZM15.59 1.97C15.59 1.3 16.14 0.75 16.82 0.75H19.3C19.98 0.75 20.53 1.3 20.53 1.97V19.03C20.53 19.7 19.98 20.25 19.3 20.25H16.82C16.14 20.25 15.59 19.7 15.59 19.03V1.97Z";
const INICIO =
  "M0.75 11.58L11.35 1.13C11.87 0.62 12.71 0.62 13.23 1.13L23.83 11.58M3.41 8.96V20.77C3.41 21.49 4.01 22.08 4.74 22.08H9.63V16.39C9.63 15.67 10.22 15.08 10.96 15.08H13.62C14.36 15.08 14.95 15.67 14.95 16.39V22.08H19.83C20.57 22.08 21.17 21.49 21.17 20.77V8.96M7.85 22.08H17.62";
const CALENDARIO =
  "M6.24 0.75V4M21.63 0.75V4M0.75 23.5V7.25C0.75 5.45 2.23 4 4.05 4H23.83C25.65 4 27.13 5.45 27.13 7.25V23.5C27.13 25.3 25.65 26.75 23.83 26.75H4.05C2.23 26.75 0.75 25.3 0.75 23.5ZM0.75 12.67C0.75 10.87 2.23 9.42 4.05 9.42H23.83C25.65 9.42 27.13 10.87 27.13 12.67M13.94 14.83H13.95M13.94 18.08H13.95M13.94 21.33H13.95M10.64 18.08H10.65M10.64 21.33H10.65M7.34 18.08H7.36M7.34 21.33H7.36M17.23 14.83H17.25M17.23 18.08H17.25M17.23 21.33H17.25M20.53 14.83H20.54M20.53 18.08H20.54";
// o icone de turmas do app e uma imagem, entao aqui e um desenho no mesmo estilo (pessoa na frente do quadro)
const TURMAS =
  "M10.5 6.5V2.75C10.5 1.92 11.17 1.25 12 1.25H25C25.83 1.25 26.5 1.92 26.5 2.75V13.25C26.5 14.08 25.83 14.75 25 14.75H16.5M19 14.75V18.5M1 22.25C1 18.8 3.8 16 7.25 16C10.7 16 13.5 18.8 13.5 22.25M7.25 13.25C9.04 13.25 10.5 11.79 10.5 10C10.5 8.21 9.04 6.75 7.25 6.75C5.46 6.75 4 8.21 4 10C4 11.79 5.46 13.25 7.25 13.25Z";

const tracoIcone = { fill: "none", stroke: "#000", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function CartaoAula({ x, y, aula }: { x: number; y: number; aula: (typeof AULAS)[number] }) {
  const apagado = aula.passada ? "#8d8d8d" : undefined;
  return (
    <g>
      <rect x={x} y={y} width={116.5} height={37.3} rx={3} fill={aula.passada ? "#c6c6c6" : "#fff"} filter="url(#tela-sombra-suave)" />
      <rect x={x + 5} y={y + 4} width={4} height={29.3} rx={1} fill={aula.cor} />
      <text x={x + 16} y={y + 14.5} fontSize={9.5} fill={apagado ?? cor.texto}>{aula.materia}</text>
      <text x={x + 16} y={y + 23.5} fontSize={6.5} fill={apagado ?? cor.apagado}>{aula.hora}</text>
      <text x={x + 16} y={y + 32} fontSize={6.5} fill={apagado ?? cor.apagado}>{aula.local}</text>
    </g>
  );
}

function Cartao({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return <rect x={x} y={y} width={w} height={h} rx={12} fill={cor.cartao} stroke={cor.borda} strokeWidth={0.4} filter="url(#tela-sombra-cartao)" />;
}

export function TelaAppCelular() {
  const metade = Math.ceil(AULAS.length / 2);
  const larguraBarra = 105;
  const iconesAbas = [30.1, 90.3, 150.5, 210.7, 270.9];

  return (
    <svg
      viewBox={`0 0 ${L} ${A}`}
      className="block h-auto w-full"
      role="img"
      aria-label="Tela inicial do aplicativo Didáskaros: aulas do dia, carga horária e horários livres do professor"
      style={{ fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif" }}
    >
      <defs>
        <filter id="tela-sombra-cartao" x="-10%" y="-10%" width="120%" height="130%">
          <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#000" floodOpacity="0.22" />
        </filter>
        <filter id="tela-sombra-suave" x="-10%" y="-10%" width="120%" height="140%">
          <feDropShadow dx="0" dy="1" stdDeviation="0.75" floodColor="#000" floodOpacity="0.2" />
        </filter>
        <filter id="tela-sombra-abas" x="-5%" y="-30%" width="110%" height="160%">
          <feDropShadow dx="0" dy="-2" stdDeviation="3" floodColor="#000" floodOpacity="0.14" />
        </filter>
        <clipPath id="tela-cabecalho">
          <rect width={L} height={102} />
        </clipPath>
      </defs>

      <rect width={L} height={A} fill={cor.fundo} />

      {/* cabecalho: a onda azul, o logo, o perfil e o sino com 2 avisos sem ler */}
      <g clipPath="url(#tela-cabecalho)">
        <svg width={L} height={240} viewBox="0 0 402 297" preserveAspectRatio="none">
          <path d={ONDA} fill={cor.onda} />
        </svg>
      </g>
      <image href={logoApp} x={8} y={55} width={110} height={27} />
      <circle cx={242.5} cy={76.5} r={11.35} fill="#d9d9d9" stroke="#acacac" strokeWidth={0.3} />
      <User x={235.5} y={69.5} width={14} height={14} color="#4b5563" strokeWidth={1.6} />
      <svg x={264} y={70} width={15} height={13} viewBox="0 0 14 18">
        <path d={SINO} fill="#a3a3a3" />
      </svg>
      <circle cx={280} cy={70} r={5} fill={cor.vermelho} />
      <text x={280} y={72.3} fontSize={6.5} fontWeight={700} fill="#fff" textAnchor="middle">2</text>

      {/* barra de status do iphone: hora, ilha dinamica no meio, sinal, wifi e bateria.
          medidas tiradas da tela de 393 pt do iphone e passadas pra escala de 301 */}
      <text x={53} y={27.3} fontSize={12.5} fontWeight={600} fill="#fff" textAnchor="middle" letterSpacing={-0.2}>9:42</text>
      <rect x={102.25} y={8.4} width={96.5} height={28.6} rx={14.3} fill="#000" />
      <g fill="#fff">
        {[3.1, 4.9, 6.7, 8.6].map((h, i) => (
          <rect key={h} x={221 + i * 3.6} y={27 - h} width={2.3} height={h} rx={0.7} />
        ))}
        <path d="M244.5 27.2L241.9 24.6A3.7 3.7 0 0 1 247.1 24.6Z" />
      </g>
      <g fill="none" stroke="#fff" strokeWidth={1.9} strokeLinecap="round">
        <path d="M240.2 22.9A6.1 6.1 0 0 1 248.8 22.9" />
        <path d="M237.8 20.5A9.5 9.5 0 0 1 251.2 20.5" />
      </g>
      <rect x={255.5} y={18} width={19.5} height={9.4} rx={2.7} fill="none" stroke="#fff" strokeOpacity={0.45} strokeWidth={0.9} />
      <rect x={257.3} y={19.8} width={13.2} height={5.8} rx={1.4} fill="#fff" />
      <rect x={275.7} y={21.1} width={1.3} height={3.2} rx={0.6} fill="#fff" fillOpacity={0.45} />

      <text x={22} y={128} fontSize={15} fontWeight={600} fill="#111">Olá, Ricardo Alves</text>

      {/* aulas do dia: a aba cinza fica atras do cartao */}
      <rect x={27} y={151} width={247} height={40} rx={14} fill="#9b9b9b" filter="url(#tela-sombra-cartao)" />
      <text x={150.5} y={163} fontSize={8.5} fill="#fff" textAnchor="middle">Aulas do dia</text>
      <Cartao x={17} y={173} w={267} h={168} />
      {AULAS.map((aula, i) => (
        <CartaoAula
          key={`${aula.materia}-${aula.hora}`}
          x={i < metade ? 28 : 156.5}
          y={189 + (i % metade) * 49.3}
          aula={aula}
        />
      ))}

      {/* registrar imprevisto */}
      <Cartao x={20} y={366} w={125} h={90} />
      <svg x={30} y={375} width={14} height={14} viewBox="0 0 14 15">
        <path d={PRANCHETA} fill="#4b5563" />
      </svg>
      <text x={48} y={386} fontSize={8} fontWeight={600} fill={cor.texto}>Registrar Imprevisto</text>
      {[
        { x: 30, texto: "Falta" },
        { x: 86.5, texto: "Atraso" },
      ].map((b) => (
        <g key={b.texto}>
          <rect x={b.x} y={402} width={48.5} height={17} rx={2} fill="#e0e0e0" filter="url(#tela-sombra-suave)" />
          <text x={b.x + 24.25} y={413.2} fontSize={7.5} fill="#666" textAnchor="middle">{b.texto}</text>
        </g>
      ))}
      <text x={82.5} y={432} fontSize={6.5} fill={cor.azul} textAnchor="middle" textDecoration="underline">Detalhes</text>

      {/* carga horaria */}
      <Cartao x={156} y={366} w={125} h={90} />
      <svg x={166} y={375} width={20} height={20} viewBox="0 0 21 21">
        <path d={RELOGIO} fill="#4b5563" />
      </svg>
      <text x={190} y={387.5} fontSize={8} fontWeight={600} fill={cor.texto}>Carga Horária</text>
      <text x={166} y={424} fill="#3a3a3a">
        <tspan fontSize={25} fontWeight={700}>{CARGA.feita}</tspan>
        <tspan fontSize={7.2} fill="#555"> / {CARGA.semana} aulas na semana</tspan>
      </text>
      <rect x={166} y={431} width={larguraBarra} height={4} rx={2} fill={cor.azulFundo} />
      <rect x={166} y={431} width={(larguraBarra * CARGA.feita) / CARGA.semana} height={4} rx={2} fill={cor.azulBarra} />

      {/* horarios livres e quantidade de aulas (as linhas de baixo somem atras das abas, igual no app) */}
      <Cartao x={20} y={480} w={125} h={200} />
      <Cartao x={156} y={480} w={125} h={200} />
      <text x={82.5} y={495.5} fontSize={8.5} fontWeight={600} fill={cor.texto} textAnchor="middle">Horários Livres</text>
      <text x={218.5} y={495.5} fontSize={8.5} fontWeight={600} fill={cor.texto} textAnchor="middle">Quantidade de aulas</text>
      {[20, 156].map((x) => (
        <g key={x} stroke={cor.linha} strokeWidth={0.5}>
          <line x1={x} y1={504} x2={x + 125} y2={504} />
          <line x1={x + 30} y1={504} x2={x + 30} y2={A} />
          {[0, 1, 2, 3].map((i) => (
            <line key={i} x1={x} y1={531 + i * 27} x2={x + 125} y2={531 + i * 27} />
          ))}
        </g>
      ))}
      {LIVRES.map((l, i) => (
        <g key={l.dia}>
          <text x={27} y={520.5 + i * 27} fontSize={8} fill="#444">{l.dia}</text>
          {l.horas.map((h, j) => (
            <g key={h}>
              <rect x={54 + j * 34.5} y={509.75 + i * 27} width={30.5} height={15.5} rx={2} fill="#e6e6e6" filter="url(#tela-sombra-suave)" />
              <text x={69.25 + j * 34.5} y={520.3 + i * 27} fontSize={7.5} fill={cor.texto} textAnchor="middle">{h}</text>
            </g>
          ))}
        </g>
      ))}
      {QUANTIDADE.map((q, i) => (
        <g key={q.dia}>
          <text x={163} y={520.5 + i * 27} fontSize={8} fill="#444">{q.dia}</text>
          <text x={195} y={520.8 + i * 27} fontSize={8.5} fill={cor.texto}>{q.total} aulas</text>
        </g>
      ))}

      {/* abas de baixo, a do inicio marcada */}
      <path d={`M0 616A30 30 0 0 1 30 586H${L - 30}A30 30 0 0 1 ${L} 616V${A}H0Z`} fill="#fff" filter="url(#tela-sombra-abas)" />
      <svg x={iconesAbas[0] - 10.5} y={601.5} width={21} height={21} viewBox="0 0 22 21">
        <path d={ESTATISTICAS} {...tracoIcone} />
      </svg>
      <svg x={iconesAbas[1] - 13.5} y={600.5} width={27} height={23} viewBox="0 0 28 24">
        <path d={TURMAS} {...tracoIcone} />
      </svg>
      <circle cx={iconesAbas[2]} cy={612} r={17} fill={cor.navAtivo} />
      <svg x={iconesAbas[2] - 11.5} y={601.5} width={23} height={21} viewBox="0 0 25 23">
        <path d={INICIO} {...tracoIcone} />
      </svg>
      <svg x={iconesAbas[3] - 11} y={601} width={22} height={22} viewBox="0 0 28 28">
        <path d={CALENDARIO} {...tracoIcone} />
      </svg>
      <Settings x={iconesAbas[4] - 11.5} y={600.5} width={23} height={23} color="#000" strokeWidth={1.4} />
      {/* barrinha de voltar pro inicio do iphone */}
      <rect x={(L - 102.6) / 2} y={641} width={102.6} height={3.8} rx={1.9} fill="#111" />
    </svg>
  );
}
