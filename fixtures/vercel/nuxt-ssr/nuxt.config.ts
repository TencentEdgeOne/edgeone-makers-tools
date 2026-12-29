export default defineNuxtConfig({ nitro: { preset: 'vercel' }, routeRules: { '/cached': { isr: 60 } } });
