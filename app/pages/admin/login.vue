<script setup lang="ts">
useHead({ title: 'Acceso moderación — Locuz' })

const password = ref('')
const loading = ref(false)
const errorMessage = ref<string | null>(null)

const { data: session } = await useFetch<{ authenticated: boolean }>('/api/admin/session')
if (session.value?.authenticated) {
  await navigateTo('/admin', { replace: true })
}

async function handleLogin() {
  if (!password.value || loading.value) return
  loading.value = true
  errorMessage.value = null
  try {
    await $fetch('/api/admin/login', {
      method: 'POST',
      body: { password: password.value },
    })
    await navigateTo('/admin', { replace: true })
  } catch (err: unknown) {
    const fetchErr = err as { data?: { message?: string }; statusCode?: number }
    errorMessage.value =
      fetchErr?.data?.message ?? 'No se pudo iniciar sesión. Verifica tu contraseña.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="flex min-h-screen items-center justify-center bg-[#f2ede2] px-4 py-10">
    <div class="w-full max-w-sm space-y-6 rounded-3xl border border-stone-300 bg-[#faf8f4] p-7 shadow-xl">
      <div class="space-y-2 text-center">
        <div class="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-800/10">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M12 22C12 22 19.5 14.8 19.5 9.5C19.5 5.36 16.14 2 12 2C7.86 2 4.5 5.36 4.5 9.5C4.5 14.8 12 22 12 22Z"
              fill="#9a440a"
            />
            <circle cx="12" cy="9.5" r="3.2" fill="#faf8f4" />
          </svg>
        </div>
        <h1 class="font-serif text-2xl font-bold text-stone-900">Locuz · Moderación</h1>
        <p class="text-xs text-stone-500">
          Acceso privado para revisar y aprobar fotografías enviadas por la comunidad.
        </p>
      </div>

      <div
        v-if="errorMessage"
        class="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
      >
        {{ errorMessage }}
      </div>

      <form class="space-y-4" @submit.prevent="handleLogin">
        <div>
          <label for="admin-password" class="mb-1 block text-xs font-semibold text-stone-800">
            Contraseña de administrador
          </label>
          <input
            id="admin-password"
            v-model="password"
            type="password"
            required
            autocomplete="current-password"
            placeholder="••••••••••••"
            class="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 focus:border-amber-800 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          :disabled="loading || !password"
          class="w-full rounded-xl bg-amber-800 px-4 py-2.5 text-sm font-semibold text-amber-50 shadow-md transition hover:bg-amber-900 disabled:opacity-50"
        >
          {{ loading ? 'Verificando…' : 'Entrar al panel' }}
        </button>
      </form>

      <div class="text-center">
        <NuxtLink to="/" class="text-xs font-semibold text-stone-600 hover:text-amber-800">
          ← Volver al mapa público
        </NuxtLink>
      </div>
    </div>
  </main>
</template>
