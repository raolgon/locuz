<script setup lang="ts">
import {
  DATE_PRECISION_LABELS,
  LOCATION_PRECISION_LABELS,
  formatPhotoYear,
  type DatePrecision,
  type LocationPrecision,
} from '../../../shared/schemas/photo'

const props = withDefaults(
  defineProps<{
    yearApprox: number
    yearEnd?: number | null
    datePrecision: DatePrecision
    locationPrecision?: LocationPrecision
    locationNote?: string | null
    addressHint?: string | null
    creditName?: string | null
    license?: string | null
    sourceName?: string | null
    sourceUrl?: string | null
    lat: number
    lng: number
    width?: number | null
    height?: number | null
  }>(),
  {
    locationPrecision: 'exact',
  },
)

const formattedDate = computed(() =>
  formatPhotoYear(props.yearApprox, props.yearEnd, props.datePrecision),
)

const precisionLabel = computed(
  () => DATE_PRECISION_LABELS[props.datePrecision] ?? props.datePrecision,
)

const locationLabel = computed(
  () => LOCATION_PRECISION_LABELS[props.locationPrecision] ?? 'Ubicación',
)

const locationBadgeClass = computed(() => {
  if (props.locationPrecision === 'speculative') {
    return 'border-[#9a4b14] bg-[#f6e7d4] text-[#8a3f0e]'
  }
  if (props.locationPrecision === 'approximate') {
    return 'border-[#a56822] bg-[#f7edd9] text-[#7e4d12]'
  }
  return 'border-[#3a5a3a] bg-[#e6efe2] text-[#2c472c]'
})

const licenseText = computed(() => props.license || 'Aporte comunitario')
const isPublicDomain = computed(
  () =>
    licenseText.value.toLowerCase().includes('dominio público') ||
    licenseText.value.toLowerCase().includes('cc0') ||
    licenseText.value.toLowerCase().includes('public domain'),
)

const safeSourceUrl = computed(() => {
  if (!props.sourceUrl) return null
  if (props.sourceUrl.startsWith('https://') || props.sourceUrl.startsWith('http://')) {
    return props.sourceUrl
  }
  return null
})
</script>

<template>
  <section
    class="space-y-3 border border-[#b8a58a] bg-[#f2ead8]/85 p-4 text-xs text-[#261d16]"
    aria-label="Ficha de archivo, localización y derechos de autor"
  >
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#c5b59b] pb-2.5">
      <span class="locuz-serif font-bold tracking-[0.12em] uppercase opacity-80">
        Ficha de archivo y derechos
      </span>
      <span
        class="inline-flex items-center gap-1 border px-2 py-0.5 text-[11px] font-semibold"
        :class="
          isPublicDomain
            ? 'border-[#3a5a3a] bg-[#e6efe2] text-[#2c472c]'
            : 'border-[#6e5d4b] bg-[#faf4e8] text-[#261d16]'
        "
      >
        <span aria-hidden="true">{{ isPublicDomain ? '◎' : '●' }}</span>
        <span>{{ isPublicDomain ? 'Dominio público' : 'Aporte comunitario' }}</span>
      </span>
    </div>

    <dl class="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-2">
      <div>
        <dt class="text-[11px] font-semibold tracking-wider uppercase opacity-65">Fecha</dt>
        <dd class="mt-0.5 font-medium tabular-nums">
          {{ formattedDate }}
          <span class="font-normal opacity-70">· {{ precisionLabel }}</span>
        </dd>
      </div>

      <div>
        <dt class="text-[11px] font-semibold tracking-wider uppercase opacity-65">
          Autor / Crédito
        </dt>
        <dd class="mt-0.5 font-medium">
          {{ creditName || 'Anónimo' }}
        </dd>
      </div>

      <!-- Bloque de localización y certeza -->
      <div class="space-y-1.5 border border-[#c5b59b] bg-[#faf4e8] p-3 sm:col-span-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <dt class="text-[11px] font-semibold tracking-wider uppercase opacity-65">
            Localización y punto de toma
          </dt>
          <span
            class="border px-2 py-0.5 text-[11px] font-semibold"
            :class="locationBadgeClass"
          >
            {{ locationLabel }}
          </span>
        </div>
        <dd class="space-y-1">
          <p v-if="addressHint" class="locuz-serif font-semibold">{{ addressHint }}</p>
          <p v-if="locationNote" class="leading-relaxed opacity-80">{{ locationNote }}</p>
          <p v-else-if="locationPrecision === 'speculative'" class="leading-relaxed text-[#8a3f0e]">
            La fuente no indica la dirección exacta; el marcador señala una zona estimada.
          </p>
          <p v-else-if="locationPrecision === 'approximate'" class="leading-relaxed text-[#7e4d12]">
            El marcador indica el punto más cercano o aproximado donde se cree que fue tomada.
          </p>
          <p class="font-mono text-[11px] opacity-65 tabular-nums">
            {{ lat.toFixed(5) }}, {{ lng.toFixed(5) }}
          </p>
        </dd>
      </div>

      <div class="sm:col-span-2">
        <dt class="text-[11px] font-semibold tracking-wider uppercase opacity-65">
          Copyright / Licencia
        </dt>
        <dd class="mt-0.5 font-medium">
          {{ licenseText }}
        </dd>
      </div>

      <div v-if="sourceName || safeSourceUrl" class="sm:col-span-2">
        <dt class="text-[11px] font-semibold tracking-wider uppercase opacity-65">
          Fuente / Archivo
        </dt>
        <dd class="mt-0.5 flex flex-wrap items-center justify-between gap-2">
          <span>{{ sourceName || 'Archivo verificado' }}</span>
          <a
            v-if="safeSourceUrl"
            :href="safeSourceUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="shrink-0 font-semibold text-[#8f2d1f] hover:underline"
          >
            Ver ficha original ↗
          </a>
        </dd>
      </div>

      <div v-if="width && height" class="sm:col-span-2">
        <dt class="text-[11px] font-semibold tracking-wider uppercase opacity-65">
          Resolución digital
        </dt>
        <dd class="mt-0.5 font-mono tabular-nums opacity-85">
          {{ width }} × {{ height }} px
        </dd>
      </div>
    </dl>
  </section>
</template>
