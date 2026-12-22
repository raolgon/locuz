import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2026-12-18',
  devtools: { enabled: true },

  app: {
    head: {
      title: 'Locuz — Cómo eran los lugares antes',
      meta: [
        {
          name: 'description',
          content:
            'Explora cómo eran las ciudades, edificios, negocios y calles en el pasado. Comparte fotos históricas sin crear cuenta.',
        },
      ],
      htmlAttrs: {
        lang: 'es',
      },
    },
  },

  css: ['~/assets/css/main.css'],

  vite: {
    plugins: [tailwindcss()],
  },

  nitro: {
    preset: 'cloudflare_module',
    cloudflare: {
      deployConfig: true,
      nodeCompat: true,
    },
  },

  runtimeConfig: {
    adminPassword: '',
    sessionSecret: '',
    ipHashSalt: 'locuz-local-dev-salt',
    turnstileSecretKey: '',
    turnstileHostnames: 'localhost,127.0.0.1',
    turnstileSkipVerify: false,
    public: {
      mediaBaseUrl: '',
      turnstileSiteKey: '1x00000000000000000000AA',
      turnstileSkipVerify: false,
    },
  },

  typescript: {
    strict: true,
  },
})
