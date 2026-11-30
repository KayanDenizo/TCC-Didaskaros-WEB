// portas e banco usados pelos testes de integracao (separados do `npm run dev` e do banco de verdade)
// se a 5174 ja tiver ocupada por outro projeto da pra trocar com PORTA_WEB=5180 npm run test:integracao
export const PORTAS = { web: Number(process.env.PORTA_WEB ?? 5174), api: 3334, ia: 4600, smtp: 2526, emails: 4601 };
export const BANCO_TESTE: string = "didaskaros_teste";
