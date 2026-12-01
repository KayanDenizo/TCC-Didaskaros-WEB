# Ligar o app na grade e na disponibilidade (apresentação de 9/12)

O app e o web já usam o mesmo banco. Faltava o app **ler a grade publicada** e **gravar a disponibilidade**, e é isso que este guia resolve, mexendo o mínimo no app.

## Como fica

- O **login continua no backend Spring do app** (`POST /login`), que devolve `{ id, nome }`.
- O app usa esse `id` pra chamar a **API do web** (Express, porta 3333), nas rotas `/api/app/...`.
- Disponibilidade salva no app vai pra tabela `indisponibilidade`. A tela **Professores** do web busca de novo a cada 5 s, então a mudança aparece lá sozinha, sem recarregar.

## 1. No web (já está feito)

- Tela **Professores**: campos **RM** e **Senha do app**. A senha vai pro banco só como hash bcrypt. É com isso que o professor entra no app (código da escola + RM + e-mail + senha).
- O `npm run db:setup` já cria a escola 263 com os professores de RM 1001 a 1010, todos com senha. A senha é a mesma do login de exemplo da coordenadora (está no `setup-db.ts`).
- Rotas novas (sem token, igual ao `GET /professores/{id}` do Spring):

| Rota | Pra quê |
|---|---|
| `GET /api/app/professores/:id/inicio` | tela inicial: aulas de hoje, carga, horários livres, aulas por dia |
| `GET /api/app/professores/:id/grade` | aba Grade: a semana inteira, só a grade **publicada** |
| `GET /api/app/professores/:id/disponibilidade` | o que está salvo, já no formato `selecoes` da tela Informações |
| `PUT /api/app/professores/:id/disponibilidade` | corpo `{ "selecoes": [...] }`, o mesmo array do `useState` da tela |

## 2. No app: aplicar o patch

O arquivo `app-mobile.patch` (nesta pasta) tem as mudanças prontas e testadas. Ele aplica limpo em cima da `main` do mobile no commit `bd360d8`, que já tem o DTO do Vinicius. Dá pra aplicar ele, ou abrir o arquivo e fazer as mudanças à mão. Pra aplicar, copie pra raiz do repo do mobile e rode:

```bash
git apply app-mobile.patch
```

Se a `main` tiver mudado nesses arquivos desde então, o `git apply` pode recusar. Aí é fazer à mão, seguindo a lista abaixo.

O que ele muda (5 arquivos):

- `src/services/auth.ts`: guarda o professor logado em `sessao.professor` (2 linhas).
- `src/services/didaskaros.ts` (novo): as 4 chamadas pra API do web.
- `src/app/(tabs)/home.tsx`: troca os dados fixos pelos da API. O JSX continua igual e só as constantes viraram variáveis. Busca de novo sempre que a aba aparece.
- `src/app/(tabs)/grade.tsx`: a tela Grade, que estava vazia, agora lista a semana do professor.
- `src/app/(tabs)/info.tsx`: carrega o `selecoes` do banco ao abrir e salva no "Solicitar Alterações". Também conserta um botão trocado: a 3ª aula da noite de terça marcava a `XVIt` no lugar da `XVt`.

Depois, no `.env` do app, adicionar a URL da API do web:

```
EXPO_PUBLIC_API_URL_WEB=http://IP-DO-NOTE:3333
```

## 3. Banco hospedado (Railway)

Os dois backends apontam pro mesmo banco:

- **Express (web)**: `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` e `DB_NAME` no `backend/.env`. Depois, `npm run db:setup` uma vez pra criar as tabelas e os dados de exemplo.
- **Spring (app)**: sem mexer no código, só variáveis de ambiente antes de rodar:

```
SPRING_DATASOURCE_URL=jdbc:mysql://HOST:PORTA/NOME_DO_BANCO?allowPublicKeyRetrieval=true&useSSL=false
SPRING_DATASOURCE_USERNAME=...
SPRING_DATASOURCE_PASSWORD=...
```

Credenciais só no `.env` / variáveis de ambiente, nunca commitadas.

## 4. Na hora de apresentar

1. Note com o backend do web (`npm run dev` na pasta `backend`), o front do web e o Spring rodando.
2. Celular na **mesma rede** do note (pode ser o roteador do celular). Se o Windows perguntar, liberar o Node no firewall.
3. No web: gerar a grade e **publicar**. Só a publicada vai pro app.
4. No app: entrar com 263, RM 1001, `joao.silva@etec.sp.gov.br` e a senha de exemplo. Aparecem as aulas de hoje e a semana na aba Grade.
5. Com a tela Professores do web aberta no João: no app, tela Informações, desmarcar um período e tocar em "Alterar disponibilidade" e depois em "Solicitar Alterações". Em até 5 s o web mostra a mudança.

## Pontos que ficaram abertos

- Na tela Informações, a 4ª a 6ª aula da tarde e as da noite ainda estão com o rótulo "10:00 - 10:00". O web usa o mesmo intervalo do app (20 min depois da 3ª aula), então os horários certos são estes (o `GET /disponibilidade` também devolve em `horarios`):

| Aula | Manhã | Tarde | Noite |
|---|---|---|---|
| 1ª | 7:30 - 8:20 | 13:00 - 13:50 | 19:00 - 19:45 |
| 2ª | 8:20 - 9:10 | 13:50 - 14:40 | 19:45 - 20:30 |
| 3ª | 9:10 - 10:00 | 14:40 - 15:30 | 20:30 - 21:15 |
| 4ª | 10:20 - 11:10 | 15:50 - 16:40 | 21:35 - 22:20 |
| 5ª | 11:10 - 12:00 | 16:40 - 17:30 | 22:20 - 23:05 |
| 6ª | 12:00 - 12:50 | 17:30 - 18:20 | 23:05 - 23:50 |

- O login fica só na memória: se o app fechar, precisa entrar de novo. Pra apresentação não atrapalha.
- As rotas `/api/app` não pedem token. Dá pra apresentar assim, mas fica como melhoria.
