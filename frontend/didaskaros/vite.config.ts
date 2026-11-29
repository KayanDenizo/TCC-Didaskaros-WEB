import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // abre o navegador na landing qnd roda npm run dev (os testes de integracao desligam com SEM_NAVEGADOR)
    open: !process.env.SEM_NAVEGADOR,
    // manda o /api pro backend (npm run dev dentro do backend/). os testes apontam pra outra porta com API_URL
    proxy: { '/api': process.env.API_URL ?? 'http://localhost:3333' },
  },
})
