# Como rodar o web e o app na apresentação

Guia pra subir tudo em **qualquer computador**, inclusive um que nunca rodou o projeto. O banco já está hospedado no Railway, então não precisa instalar MySQL nem XAMPP.

## O que roda onde

| Peça | Onde roda | Porta |
|---|---|---|
| Banco de dados | Railway (na nuvem) | - |
| API do web (Express) | no notebook | 3333 |
| Site do web (React) | no notebook | 5174 |
| Backend do app (Spring) | no notebook | 8080 |
| App (Expo) | no notebook, aberto no celular pelo Expo Go | 8081 |

O celular conversa com o notebook pela rede, então **os dois precisam estar na mesma rede**.

---

## Parte 1: preparar o computador (uma vez só, de preferência antes do dia)

### 1.1 Instalar os programas

- **Git**: https://git-scm.com
- **Node.js** versão LTS: https://nodejs.org
- **Java 21 ou mais novo**: o **Android Studio** já traz um. Se o computador não tiver Android Studio, instala o Temurin 21 em https://adoptium.net e marca a opção "Set JAVA_HOME" durante a instalação.
- No celular: **Expo Go** (Play Store ou App Store).

### 1.2 Baixar os dois projetos na mesma pasta

Abre o **Prompt de Comando** (cmd) numa pasta qualquer, por exemplo Documentos, e roda:

```
git clone https://github.com/KayanDenizo/TCC-Didaskaros-WEB.git
git clone https://github.com/KayanDenizo/TCC-Didaskaros-MOBILE.git
cd TCC-Didaskaros-MOBILE
git switch ligacao-web
```

A ligação do app com o web está na branch `ligacao-web` do mobile. Se a equipe já tiver juntado ela na `main`, o `git switch` não é necessário. O script avisa se faltar.

As duas pastas têm que ficar **uma do lado da outra**:

```
Documentos\
  TCC-Didaskaros-WEB\
  TCC-Didaskaros-MOBILE\
```

### 1.3 Configurar o acesso ao banco (`backend\.env`)

Esse arquivo não vai pro GitHub, porque tem senha. Então em computador novo ele precisa ser criado:

1. Dá dois cliques em `TCC-Didaskaros-WEB\iniciar-demo-ensaio.cmd`. Como o arquivo ainda não existe, o script cria ele e abre no Bloco de Notas.
2. Preenche estas linhas e salva:

```
PORT=3333
DB_HOST=centerbeam.proxy.rlwy.net
DB_PORT=44394
DB_USER=equipe
DB_PASSWORD=(a senha do usuario equipe, que esta na mensagem do grupo)
DB_NAME=didaskaros
JWT_SECRET=(qualquer texto grande, tipo umas 40 letras e numeros misturados)
ANTHROPIC_API_KEY=(a chave da Anthropic, pra gerar grade de verdade)
```

O usuário `equipe` é o mais seguro pra computador dos outros: ele lê e altera os dados, mas não consegue apagar o banco.

### 1.4 Primeiro teste (ensaio)

1. Dois cliques em `iniciar-demo-ensaio.cmd` de novo.
2. Na primeira vez ele instala as dependências do web e do app. Demora alguns minutos e precisa de internet.
3. Abrem 5 janelas: IA falsa, Web API, Web front, App Spring e App Expo. O navegador abre o site sozinho.
4. Se o Windows perguntar sobre **Node.js** ou **Java** na rede, marca **Redes privadas** e **Redes públicas** e clica em **Permitir**. O roteador do celular costuma entrar como rede pública, e sem isso o celular não alcança o notebook.
5. Segue o roteiro da Parte 3 pra conferir que tudo funciona.

O ensaio usa uma **IA falsa** que monta uma grade válida sem gastar crédito. Na apresentação, use o `iniciar-demo.cmd` normal, que usa a IA de verdade.

---

## Parte 2: na hora da apresentação

1. **Rede**: liga o roteador (hotspot) de um celular e conecta nele o **notebook** e o **celular que vai mostrar o app**. Evita o Wi-Fi da escola, que costuma bloquear um aparelho de falar com o outro.
2. Dois cliques em **`iniciar-demo.cmd`**. Ele descobre sozinho o IP do notebook nessa rede e configura o app.
3. Espera uns **30 segundos**, que é o tempo do backend do app (Spring) subir.
4. No celular, abre o **Expo Go** e lê o **QR code** da janela "App - Expo".
5. Pra desligar tudo no final, fecha as janelas.

> A IA de verdade leva alguns minutos pra gerar uma grade. Gera e publica **antes** da apresentação. Como o banco é o mesmo, a grade já vai estar lá. Na hora dá pra mostrar ela chegando no app e, se sobrar tempo, gerar outra.

---

## Os logins (não confundir!)

São coisas diferentes:

| Login | Onde se usa | Dados |
|---|---|---|
| **Usuário do banco** (`equipe`) | **só** no arquivo `backend\.env`. Ninguém digita em tela nenhuma | host, porta, usuário `equipe` e senha (na mensagem do grupo) |
| **Coordenadora** | na tela de login do **site** (web) | `maria.costa@etec.sp.gov.br` / `didaskaros123` |
| **Professor** | na tela de login do **app** | Cód. Escola `263`, RM `1001`, e-mail `joao.silva@etec.sp.gov.br`, senha `didaskaros123` |
| **Painel do Railway** | em railway.com, só pra ver o banco por dentro | a conta do Railway (não precisa na apresentação) |

Os professores de exemplo vão do RM **1001** (João Silva) ao **1010** (Ricardo Alves). Todos usam a mesma senha de exemplo e o e-mail `nome.sobrenome@etec.sp.gov.br`. Professor cadastrado pela tela Professores do web entra no app com o RM e a "Senha do app" que o coordenador colocou.

---

## Parte 3: roteiro da demonstração

1. **App**: entra como professor. A tela inicial mostra "Olá, João Silva", as aulas de hoje, a carga da semana e os horários livres.
2. **Web**: entra como coordenadora. Mostra **Gerar Grade** (escolhe o turno e gera) e **Grades Horárias** (abre a grade e clica em **Publicar**).
3. **App**: abre a aba **Grade** (ícone de calendário). A semana do professor aparece, igual à publicada.
4. **Tempo real (app → web)**:
   - No web, abre **Professores** e clica no João Silva.
   - No app, abre **Informações** (primeiro ícone da barra), desmarca um período, toca em **Alterar disponibilidade** e depois em **Solicitar Alterações**. Na primeira vez ele pede permissão antes.
   - Em até **5 segundos** o web atualiza sozinho, sem recarregar: o quadro do professor fica vermelho nesses horários.

---

## Se der problema

| O que aparece | O que fazer |
|---|---|
| O QR code não abre o app ou fica carregando | Celular e notebook na mesma rede? Permitiu o Node.js no firewall? |
| App: "Não foi possível conectar ao servidor" no login | Espera a janela "App - Spring" mostrar `Started BackendApplication`. Se nem abriu, falta o Java |
| App entra mas não mostra nada | Confere se tem grade **publicada** no web |
| O script fala "o app ainda não tem a ligação com o web" | Na pasta do mobile: `git switch ligacao-web` (ou `git pull`, se a branch já foi juntada na `main`) |
| Mudou de rede (ex.: chegou na escola) | Fecha as janelas e roda o `iniciar-demo.cmd` de novo, ele pega o IP novo |
| "Gerar grade" dá erro de chave | Preenche a `ANTHROPIC_API_KEY` no `backend\.env` e roda de novo |
| PowerShell diz "execução de scripts foi desabilitada" | Usa os arquivos `.cmd` (dois cliques) ou o Prompt de Comando, não o PowerShell |
| O site abre mas dá erro ao carregar os dados | Olha a janela "Web - API": se falar de banco, confere o `backend\.env` |

Pra só conferir o que o script encontrou sem subir nada, roda no Prompt de Comando, na pasta do web: `iniciar-demo.cmd conferir`.
