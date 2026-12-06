import express from "express";
import cors from "cors";
import { authRouter, requireAuth } from "./auth.js";
import { errorHandler } from "./http.js";
import { alunosRouter, disciplinasRouter, professoresRouter, salasRouter, turmasRouter } from "./routes/cadastros.js";
import { gradesRouter } from "./routes/grades.js";
import { appRouter } from "./routes/app-mobile.js";
import { painelRouter } from "./routes/painel.js";
import { notificacoesRouter } from "./routes/notificacoes.js";
import { recuperarSenhaRouter } from "./recuperar-senha.js";

export const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.use("/api/auth/recuperar-senha", recuperarSenhaRouter);
app.use("/api/auth", authRouter);
app.use("/api/painel", requireAuth, painelRouter);
app.use("/api/disciplinas", requireAuth, disciplinasRouter);
app.use("/api/salas", requireAuth, salasRouter);
app.use("/api/professores", requireAuth, professoresRouter);
app.use("/api/turmas", requireAuth, turmasRouter);
app.use("/api/alunos", requireAuth, alunosRouter);
app.use("/api/notificacoes", requireAuth, notificacoesRouter);
// app do professor (celular): sem o token da coordenacao, ver routes/app-mobile.ts
app.use("/api/app", appRouter);
app.use("/api/grades", requireAuth, gradesRouter);

app.use(errorHandler);
