import "dotenv/config";

export const env = {
  port: Number(process.env.PORT ?? 3333),
  db: {
    host: process.env.DB_HOST ?? "127.0.0.1",
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASSWORD ?? "",
    database: process.env.DB_NAME ?? "didaskaros",
  },
  jwtSecret: process.env.JWT_SECRET ?? "dev-secret-troque-no-env",
  claudeModel: process.env.CLAUDE_MODEL ?? "claude-opus-5-5",
  claudeEffort: (process.env.CLAUDE_EFFORT ?? "high") as "low" | "medium" | "high" | "xhigh" | "max",
  producao: process.env.NODE_ENV === "production",
  // e-mail da recuperacao de senha. sem SMTP_HOST o e-mail so aparece no terminal do backend
  smtp: {
    host: process.env.SMTP_HOST ?? "",
    port: Number(process.env.SMTP_PORT ?? 587),
    user: process.env.SMTP_USER ?? "",
    pass: process.env.SMTP_PASS ?? "",
  },
  emailRemetente: process.env.EMAIL_REMETENTE
    || `Didáskaros <${process.env.SMTP_USER || "nao-responda@didaskaros.local"}>`,
};
