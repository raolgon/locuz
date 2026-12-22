<script setup lang="ts">
import type { PhotoDetail } from '~/components/map/PhotoDrawer.vue'
import {
  LOCATION_PRECISION_LABELS,
  PHOTO_CATEGORY_LABELS,
  formatPhotoYear,
  getEraColor,
} from '../../../shared/schemas/photo'

const route = useRoute()
const id = computed(() => String(route.params.id ?? ''))
const requestUrl = useRequestURL()

const { data: photo, error } = await useFetch<PhotoDetail>(() => `/api/photos/${id.value}`)

const formattedYear = computed(() => {
  if (!photo.value) return ''
  return formatPhotoYear(
    photo.value.yearApprox,
    photo.value.yearEnd,
    photo.value.datePrecision,
  )
})

const categoryLabel = computed(() => {
  if (!photo.value) return ''
  return PHOTO_CATEGORY_LABELS[photo.value.category] ?? photo.value.category
})

const eraColor = computed(() => (photo.value ? getEraColor(photo.value.yearApprox) : '#8f2d1f'))

const absoluteImageUrl = computed(() => {
  if (!photo.value?.imageUrl) return undefined
  if (photo.value.imageUrl.startsWith('http')) return photo.value.imageUrl
  return `${requestUrl.origin}${photo.value.imageUrl}`
})

useSeoMeta({
  title: () =>
    photo.value ? `${photo.value.title} (${formattedYear.value}) — Locuz` : 'Foto no encontrada — Locuz',
  ogTitle: () =>
    photo.value ? `${photo.value.title} (${formattedYear.value})` : 'Locuz — Cómo eran los lugares antes',
  description: () =>
    photo.value?.description ||
    (photo.value
      ? `Fotografía histórica de ${photo.value.title}${photo.value.addressHint ? ` en ${photo.value.addressHint}` : ''} (${formattedYear.value}).`
      : 'Explora cómo eran las ciudades, edificios y negocios en el pasado.'),
  ogDescription: () =>
    photo.value?.description ||
    (photo.value
      ? `Fotografía histórica de ${photo.value.title} (${formattedYear.value}) en Locuz.`
      : 'Mapa colaborativo de fotografías históricas.'),
  ogImage: () => absoluteImageUrl.value,
  ogType: 'article',
  twitterCard: 'summary_large_image',
})

const lightboxOpen = ref(false)
const reportOpen = ref(false)
const toast = ref<string | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | null = null

function showToast(msg: string) {
  toast.value = msg
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = null
  }, 3500)
}

async function copyShareUrl() {
  if (!import.meta.client) return
  try {
    await navigator.clipboard.writeText(window.location.href)
    showToast('Enlace copiado al portapapeles')
  } catch {
    showToast(window.location.href)
  }
}

const streetViewUrl = computed(() => {
  if (!photo.value) return '#'
  return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${photo.value.lat},${photo.value.lng}`
})

onBeforeUnmount(() => {
  if (toastTimer) clearTimeout(toastTimer)
})
</script>

<template>
  <div class="locuz-shell relative min-h-screen bg-[#f2ead8] text-[#261d16]">
    <header class="border-b border-[#6e5d4b] bg-[#faf4e8]/95">
      <div class="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5 sm:px-6">
        <NuxtLink to="/" class="flex items-center gap-2.5">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" stroke="#8f2d1f" stroke-width="1.4" />
            <polygon points="12,3.5 14.2,11.2 12,9.8 9.8,11.2" fill="#8f2d1f" />
            <polygon points="12,20.5 14.2,12.8 12,14.2 9.8,12.8" fill="#544639" />
          </svg>
          <div>
            <span class="locuz-serif block text-lg leading-none font-bold tracking-[0.16em] uppercase">LOCUZ</span>
            <span class="locuz-serif block text-[11px] leading-none italic opacity-70">Lámina de archivo</span>
          </div>
        </NuxtLink>

        <NuxtLink
          :to="photo ? `/?foto=${photo.id}` : '/'"
          class="border border-[#5f1b12] bg-[#8f2d1f] px-3.5 py-2 text-xs font-semibold tracking-wider text-[#fbf6ed] uppercase hover:bg-[#742216]"
        >
          {{ photo ? 'Ver ubicada en el plano' : 'Explorar el plano' }}
        </NuxtLink>
      </div>
    </header>

    <main class="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div
        v-if="error || !photo"
        class="locuz-panel locuz-panel-framed p-10 text-center"
      >
        <h1 class="locuz-serif text-2xl font-bold">Fotografía no encontrada</h1>
        <p class="mt-2 text-sm opacity-75">
          Es posible que aún esté en revisión o haya sido retirada del archivo.
        </p>
        <NuxtLink
          to="/"
          class="mt-5 inline-block border border-[#5f1b12] bg-[#8f2d1f] px-4 py-2.5 text-xs font-semibold tracking-wider text-[#fbf6ed] uppercase hover:bg-[#742216]"
        >
          Volver al plano
        </NuxtLink>
      </div>

      <article
        v-else
        class="locuz-panel locuz-panel-framed overflow-hidden"
      >
        <div class="border-b border-[#c5b59b] bg-[#f5eee0] p-4 sm:p-6">
          <button
            type="button"
            class="group relative block w-full cursor-zoom-in border border-[#6e5d4b] bg-[#faf4e8] p-2.5 shadow-sm"
            @click="lightboxOpen = true"
          >
            <img
              :src="photo.imageUrl"
              :alt="photo.title"
              class="mx-auto max-h-[64vh] w-full border border-[#c5b59b] object-contain"
            />
            <span class="absolute right-5 bottom-5 border border-[#c5b59b] bg-[#261d16]/85 px-2.5 py-1 text-[11px] font-semibold tracking-wider text-[#faf4e8] uppercase opacity-0 transition group-hover:opacity-100">
              Ver en pantalla completa
            </span>
          </button>
        </div>

        <div class="space-y-5 p-6 sm:p-8">
          <div class="flex flex-wrap items-center gap-2 text-[11px] font-semibold tracking-wider uppercase">
            <span
              class="border px-2.5 py-0.5 text-[#fbf6ed] tabular-nums"
              :style="{ backgroundColor: eraColor, borderColor: eraColor }"
            >
              {{ formattedYear }}
            </span>
            <span class="border border-[#6e5d4b] bg-[#f2ead8] px-2.5 py-0.5">
              {{ categoryLabel }}
            </span>
            <span
              v-if="photo.locationPrecision !== 'exact'"
              class="border px-2.5 py-0.5"
              :class="
                photo.locationPrecision === 'speculative'
                  ? 'border-[#9a4b14] bg-[#f6e7d4] text-[#8a3f0e]'
                  : 'border-[#a56822] bg-[#f7edd9] text-[#7e4d12]'
              "
            >
              {{ LOCATION_PRECISION_LABELS[photo.locationPrecision] }}
            </span>
          </div>

          <div>
            <h1 class="locuz-serif text-3xl leading-tight font-bold">
              {{ photo.title }}
            </h1>
            <p v-if="photo.addressHint" class="locuz-serif mt-1.5 text-sm italic opacity-75">
              {{ photo.addressHint }}
            </p>
          </div>

          <p v-if="photo.description" class="text-base leading-relaxed opacity-85">
            {{ photo.description }}
          </p>

          <div class="flex flex-wrap items-center gap-2.5">
            <NuxtLink
              :to="`/?foto=${photo.id}`"
              class="border border-[#5f1b12] bg-[#8f2d1f] px-4 py-2 text-xs font-semibold tracking-wider text-[#fbf6ed] uppercase hover:bg-[#742216]"
            >
              Ver en el plano
            </NuxtLink>
            <button
              type="button"
              class="border border-[#6e5d4b] bg-[#f2ead8] px-3.5 py-2 text-xs font-semibold tracking-wider uppercase hover:bg-[#e7dac1]"
              @click="copyShareUrl"
            >
              Copiar enlace
            </button>
            <a
              :href="streetViewUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="border border-[#6e5d4b] bg-[#f2ead8] px-3.5 py-2 text-xs font-semibold tracking-wider uppercase hover:bg-[#e7dac1]"
            >
              Ver hoy (Street View) ↗
            </a>
            <button
              type="button"
              class="border border-[#b8a58a] bg-[#faf4e8] px-3.5 py-2 text-xs font-semibold tracking-wider uppercase hover:bg-[#ede3cf]"
              @click="reportOpen = !reportOpen"
            >
              Reportar
            </button>
          </div>

          <MapReportBox
            v-if="reportOpen"
            :photo-id="photo.id"
            @close="reportOpen = false"
            @submitted="showToast"
          />

          <MapArchiveInfoCard
            :year-approx="photo.yearApprox"
            :year-end="photo.yearEnd"
            :date-precision="photo.datePrecision"
            :location-precision="photo.locationPrecision"
            :location-note="photo.locationNote"
            :address-hint="photo.addressHint"
            :credit-name="photo.creditName"
            :license="photo.license"
            :source-name="photo.sourceName"
            :source-url="photo.sourceUrl"
            :lat="photo.lat"
            :lng="photo.lng"
            :width="photo.width"
            :height="photo.height"
          />

          <MapLocationSuggestions
            :photo-id="photo.id"
            :current-lat="photo.lat"
            :current-lng="photo.lng"
            :inline-map-mode="false"
            @notify="showToast"
          />

          <MapPhotoHistory
            :photo-id="photo.id"
            :inline-map-mode="false"
          />
        </div>
      </article>
    </main>

    <!-- Lightbox -->
    <div
      v-if="lightboxOpen && photo"
      class="fixed inset-0 z-50 flex items-center justify-center bg-[#18120d]/92 p-4"
      @click.self="lightboxOpen = false"
    >
      <button
        type="button"
        class="locuz-panel absolute top-5 right-5 px-3.5 py-2 text-xs font-semibold tracking-wider uppercase"
        @click="lightboxOpen = false"
      >
        Cerrar ✕
      </button>
      <div class="border border-[#6e5d4b] bg-[#faf4e8] p-3 shadow-2xl">
        <img
          :src="photo.imageUrl"
          :alt="photo.title"
          class="max-h-[82vh] w-auto border border-[#c5b59b]"
        />
      </div>
    </div>

    <div
      v-if="toast"
      class="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 border border-[#c5b59b] bg-[#261d16] px-4 py-2 text-xs font-semibold text-[#faf4e8] shadow-xl"
    >
      {{ toast }}
    </div>
  </div>
</template>
