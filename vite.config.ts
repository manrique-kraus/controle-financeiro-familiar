import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const base = '/controle-financeiro-familiar/';

// Em produção a página só conversa com o próprio endereço e com o banco.
const politica = (banco: string): Plugin => ({
  name: 'politica-de-seguranca',
  apply: 'build',
  transformIndexHtml: () => [{
    tag: 'meta', injectTo: 'head-prepend',
    attrs: { 'http-equiv': 'Content-Security-Policy', content: `default-src 'self'; connect-src 'self' ${banco}; img-src 'self' data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'; object-src 'none'` },
  }],
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    base,
    plugins: [react(), tailwindcss(), politica(new URL(env.VITE_SUPABASE_URL || 'http://localhost:54321').origin), VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      includeAssets: ['icone.svg', 'icone-180.png'],
      manifest: {
        id: base, start_url: base, scope: base, lang: 'pt-BR', name: 'Minhas Contas', short_name: 'Minhas Contas',
        description: 'Controle financeiro da família', display: 'standalone', background_color: '#F8FAFC', theme_color: '#F8FAFC',
        icons: [
          { src: 'icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // Só os arquivos do programa vão para o cache. Respostas do banco nunca.
      workbox: { globPatterns: ['**/*.{js,css,html,woff2,png,svg}'], runtimeCaching: [], navigateFallback: `${base}index.html` },
    })],
  };
});
