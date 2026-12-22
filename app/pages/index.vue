<script setup lang="ts">
import type {
  MapComparisonOverlay,
  PhotoFeatureCollection,
} from '~/components/map/HistoricMap.vue'
import type { PhotoDetail } from '~/components/map/PhotoDrawer.vue'
import type { PublicLocationSuggestion } from '~/components/map/LocationSuggestions.vue'
import {
  MAX_RAW_FILE_BYTES,
  PHOTO_CATEGORIES,
  PHOTO_CATEGORY_LABELS,
  type LocalPendingUpload,
  type PhotoCategory,
  type PhotoHistoryEntry,
} from '../../shared/schemas/photo'
import { MAP_CONFIG } from '../../shared/config/map'
import {
  CARTO_ERAS,
  getEraById,
  resolveEraForYear,
  type CartoEraId,
} from '~/utils/mapEraStyles'

interface HealthResponse {
  ok: boolean
  engine: string
  counts: {
    approved: number
    pending: number
    rejected: number
    reportsOpen: number
  }
}

interface GeocodeResult {
  label: string
  subtitle: string
  lat: number
  lng: number
  countryCode: string | null
  zoom: number
}

interface MapExposed {
  flyTo: (lng: number, lat: number, zoom?: number) => void
  getCenter: () => { lat: number; lng: number }
}

type PatinaLevel = 'suave' | 'media' | 'antigua'

const LOCKED_ERA_STORAGE_KEY = 'locuz_locked_era_v1'
const PATINA_STORAGE_KEY = 'locuz_patina_v1'

const route = useRoute()
const router = useRouter()
const mapRef = ref<MapExposed | null>(null)

const {
  uploads: localUploads,
  pendingUploads: pendingLocalUploads,
  load: loadLocalUploads,
  addUpload,
  removeUpload,
  pruneApproved,
  syncStatuses,
} = useLocalUploads()

// Filtros y escala cronológica (el valor menor determina automáticamente la época cartográfica)
const TIMELINE_MIN = 1880
const TIMELINE_MAX = MAP_CONFIG.maxYear
const selectedCategory = ref<PhotoCategory | ''>('')
const yearFrom = ref<number>(TIMELINE_MIN)
const yearTo = ref<number>(TIMELINE_MAX)
const filtersOpen = ref(false)
const activeBbox = ref<string | undefined>(undefined)

// Época cartográfica activa (Auto según escala por defecto, o fijada manualmente)
const lockedEraId = ref<CartoEraId | null>(null)
const patinaLevel = ref<PatinaLevel>('media')

const minSelectedYear = computed(() => Math.min(yearFrom.value, yearTo.value))
const maxSelectedYear = computed(() => Math.max(yearFrom.value, yearTo.value))

const activeEra = computed(() =>
  lockedEraId.value ? getEraById(lockedEraId.value) : resolveEraForYear(minSelectedYear.value),
)

const ERA_TICKS = [1880, 1910, 1940, 1970, 1990, 2000].map((yr) => ({
  year: yr,
  label: yr === 2000 ? '2000+' : String(yr),
  pct: ((yr - TIMELINE_MIN) / (TIMELINE_MAX - TIMELINE_MIN)) * 100,
}))

function persistLockedEra(id: CartoEraId | null) {
  lockedEraId.value = id
  if (import.meta.client) {
    try {
      if (id) localStorage.setItem(LOCKED_ERA_STORAGE_KEY, id)
      else localStorage.removeItem(LOCKED_ERA_STORAGE_KEY)
    } catch {}
  }
}

function toggleModernQuick() {
  if (lockedEraId.value === '2000') {
    persistLockedEra(null)
  } else {
    persistLockedEra('2000')
  }
}

function pickEraOption(eraId: CartoEraId) {
  if (lockedEraId.value) {
    persistLockedEra(eraId)
    return
  }
  const meta = getEraById(eraId)
  yearFrom.value = meta.minYear
  if (yearTo.value < meta.minYear) {
    yearTo.value = TIMELINE_MAX
  }
}

function setPatina(level: PatinaLevel) {
  patinaLevel.value = level
  if (import.meta.client) {
    try {
      localStorage.setItem(PATINA_STORAGE_KEY, level)
    } catch {}
  }
}

// Buscador de lugares (Photon)
const searchQuery = ref('')
const searchResults = ref<GeocodeResult[]>([])
const searchLoading = ref(false)
const searchOpen = ref(false)
const searchError = ref<string | null>(null)
let searchTimer: ReturnType<typeof setTimeout> | null = null

watch(searchQuery, (val) => {
  if (searchTimer) clearTimeout(searchTimer)
  const q = val.trim()
  searchError.value = null
  if (q.length < 2) {
    searchResults.value = []
    searchOpen.value = false
    searchLoading.value = false
    return
  }
  searchLoading.value = true
  searchOpen.value = true
  searchTimer = setTimeout(async () => {
    try {
      const center = mapRef.value?.getCenter()
      const res = await $fetch<{ results: GeocodeResult[] }>('/api/geocode', {
        query: {
          q,
          ...(center ? { lat: center.lat.toFixed(3), lng: center.lng.toFixed(3) } : {}),
        },
      })
      searchResults.value = res.results
    } catch {
      searchResults.value = []
      searchError.value = 'No se pudo conectar al buscador de direcciones.'
    } finally {
      searchLoading.value = false
    }
  }, 320)
})

function selectSearchResult(res: GeocodeResult) {
  searchOpen.value = false
  searchQuery.value = res.label
  mapRef.value?.flyTo(res.lng, res.lat, res.zoom)
}

// Foto seleccionada (sincronizada con /?foto=id)
const initialPhotoId = typeof route.query.foto === 'string' ? route.query.foto : null
const selectedPhotoId = ref<string | null>(initialPhotoId)
const pendingInitialFly = ref(Boolean(initialPhotoId))
const pendingInitialSuggest = ref(route.query.sugerir === '1' && Boolean(initialPhotoId))
const drawerRef = ref<{ refreshSuggestions: () => Promise<void> } | null>(null)

// Propuestas comunitarias de ubicación (modo mira + vista previa en mapa)
const suggestingPhoto = ref<PhotoDetail | null>(null)
const previewedSuggestion = ref<{
  photo: PhotoDetail
  suggestion: PublicLocationSuggestion
} | null>(null)
const previewedHistoryMove = ref<PhotoHistoryEntry | null>(null)

const isMapPlacingMode = computed(
  () => (uploadActive.value && uploadStep.value === 1) || Boolean(suggestingPhoto.value),
)

const mapComparisonOverlay = computed<MapComparisonOverlay | null>(() => {
  if (suggestingPhoto.value) {
    return {
      fromLat: suggestingPhoto.value.lat,
      fromLng: suggestingPhoto.value.lng,
      toLat: uploadCoords.value.lat,
      toLng: uploadCoords.value.lng,
      showTargetMarker: false,
    }
  }
  if (previewedSuggestion.value) {
    return {
      fromLat: previewedSuggestion.value.photo.lat,
      fromLng: previewedSuggestion.value.photo.lng,
      toLat: previewedSuggestion.value.suggestion.proposedLat,
      toLng: previewedSuggestion.value.suggestion.proposedLng,
      showTargetMarker: true,
    }
  }
  if (
    previewedHistoryMove.value &&
    typeof previewedHistoryMove.value.prevLat === 'number' &&
    typeof previewedHistoryMove.value.prevLng === 'number' &&
    typeof previewedHistoryMove.value.newLat === 'number' &&
    typeof previewedHistoryMove.value.newLng === 'number'
  ) {
    return {
      fromLat: previewedHistoryMove.value.newLat,
      fromLng: previewedHistoryMove.value.newLng,
      toLat: previewedHistoryMove.value.prevLat,
      toLng: previewedHistoryMove.value.prevLng,
      showTargetMarker: true,
    }
  }
  return null
})

// Flujo de subida (todo desde el mapa)
const uploadActive = ref(false)
const uploadStep = ref<1 | 2 | 3>(1)
const uploadCoords = ref({ lat: MAP_CONFIG.center[1], lng: MAP_CONFIG.center[0] })
const stagedFile = ref<File | null>(null)
const dragActive = ref(false)
let dragDepth = 0

function toDms(deg: number, pos: string, neg: string): string {
  const hem = deg >= 0 ? pos : neg
  const abs = Math.abs(deg)
  const d = Math.floor(abs)
  const mf = (abs - d) * 60
  const m = Math.floor(mf)
  const s = Math.round((mf - m) * 60)
  return `${d}°${String(m).padStart(2, '0')}'${String(s).padStart(2, '0')}" ${hem}`
}

const dmsLabel = computed(
  () => `${toDms(uploadCoords.value.lat, 'N', 'S')} · ${toDms(uploadCoords.value.lng, 'E', 'O')}`,
)

// Menú contextual (clic derecho)
const contextMenu = ref<{ x: number; y: number; lat: number; lng: number } | null>(null)

// Modales y toast
const myUploadsOpen = ref(false)
const helpOpen = ref(false)
const toastMessage = ref<string | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | null = null

function showToast(msg: string) {
  toastMessage.value = msg
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toastMessage.value = null
  }, 3600)
}

const queryParams = computed(() => {
  const params: Record<string, string | number> = {}
  if (selectedCategory.value) params.category = selectedCategory.value
  if (minSelectedYear.value > TIMELINE_MIN) params.yearFrom = minSelectedYear.value
  if (maxSelectedYear.value < TIMELINE_MAX) params.yearTo = maxSelectedYear.value
  if (activeBbox.value) params.bbox = activeBbox.value
  return params
})

const { data: rawGeojson, pending, refresh: refreshPhotos } = useFetch('/api/photos', {
  query: queryParams,
})

const { data: health, refresh: refreshHealth } = useFetch<HealthResponse>('/api/health')

const geojsonData = computed<PhotoFeatureCollection>(
  () => rawGeojson.value ?? { type: 'FeatureCollection', features: [] },
)

const visibleCount = computed(() => geojsonData.value.features.length)
const isTimelineFiltered = computed(
  () => minSelectedYear.value > TIMELINE_MIN || maxSelectedYear.value < TIMELINE_MAX,
)

const timelineFillStyle = computed(() => {
  const span = TIMELINE_MAX - TIMELINE_MIN
  return {
    left: `${((minSelectedYear.value - TIMELINE_MIN) / span) * 100}%`,
    right: `${100 - ((maxSelectedYear.value - TIMELINE_MIN) / span) * 100}%`,
  }
})

watch(geojsonData, (col) => {
  pruneApproved(new Set(col.features.map((f) => f.properties.id)))
})

watch(selectedPhotoId, (id) => {
  previewedSuggestion.value = null
  previewedHistoryMove.value = null
  const current = typeof route.query.foto === 'string' ? route.query.foto : null
  if (id !== current) {
    router.replace({
      query: id
        ? { ...route.query, foto: id, sugerir: undefined }
        : { ...route.query, foto: undefined, sugerir: undefined },
    })
  }
})

function handlePhotoLoaded(photo: PhotoDetail) {
  if (pendingInitialFly.value) {
    pendingInitialFly.value = false
    mapRef.value?.flyTo(photo.lng, photo.lat, 15)
  }
  if (pendingInitialSuggest.value) {
    pendingInitialSuggest.value = false
    startLocationSuggestion(photo)
  }
}

function startLocationSuggestion(photo: PhotoDetail) {
  uploadActive.value = false
  previewedSuggestion.value = null
  contextMenu.value = null
  filtersOpen.value = false
  searchOpen.value = false
  suggestingPhoto.value = photo
  selectedPhotoId.value = null
  uploadCoords.value = { lat: photo.lat, lng: photo.lng }
  mapRef.value?.flyTo(photo.lng, photo.lat, 15)
}

function cancelLocationSuggestion() {
  const prev = suggestingPhoto.value
  suggestingPhoto.value = null
  if (prev) {
    selectedPhotoId.value = prev.id
  }
}

async function handleSuggestionSubmitted(message: string) {
  const prev = suggestingPhoto.value
  suggestingPhoto.value = null
  showToast(message)
  if (prev) {
    selectedPhotoId.value = prev.id
    await nextTick()
    drawerRef.value?.refreshSuggestions()
  }
}

function handlePreviewSuggestion(payload: {
  photo: PhotoDetail
  suggestion: PublicLocationSuggestion | null
}) {
  previewedHistoryMove.value = null
  if (!payload.suggestion) {
    previewedSuggestion.value = null
    return
  }
  previewedSuggestion.value = { photo: payload.photo, suggestion: payload.suggestion }
  mapRef.value?.flyTo(payload.suggestion.proposedLng, payload.suggestion.proposedLat, 15)
}

function handlePreviewHistoryMove(entry: PhotoHistoryEntry | null) {
  previewedSuggestion.value = null
  previewedHistoryMove.value = entry
  if (entry && typeof entry.prevLat === 'number' && typeof entry.prevLng === 'number') {
    mapRef.value?.flyTo(entry.prevLng, entry.prevLat, 14)
  }
}

function handleSurpriseMe() {
  const list = geojsonData.value.features
  if (list.length === 0) {
    showToast('No hay fotos visibles con los filtros actuales.')
    return
  }
  const candidates = list.filter((f) => f.properties.id !== selectedPhotoId.value)
  const pool = candidates.length > 0 ? candidates : list
  const pick = pool[Math.floor(Math.random() * pool.length)]
  if (!pick) return
  const [lng, lat] = pick.geometry.coordinates
  mapRef.value?.flyTo(lng, lat, 15)
  selectedPhotoId.value = pick.properties.id
}

function openUploadFlow(file: File | null = null) {
  contextMenu.value = null
  filtersOpen.value = false
  searchOpen.value = false
  selectedPhotoId.value = null
  stagedFile.value = file
  uploadCoords.value = mapRef.value?.getCenter() ?? {
    lat: MAP_CONFIG.center[1],
    lng: MAP_CONFIG.center[0],
  }
  uploadStep.value = 1
  uploadActive.value = true
}

function handleContextUpload(payload: { lat: number; lng: number; x: number; y: number }) {
  if (uploadActive.value) return
  contextMenu.value = payload
}

function uploadAtContextPoint() {
  if (!contextMenu.value) return
  const { lat, lng } = contextMenu.value
  contextMenu.value = null
  mapRef.value?.flyTo(lng, lat)
  openUploadFlow(null)
  uploadCoords.value = { lat, lng }
}

function handleSubmitted(upload: LocalPendingUpload) {
  uploadActive.value = false
  stagedFile.value = null
  addUpload(upload)
  refreshHealth()
  mapRef.value?.flyTo(upload.lng, upload.lat, 15)
  showToast('¡Gracias! Tu foto quedó marcada en el mapa como "En revisión".')
}

function handleLocateMe() {
  if (!import.meta.client || !navigator.geolocation) {
    showToast('Tu navegador no soporta geolocalización.')
    return
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      mapRef.value?.flyTo(pos.coords.longitude, pos.coords.latitude, 15)
    },
    () => {
      showToast('No pudimos obtener tu ubicación. Revisa los permisos del navegador.')
    },
    { enableHighAccuracy: true, timeout: 8000 },
  )
}

function openMyUploadItem(item: LocalPendingUpload) {
  mapRef.value?.flyTo(item.lng, item.lat, 15)
  if (item.status === 'approved') {
    selectedPhotoId.value = item.id
  }
  myUploadsOpen.value = false
}

function resetTimeline() {
  yearFrom.value = TIMELINE_MIN
  yearTo.value = TIMELINE_MAX
}

function closePopovers() {
  contextMenu.value = null
  searchOpen.value = false
  filtersOpen.value = false
}

// Drag & drop de imagen sobre el mapa
function onDragEnter(e: DragEvent) {
  if (e.dataTransfer?.types?.includes('Files')) {
    dragDepth++
    dragActive.value = true
  }
}

function onDragLeave() {
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) dragActive.value = false
}

function onDrop(e: DragEvent) {
  dragDepth = 0
  dragActive.value = false
  const file = e.dataTransfer?.files?.[0]
  if (!file || !file.type.startsWith('image/')) return
  if (file.size > MAX_RAW_FILE_BYTES) {
    showToast('La imagen supera el límite de 15 MB antes de comprimir.')
    return
  }
  openUploadFlow(file)
}

async function refreshOnFocus() {
  const changed = await syncStatuses()
  if (changed) {
    refreshPhotos()
    refreshHealth()
  }
}

onMounted(() => {
  try {
    const savedEra = localStorage.getItem(LOCKED_ERA_STORAGE_KEY)
    if (savedEra && CARTO_ERAS.some((e) => e.id === savedEra)) {
      lockedEraId.value = savedEra as CartoEraId
    }
    const savedPatina = localStorage.getItem(PATINA_STORAGE_KEY)
    if (savedPatina === 'suave' || savedPatina === 'media' || savedPatina === 'antigua') {
      patinaLevel.value = savedPatina
    }
  } catch {}

  loadLocalUploads()
  syncStatuses()
  window.addEventListener('focus', refreshOnFocus)
})

onBeforeUnmount(() => {
  if (toastTimer) clearTimeout(toastTimer)
  if (searchTimer) clearTimeout(searchTimer)
  if (import.meta.client) {
    window.removeEventListener('focus', refreshOnFocus)
  }
})
</script>

<template>
  <main
    class="locuz-shell relative h-screen w-screen overflow-hidden"
    :data-era="activeEra.id"
    :data-patina="patinaLevel"
    :style="{ '--era-accent': activeEra.accent, '--era-bg': activeEra.surfaceBg }"
    @click="closePopovers"
    @dragenter.prevent="onDragEnter"
    @dragover.prevent
    @dragleave="onDragLeave"
    @drop.prevent="onDrop"
  >
    <!-- Mapa a pantalla completa con 6 épocas cartográficas (1880 – 2000+) -->
    <ClientOnly>
      <MapHistoricMap
        ref="mapRef"
        :geojson="geojsonData"
        :selected-id="selectedPhotoId ?? suggestingPhoto?.id ?? null"
        :local-uploads="pendingLocalUploads"
        :placing="isMapPlacingMode"
        :comparison="mapComparisonOverlay"
        :era-id="activeEra.id"
        @select-photo="(id) => (selectedPhotoId = id)"
        @select-local-upload="(u) => showToast(`&quot;${u.title}&quot; (${u.yearApprox}) está en revisión. Solo tú la ves en este dispositivo.`)"
        @bounds-change="(bbox) => (activeBbox = bbox)"
        @center-change="(c) => (uploadCoords = c)"
        @context-upload="handleContextUpload"
        @locate="handleLocateMe"
      />
      <template #fallback>
        <div class="locuz-serif flex h-full w-full items-center justify-center bg-[#efe4cc] text-sm italic text-[#544639]">
          Cargando plano histórico…
        </div>
      </template>
    </ClientOnly>

    <!-- ================================================================
         SOPORTES FÍSICOS Y MARCOS SEGÚN LA ÉPOCA ACTIVA (0 interferencia)
         ================================================================ -->

    <!-- 1880–1909: Litografía en papel algodón, dobleces clásicos, foxing y neatline grabada -->
    <template v-if="activeEra.frameType === 'neatline'">
      <div class="locuz-grain pointer-events-none absolute inset-0 z-10" />
      <div class="locuz-patina pointer-events-none absolute inset-0 z-10" />
      <div class="locuz-folds pointer-events-none absolute inset-0 z-10">
        <div class="locuz-fold-v" style="left: 33.33%;" />
        <div class="locuz-fold-v" style="left: 66.66%;" />
        <div class="locuz-fold-h" style="top: 50%;" />
        <div class="locuz-fold-knot" style="left: 33.33%; top: 50%;" />
        <div class="locuz-fold-knot" style="left: 66.66%; top: 50%;" />
      </div>
      <svg
        class="locuz-foxing pointer-events-none absolute inset-0 z-10 h-full w-full"
        preserveAspectRatio="none"
        viewBox="0 0 1440 900"
        aria-hidden="true"
      >
        <defs>
          <filter id="locuz-soft-stain" x="-20%" y="-20%" width="140%" height="140%">
            <feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="3" seed="7" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="18" />
          </filter>
        </defs>
        <g filter="url(#locuz-soft-stain)" fill="#8b6232" opacity="0.09">
          <ellipse cx="95" cy="110" rx="130" ry="75" />
          <ellipse cx="1355" cy="140" rx="115" ry="90" />
          <ellipse cx="140" cy="805" rx="150" ry="85" />
          <ellipse cx="1290" cy="790" rx="140" ry="80" />
        </g>
        <g fill="#7d4f22">
          <circle cx="46" cy="162" r="1.8" opacity="0.34" />
          <circle cx="62" cy="176" r="1.1" opacity="0.28" />
          <circle cx="88" cy="92" r="2.2" opacity="0.22" />
          <circle cx="38" cy="422" r="2.1" opacity="0.26" />
          <circle cx="74" cy="692" r="2.4" opacity="0.24" />
          <circle cx="164" cy="846" r="1.9" opacity="0.26" />
          <circle cx="476" cy="446" r="1.6" opacity="0.22" />
          <circle cx="964" cy="454" r="1.8" opacity="0.22" />
          <circle cx="1364" cy="88" r="2.3" opacity="0.24" />
          <circle cx="1404" cy="318" r="1.9" opacity="0.28" />
          <circle cx="1352" cy="788" r="1.5" opacity="0.3" />
          <circle cx="1298" cy="852" r="2.2" opacity="0.22" />
        </g>
      </svg>

      <div class="pointer-events-none absolute inset-2 z-10 hidden sm:block">
        <svg class="block h-full w-full" preserveAspectRatio="none" viewBox="0 0 1000 1000" aria-hidden="true">
          <defs>
            <filter id="locuz-ink-wear" x="-2%" y="-2%" width="104%" height="104%">
              <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="11" result="n" />
              <feDisplacementMap in="SourceGraphic" in2="n" scale="2.2" />
            </filter>
          </defs>
          <g filter="url(#locuz-ink-wear)" fill="none" stroke="#6e5d4b">
            <rect x="2" y="2" width="996" height="996" stroke-width="2.6" opacity="0.88" />
            <rect x="9" y="9" width="982" height="982" stroke-width="1.1" opacity="0.68" />
            <line x1="250" y1="2" x2="250" y2="9" stroke-width="1.4" opacity="0.7" />
            <line x1="500" y1="2" x2="500" y2="9" stroke-width="1.4" opacity="0.7" />
            <line x1="750" y1="2" x2="750" y2="9" stroke-width="1.4" opacity="0.7" />
            <line x1="250" y1="991" x2="250" y2="998" stroke-width="1.4" opacity="0.7" />
            <line x1="500" y1="991" x2="500" y2="998" stroke-width="1.4" opacity="0.7" />
            <line x1="750" y1="991" x2="750" y2="998" stroke-width="1.4" opacity="0.7" />
          </g>
        </svg>
        <div class="locuz-dms absolute -top-[10px] left-1/2 -translate-x-1/2 px-3 py-0.5 font-mono text-xs tracking-wider tabular-nums">
          {{ dmsLabel }}
        </div>
      </div>
    </template>

    <!-- 1910–1939: Plano entelado (4x3) y marco geométrico Art Déco -->
    <template v-else-if="activeEra.frameType === 'artdeco'">
      <div class="locuz-grain pointer-events-none absolute inset-0 z-10 opacity-12" />
      <div class="locuz-patina-soft pointer-events-none absolute inset-0 z-10" />
      <div class="pointer-events-none absolute inset-0 z-10 opacity-40">
        <div class="locuz-fold-v" style="left: 25%;" />
        <div class="locuz-fold-v" style="left: 50%;" />
        <div class="locuz-fold-v" style="left: 75%;" />
        <div class="locuz-fold-h" style="top: 33.33%;" />
        <div class="locuz-fold-h" style="top: 66.66%;" />
      </div>
      <div class="pointer-events-none absolute inset-2.5 z-10 hidden sm:block">
        <svg class="block h-full w-full" preserveAspectRatio="none" viewBox="0 0 1000 1000" aria-hidden="true">
          <rect x="2" y="2" width="996" height="996" fill="none" stroke="#2c241e" stroke-width="2.4" opacity="0.82" />
          <rect x="9" y="9" width="982" height="982" fill="none" stroke="#b38840" stroke-width="1.3" opacity="0.85" />
          <path d="M2,28 H20 V20 H28 V2 M998,28 H980 V20 H972 V2 M2,972 H20 V980 H28 V998 M998,972 H980 V980 H972 V998" fill="none" stroke="#2c241e" stroke-width="2.4" />
        </svg>
        <div class="locuz-dms absolute -top-[10px] left-1/2 -translate-x-1/2 px-3 py-0.5 font-mono text-[11px] tracking-[0.14em] uppercase tabular-nums">
          PLANO · {{ dmsLabel }}
        </div>
      </div>
    </template>

    <!-- 1940–1969: Mapa carretero plegado en acordeón (Pemex / Esso / Roji temprana) -->
    <template v-else-if="activeEra.frameType === 'roadfold'">
      <div class="pointer-events-none absolute inset-0 z-10 opacity-45">
        <div class="locuz-fold-v" style="left: 20%;" />
        <div class="locuz-fold-v" style="left: 40%;" />
        <div class="locuz-fold-v" style="left: 60%;" />
        <div class="locuz-fold-v" style="left: 80%;" />
        <div class="locuz-fold-h" style="top: 50%;" />
      </div>
      <div class="pointer-events-none absolute inset-2 z-10 hidden border-2 border-[#c92e24]/75 sm:block">
        <div class="absolute inset-x-0 -top-2.5 flex justify-around px-10 font-mono text-[10px] font-bold text-[#c92e24]">
          <span v-for="col in ['A', 'B', 'C', 'D', 'E']" :key="col" class="bg-[#f8f3e3] px-1.5">{{ col }}</span>
        </div>
        <div class="absolute inset-y-0 -left-2 flex flex-col justify-around py-10 font-mono text-[10px] font-bold text-[#c92e24]">
          <span v-for="row in ['1', '2', '3']" :key="row" class="bg-[#f8f3e3] py-0.5">{{ row }}</span>
        </div>
      </div>
    </template>

    <!-- 1970–1989: Cuadrícula alfanumérica completa Guía Roji (A1–F4) -->
    <template v-else-if="activeEra.frameType === 'atlasgrid'">
      <div class="locuz-grid-lines pointer-events-none absolute inset-5 z-10 hidden sm:block" />
      <div class="pointer-events-none absolute inset-0 z-10 hidden sm:block">
        <div class="absolute inset-x-5 top-0 flex h-5 items-center justify-around border-b border-[#cc2920] bg-[#faf6ea]/95 font-mono text-[10px] font-bold text-[#cc2920]">
          <span v-for="col in ['A', 'B', 'C', 'D', 'E', 'F']" :key="`t-${col}`">{{ col }}</span>
        </div>
        <div class="absolute inset-x-5 bottom-0 flex h-5 items-center justify-around border-t border-[#cc2920] bg-[#faf6ea]/95 font-mono text-[10px] font-bold text-[#cc2920]">
          <span v-for="col in ['A', 'B', 'C', 'D', 'E', 'F']" :key="`b-${col}`">{{ col }}</span>
        </div>
        <div class="absolute inset-y-5 left-0 flex w-5 flex-col items-center justify-around border-r border-[#cc2920] bg-[#faf6ea]/95 font-mono text-[10px] font-bold text-[#cc2920]">
          <span v-for="row in ['1', '2', '3', '4']" :key="`l-${row}`">{{ row }}</span>
        </div>
        <div class="absolute inset-y-5 right-0 flex w-5 flex-col items-center justify-around border-l border-[#cc2920] bg-[#faf6ea]/95 font-mono text-[10px] font-bold text-[#cc2920]">
          <span v-for="row in ['1', '2', '3', '4']" :key="`r-${row}`">{{ row }}</span>
        </div>
        <div class="absolute top-0 left-0 h-5 w-5 bg-[#cc2920]" />
        <div class="absolute top-0 right-0 h-5 w-5 bg-[#cc2920]" />
        <div class="absolute bottom-0 left-0 h-5 w-5 bg-[#cc2920]" />
        <div class="absolute right-0 bottom-0 h-5 w-5 bg-[#cc2920]" />
      </div>
    </template>

    <!-- 1990–1999: Guía Roji 90s full-color impresa (limpia, sin papel viejo) -->
    <template v-else-if="activeEra.frameType === 'print90s'">
      <div class="locuz-grid-lines-90s pointer-events-none absolute inset-4 z-10 hidden sm:block" />
      <div class="pointer-events-none absolute inset-0 z-10 hidden sm:block">
        <div class="absolute inset-x-4 top-0 flex h-4 items-center justify-around border-b border-[#b81f2d]/70 bg-white/95 font-mono text-[10px] font-semibold text-[#334155]">
          <span v-for="col in ['A', 'B', 'C', 'D', 'E', 'F']" :key="`90t-${col}`">{{ col }}</span>
        </div>
        <div class="absolute inset-x-4 bottom-0 flex h-4 items-center justify-around border-t border-[#b81f2d]/70 bg-white/95 font-mono text-[10px] font-semibold text-[#334155]">
          <span v-for="col in ['A', 'B', 'C', 'D', 'E', 'F']" :key="`90b-${col}`">{{ col }}</span>
        </div>
        <div class="absolute inset-y-4 left-0 flex w-4 flex-col items-center justify-around border-r border-[#b81f2d]/70 bg-white/95 font-mono text-[10px] font-semibold text-[#334155]">
          <span v-for="row in ['1', '2', '3', '4']" :key="`90l-${row}`">{{ row }}</span>
        </div>
        <div class="absolute inset-y-4 right-0 flex w-4 flex-col items-center justify-around border-l border-[#b81f2d]/70 bg-white/95 font-mono text-[10px] font-semibold text-[#334155]">
          <span v-for="row in ['1', '2', '3', '4']" :key="`90r-${row}`">{{ row }}</span>
        </div>
      </div>
    </template>

    <!-- ================================================================
         BARRA SUPERIOR FLOTANTE
         ================================================================ -->
    <header class="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 sm:p-7">
      <!-- Izquierda: Cartucho Locuz + Buscador Photon + Signos/Filtros -->
      <div class="pointer-events-auto relative flex w-full max-w-[470px] min-w-0 flex-col items-start gap-2">
        <div
          class="locuz-panel locuz-panel-framed flex w-full items-center gap-2.5 px-3.5 py-2.5"
          @click.stop
        >
          <button
            type="button"
            class="flex shrink-0 items-center gap-2 border-r border-current/20 pr-3 text-left"
            title="Centrar vista inicial"
            @click="mapRef?.flyTo(MAP_CONFIG.center[0], MAP_CONFIG.center[1], MAP_CONFIG.zoom)"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" :stroke="activeEra.accent" stroke-width="1.4" />
              <polygon points="12,3.5 14.2,11.2 12,9.8 9.8,11.2" :fill="activeEra.accent" />
              <polygon points="12,20.5 14.2,12.8 12,14.2 9.8,12.8" fill="#544639" />
            </svg>
            <div>
              <h1 class="locuz-brand block text-base leading-none font-bold tracking-[0.15em] uppercase">
                LOCUZ
              </h1>
              <span class="mt-0.5 hidden text-[10px] leading-none opacity-70 sm:block">
                {{ activeEra.shortName }}
              </span>
            </div>
          </button>

          <input
            v-model="searchQuery"
            type="search"
            placeholder="Busca calle, plaza o ciudad…"
            aria-label="Buscar ciudad, calle o lugar"
            class="w-full min-w-0 border-b border-current/25 bg-transparent pb-0.5 text-sm placeholder:opacity-55 focus:outline-none"
            @focus="searchOpen = searchResults.length > 0"
            @keydown.escape="searchOpen = false"
          />

          <button
            type="button"
            class="flex shrink-0 items-center gap-1.5 border border-current/35 bg-black/5 px-2.5 py-1.5 text-xs font-semibold tracking-wider uppercase transition hover:bg-black/10"
            :aria-expanded="filtersOpen"
            @click="filtersOpen = !filtersOpen; searchOpen = false"
          >
            <span>Signos</span>
            <span
              v-if="selectedCategory"
              class="px-1.5 py-0.5 text-[10px] leading-none text-[#fbf6ed]"
              :style="{ backgroundColor: activeEra.accent }"
            >
              1
            </span>
          </button>
        </div>

        <!-- Resultados del buscador Photon -->
        <div
          v-if="searchOpen"
          class="locuz-panel w-full overflow-hidden py-1 text-sm"
          @click.stop
        >
          <p v-if="searchLoading" class="px-3.5 py-2.5 text-xs opacity-65">
            Buscando lugares…
          </p>
          <p v-else-if="searchError" class="px-3.5 py-2.5 text-xs" :style="{ color: activeEra.accent }">
            {{ searchError }}
          </p>
          <p v-else-if="searchResults.length === 0" class="px-3.5 py-2.5 text-xs italic opacity-65">
            Sin coincidencias para "{{ searchQuery.trim() }}".
          </p>
          <template v-else>
            <button
              v-for="(res, idx) in searchResults"
              :key="`${res.lat}-${res.lng}-${idx}`"
              type="button"
              class="flex w-full items-start justify-between gap-2 px-3.5 py-2 text-left transition hover:bg-black/5"
              @click="selectSearchResult(res)"
            >
              <div class="min-w-0">
                <p class="locuz-brand truncate text-sm font-semibold">{{ res.label }}</p>
                <p v-if="res.subtitle" class="truncate text-xs opacity-65">{{ res.subtitle }}</p>
              </div>
              <span
                v-if="res.countryCode"
                class="mt-0.5 shrink-0 border border-current/20 bg-black/5 px-1.5 py-0.5 font-mono text-[10px] font-semibold opacity-75"
              >
                {{ res.countryCode }}
              </span>
            </button>
            <p class="border-t border-current/15 px-3.5 py-1 text-[10px] opacity-60">
              Búsqueda por Photon · datos © OpenStreetMap
            </p>
          </template>
        </div>

        <!-- Popover Explicación de los signos (categorías, épocas cartográficas y pátina) -->
        <div
          v-if="filtersOpen"
          class="locuz-panel locuz-panel-framed w-[340px] max-w-full space-y-3 p-4 text-xs"
          @click.stop
        >
          <div class="flex items-center justify-between border-b border-current/20 pb-2">
            <span class="locuz-brand font-bold tracking-[0.14em] uppercase">
              Explicación de los signos
            </span>
            <button
              v-if="selectedCategory"
              type="button"
              class="font-semibold uppercase hover:underline"
              :style="{ color: activeEra.accent }"
              @click="selectedCategory = ''"
            >
              Limpiar
            </button>
          </div>

          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="cat in PHOTO_CATEGORIES"
              :key="cat"
              type="button"
              class="border px-2.5 py-1 text-xs font-semibold transition"
              :style="
                selectedCategory === cat
                  ? { borderColor: activeEra.accent, backgroundColor: activeEra.accent, color: '#fbf6ed' }
                  : undefined
              "
              :class="selectedCategory === cat ? '' : 'border-current/30 bg-black/5 hover:bg-black/10'"
              @click="selectedCategory = selectedCategory === cat ? '' : cat"
            >
              {{ PHOTO_CATEGORY_LABELS[cat] }}
            </button>
          </div>

          <div class="flex items-center justify-between border-t border-current/20 pt-2.5 text-[11px] opacity-80">
            <span class="font-semibold tracking-wider uppercase">Tinta por época</span>
            <span class="flex items-center gap-2 tabular-nums">
              <span class="inline-flex items-center gap-1"><i class="inline-block h-2.5 w-2.5 rounded-full bg-[#3d2818]" />≤1900</span>
              <span class="inline-flex items-center gap-1"><i class="inline-block h-2.5 w-2.5 rounded-full bg-[#8f2d1f]" />01–59</span>
              <span class="inline-flex items-center gap-1"><i class="inline-block h-2.5 w-2.5 rounded-full bg-[#a56822]" />60+</span>
            </span>
          </div>

          <!-- Cartografía por época (Auto según escala o época fijada) -->
          <div class="space-y-2 border-t border-current/20 pt-2.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] font-semibold tracking-wider uppercase opacity-75">
                Cartografía por época
              </span>
              <button
                type="button"
                class="text-[11px] font-semibold uppercase hover:underline"
                :style="{ color: activeEra.accent }"
                @click="persistLockedEra(lockedEraId ? null : activeEra.id)"
              >
                {{ lockedEraId ? 'Volver a Auto' : 'Fijar actual' }}
              </button>
            </div>

            <div class="flex flex-wrap gap-1">
              <button
                type="button"
                class="border px-2 py-0.5 text-[11px] font-semibold transition"
                :style="
                  !lockedEraId
                    ? { borderColor: activeEra.accent, backgroundColor: activeEra.accent, color: '#fbf6ed' }
                    : undefined
                "
                :class="lockedEraId ? 'border-current/25 opacity-75 hover:opacity-100' : ''"
                @click="persistLockedEra(null)"
              >
                Auto
              </button>
              <button
                v-for="era in CARTO_ERAS"
                :key="era.id"
                type="button"
                class="border px-1.5 py-0.5 font-mono text-[11px] font-semibold transition"
                :style="
                  activeEra.id === era.id
                    ? { borderColor: era.accent, backgroundColor: era.accent, color: '#fbf6ed' }
                    : undefined
                "
                :class="activeEra.id === era.id ? '' : 'border-current/25 opacity-75 hover:opacity-100'"
                :title="`${era.rangeLabel} · ${era.title}`"
                @click="pickEraOption(era.id)"
              >
                {{ era.id === '2000' ? '2000+' : era.id }}
              </button>
            </div>

            <p class="text-[11px] leading-snug opacity-70">
              <strong :style="{ color: activeEra.accent }">{{ activeEra.rangeLabel }}</strong> ·
              {{ activeEra.title }}
            </p>

            <div v-if="activeEra.hasPatina" class="flex items-center justify-between gap-2 pt-1">
              <span class="text-[11px] font-semibold tracking-wider uppercase opacity-75">
                Pátina del papel
              </span>
              <div class="flex items-center gap-1 border border-current/25 bg-black/5 p-0.5">
                <button
                  v-for="lvl in (['suave', 'media', 'antigua'] as const)"
                  :key="lvl"
                  type="button"
                  class="px-2 py-0.5 text-[11px] font-semibold capitalize transition"
                  :style="patinaLevel === lvl ? { backgroundColor: activeEra.accent, color: '#fbf6ed' } : undefined"
                  @click="setPatina(lvl)"
                >
                  {{ lvl }}
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Contador + acceso rápido a Mapa moderno / Auto por épocas -->
        <div class="flex flex-wrap items-center gap-1.5 text-xs">
          <div class="locuz-panel px-2.5 py-1 font-medium tabular-nums">
            <span class="opacity-75">{{ MAP_CONFIG.countryName }} · </span>
            <span v-if="pending" class="italic opacity-70">cargando…</span>
            <span v-else><strong>{{ visibleCount }}</strong> fotos visibles</span>
            <span v-if="health?.counts.pending" :style="{ color: activeEra.accent }">
              · {{ health.counts.pending }} en revisión
            </span>
          </div>

          <button
            type="button"
            class="locuz-panel px-2.5 py-1 font-semibold transition hover:bg-black/5"
            :style="{ color: activeEra.accent }"
            @click.stop="toggleModernQuick"
          >
            {{ lockedEraId === '2000' ? 'Auto por épocas' : 'Mapa moderno' }}
          </button>

          <button
            v-if="lockedEraId && lockedEraId !== '2000'"
            type="button"
            class="locuz-panel px-2 py-1 text-[11px] font-semibold opacity-80 hover:opacity-100"
            @click.stop="persistLockedEra(null)"
          >
            Fijado: {{ activeEra.id }} ✕
          </button>
        </div>
      </div>

      <!-- Derecha: Mis envíos + Subir foto -->
      <div class="pointer-events-auto flex shrink-0 items-center gap-2">
        <button
          v-if="localUploads.length > 0"
          type="button"
          class="locuz-panel flex items-center gap-1.5 px-3 py-2 text-xs font-semibold tracking-wider uppercase transition hover:bg-black/5"
          @click="myUploadsOpen = true; syncStatuses()"
        >
          <span class="hidden sm:inline">Mis envíos</span>
          <span
            class="px-1.5 py-0.5 text-[11px] leading-none text-[#fbf6ed] tabular-nums"
            :style="{ backgroundColor: activeEra.accent }"
          >
            {{ localUploads.length }}
          </span>
        </button>

        <button
          type="button"
          class="flex items-center gap-1.5 border border-black/25 px-3.5 py-2 text-xs font-semibold tracking-wider text-[#fbf6ed] uppercase shadow-md transition hover:brightness-90 sm:px-4"
          :class="activeEra.isModern ? 'rounded-xl' : 'rounded-[3px]'"
          :style="{ backgroundColor: activeEra.accent }"
          @click="openUploadFlow(null)"
        >
          <span aria-hidden="true" class="text-sm leading-none">+</span>
          <span class="hidden sm:inline">Subir foto</span>
        </button>
      </div>
    </header>

    <!-- Abajo izquierda (encima de la escala métrica): Ayuda (?) y Sorpréndeme -->
    <div
      v-if="!uploadActive && !suggestingPhoto"
      class="pointer-events-auto fixed bottom-16 left-5 z-20 flex items-center gap-1.5 sm:bottom-16 sm:left-7"
    >
      <button
        type="button"
        title="Sobre Locuz y privacidad"
        aria-label="Sobre Locuz y privacidad"
        class="locuz-panel locuz-brand flex h-9 w-9 items-center justify-center text-sm font-bold transition hover:bg-black/5"
        @click.stop="helpOpen = true"
      >
        ?
      </button>
      <button
        type="button"
        title="Viajar a una foto aleatoria"
        class="locuz-panel flex h-9 items-center gap-1.5 px-3 text-xs font-semibold tracking-wider uppercase transition hover:bg-black/5"
        @click.stop="handleSurpriseMe"
      >
        <span aria-hidden="true" :style="{ color: activeEra.accent }">✦</span>
        <span class="hidden md:inline">Sorpréndeme</span>
      </button>
    </div>

    <!-- Regla cronológica graduada con marcas de época (abajo centro, oculta durante subida o propuesta) -->
    <div
      v-if="!uploadActive && !suggestingPhoto"
      class="pointer-events-none fixed bottom-6 left-1/2 z-20 w-[calc(100%-9.5rem)] max-w-[490px] -translate-x-1/2 sm:bottom-7"
    >
      <div class="locuz-panel locuz-panel-framed pointer-events-auto px-4 pt-2.5 pb-3">
        <div class="mb-1 flex items-center justify-between gap-2 text-xs">
          <div class="flex items-center gap-2">
            <span class="font-semibold tracking-[0.1em] uppercase opacity-65">Escala</span>
            <span class="locuz-brand text-sm font-bold tabular-nums">
              {{ minSelectedYear }} — {{ maxSelectedYear }}
            </span>
            <span
              class="hidden px-1.5 py-0.5 text-[10px] font-semibold text-[#fbf6ed] sm:inline"
              :style="{ backgroundColor: activeEra.accent }"
            >
              {{ activeEra.shortName }}
            </span>
          </div>
          <button
            v-if="isTimelineFiltered"
            type="button"
            class="text-[11px] font-semibold uppercase hover:underline"
            :style="{ color: activeEra.accent }"
            @click="resetTimeline"
          >
            Todas
          </button>
        </div>

        <div class="dual-range flex items-center">
          <div class="relative h-2 w-full overflow-hidden border border-current/45 bg-black/10">
            <div
              class="pointer-events-none absolute inset-y-0 opacity-85"
              :style="{ ...timelineFillStyle, backgroundColor: activeEra.accent }"
            />
          </div>
          <input
            v-model.number="yearFrom"
            type="range"
            :min="TIMELINE_MIN"
            :max="TIMELINE_MAX"
            aria-label="Año inicial"
          />
          <input
            v-model.number="yearTo"
            type="range"
            :min="TIMELINE_MIN"
            :max="TIMELINE_MAX"
            aria-label="Año final"
          />
        </div>

        <!-- Marcas clicables de cambio de época cartográfica -->
        <div class="relative mt-0.5 h-3.5 select-none">
          <button
            v-for="tick in ERA_TICKS"
            :key="tick.year"
            type="button"
            class="absolute -translate-x-1/2 font-mono text-[9px] leading-none transition hover:opacity-100"
            :class="activeEra.minYear === tick.year ? 'font-bold opacity-100' : 'opacity-55'"
            :style="{ left: `${tick.pct}%`, color: activeEra.minYear === tick.year ? activeEra.accent : undefined }"
            :title="`Ir a época ${tick.label}`"
            @click="yearFrom = tick.year"
          >
            {{ tick.label }}
          </button>
        </div>
      </div>
    </div>

    <!-- Menú contextual (clic derecho en el mapa) -->
    <div
      v-if="contextMenu"
      class="locuz-panel fixed z-40 min-w-[230px] py-1.5"
      :style="{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }"
      @click.stop
    >
      <button
        type="button"
        class="flex w-full items-center gap-2 px-3.5 py-2 text-left text-sm font-medium transition hover:bg-black/5"
        @click="uploadAtContextPoint"
      >
        <span
          class="flex h-5 w-5 items-center justify-center text-xs font-bold text-[#fbf6ed]"
          :style="{ backgroundColor: activeEra.accent }"
        >
          +
        </span>
        <span>Subir foto de este lugar</span>
      </button>
      <p class="border-t border-current/15 px-3.5 pt-1.5 pb-1 font-mono text-[11px] opacity-65 tabular-nums">
        {{ contextMenu.lat.toFixed(5) }}, {{ contextMenu.lng.toFixed(5) }}
      </p>
    </div>

    <!-- Overlay de arrastrar y soltar imagen -->
    <div
      v-if="dragActive"
      class="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#18120d]/60 p-6 backdrop-blur-xs"
    >
      <div class="locuz-panel locuz-panel-framed max-w-md border-2 border-dashed border-[#8f2d1f] px-10 py-12 text-center">
        <p class="locuz-serif text-2xl font-bold">Suelta tu fotografía aquí</p>
        <p class="mt-2 text-sm opacity-80">
          Podrás cuadrar el punto en el plano y ocultar caras antes de enviarla. Sin cuenta.
        </p>
      </div>
    </div>

    <!-- Panel lateral / bottom sheet con lámina de archivo -->
    <MapPhotoDrawer
      ref="drawerRef"
      :photo-id="selectedPhotoId"
      :active-preview-suggestion-id="previewedSuggestion?.suggestion.id ?? null"
      :active-history-preview-id="previewedHistoryMove?.id ?? null"
      @close="selectedPhotoId = null"
      @notify="showToast"
      @loaded="handlePhotoLoaded"
      @start-suggest="startLocationSuggestion"
      @preview-suggestion="handlePreviewSuggestion"
      @preview-history-move="handlePreviewHistoryMove"
    />

    <!-- Modo propuesta comunitaria de ubicación (sin salir del mapa) -->
    <MapSuggestLocationDock
      v-if="suggestingPhoto"
      :active="Boolean(suggestingPhoto)"
      :photo-id="suggestingPhoto.id"
      :photo-title="suggestingPhoto.title"
      :original-coords="{ lat: suggestingPhoto.lat, lng: suggestingPhoto.lng }"
      :proposed-coords="uploadCoords"
      @cancel="cancelLocationSuggestion"
      @submitted="handleSuggestionSubmitted"
    />

    <!-- Flujo de subida en 3 pasos (sin salir del mapa) -->
    <UploadFlow
      v-model:step="uploadStep"
      v-model:staged-file="stagedFile"
      :active="uploadActive"
      :coords="uploadCoords"
      @cancel="uploadActive = false"
      @submitted="handleSubmitted"
    />

    <!-- Modal Sobre Locuz -->
    <div
      v-if="helpOpen"
      class="fixed inset-0 z-50 flex items-center justify-center bg-[#18120d]/60 p-4 backdrop-blur-xs"
      @click.self="helpOpen = false"
    >
      <div class="locuz-panel locuz-panel-framed w-full max-w-md space-y-3 p-6">
        <div class="flex items-center justify-between border-b border-current/20 pb-2.5">
          <h2 class="locuz-brand text-xl font-bold tracking-wide">Sobre Locuz</h2>
          <button
            type="button"
            class="px-2 py-1 text-xs font-semibold tracking-wider uppercase opacity-70 hover:opacity-100"
            @click="helpOpen = false"
          >
            Cerrar ✕
          </button>
        </div>
        <p class="text-sm leading-relaxed opacity-85">
          Un plano abierto para recordar cómo eran nuestras ciudades, edificios, negocios y calles en el pasado.
        </p>
        <ul class="space-y-2 text-xs leading-relaxed opacity-85">
          <li><strong>Cartografía viva:</strong> al mover la escala cronológica, el mapa cambia al diseño cartográfico de esa época (de 1880 a los años 90, y mapa moderno desde 2000).</li>
          <li><strong>Sin registro:</strong> explora y sube fotos de forma anónima.</li>
          <li><strong>Privacidad primero:</strong> las caras y datos se pixelan en tu propio navegador; los metadatos EXIF se borran antes de subir.</li>
          <li><strong>Moderación previa:</strong> cada foto pasa por revisión antes de aparecer públicamente.</li>
          <li><strong>Atajos:</strong> haz clic derecho en el plano o arrastra una imagen encima para subir al instante.</li>
        </ul>
      </div>
    </div>

    <!-- Modal Mis envíos (localStorage) -->
    <div
      v-if="myUploadsOpen"
      class="fixed inset-0 z-50 flex items-center justify-center bg-[#18120d]/60 p-4 backdrop-blur-xs"
      @click.self="myUploadsOpen = false"
    >
      <div class="locuz-panel locuz-panel-framed w-full max-w-md space-y-3 p-5">
        <div class="flex items-start justify-between border-b border-current/20 pb-2.5">
          <div>
            <h2 class="locuz-brand text-lg font-bold">Mis envíos en este dispositivo</h2>
            <p class="text-xs opacity-65">Guardados localmente, sin crear cuenta.</p>
          </div>
          <button
            type="button"
            class="px-2 py-1 text-xs font-semibold tracking-wider uppercase opacity-70 hover:opacity-100"
            @click="myUploadsOpen = false"
          >
            Cerrar ✕
          </button>
        </div>
        <div v-if="localUploads.length === 0" class="py-4 text-center text-xs italic opacity-65">
          Aún no has enviado fotos desde este navegador.
        </div>
        <div v-else class="max-h-72 space-y-2 overflow-y-auto">
          <div
            v-for="item in localUploads"
            :key="item.id"
            class="flex items-center gap-3 border border-[#c5b59b] bg-[#f2ead8]/70 p-2"
          >
            <img :src="item.thumbDataUrl" alt="" class="h-12 w-16 border border-[#c5b59b] object-cover" />
            <button
              type="button"
              class="min-w-0 flex-1 text-left"
              @click="openMyUploadItem(item)"
            >
              <p class="locuz-serif truncate text-sm font-semibold">{{ item.title }}</p>
              <p class="text-xs opacity-65 tabular-nums">
                {{ item.yearApprox }} · {{ PHOTO_CATEGORY_LABELS[item.category] }}
              </p>
            </button>
            <span
              class="shrink-0 border px-2 py-0.5 text-[11px] font-semibold"
              :class="
                item.status === 'approved'
                  ? 'border-[#3a5a3a] bg-[#e6efe2] text-[#2c472c]'
                  : item.status === 'rejected'
                    ? 'border-[#8f2d1f] bg-[#f8e4df] text-[#7a2216]'
                    : 'border-[#9a5b14] bg-[#f6ead6] text-[#7c460c]'
              "
            >
              {{
                item.status === 'approved'
                  ? 'Publicada'
                  : item.status === 'rejected'
                    ? 'No aprobada'
                    : 'En revisión'
              }}
            </span>
            <button
              type="button"
              title="Ocultar de esta lista local"
              class="text-xs opacity-50 hover:opacity-100"
              @click="removeUpload(item.id)"
            >
              ✕
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Toast -->
    <div
      v-if="toastMessage"
      class="pointer-events-none fixed top-20 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 border border-[#c5b59b] bg-[#261d16] px-4 py-2 text-center text-xs font-semibold text-[#faf4e8] shadow-xl"
    >
      {{ toastMessage }}
    </div>
  </main>
</template>
