<script setup lang="ts">
import type { Map as MapLibreMap, Marker } from 'maplibre-gl'
import { MAP_CONFIG } from '../../../shared/config/map'

const props = defineProps<{
  lat: number
  lng: number
  proposedLat?: number | null
  proposedLng?: number | null
}>()

const containerRef = ref<HTMLElement | null>(null)
let map: MapLibreMap | null = null
let marker: Marker | null = null
let proposedMarker: Marker | null = null

const hasComparison = computed(
  () => typeof props.proposedLat === 'number' && typeof props.proposedLng === 'number',
)

watch(
  () => [props.lat, props.lng] as const,
  ([lat, lng]) => {
    if (marker && map && !hasComparison.value) {
      marker.setLngLat([lng, lat])
      map.easeTo({ center: [lng, lat], duration: 300 })
    }
  },
)

onMounted(async () => {
  if (!containerRef.value) return
  const maplibregl = await import('maplibre-gl')
  const MapCtor = maplibregl.Map ?? maplibregl.default?.Map
  const MarkerCtor = maplibregl.Marker ?? maplibregl.default?.Marker

  map = new MapCtor({
    container: containerRef.value,
    style: MAP_CONFIG.styleUrl,
    center: [props.lng, props.lat],
    zoom: 15,
    attributionControl: { compact: true },
  })

  marker = new MarkerCtor({ color: hasComparison.value ? '#78716c' : '#9a440a' })
    .setLngLat([props.lng, props.lat])
    .addTo(map)

  if (hasComparison.value) {
    const pLat = props.proposedLat as number
    const pLng = props.proposedLng as number
    proposedMarker = new MarkerCtor({ color: '#0f766e' }).setLngLat([pLng, pLat]).addTo(map)

    map.on('load', () => {
      if (!map) return
      map.addSource('compare-line', {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: [
              [props.lng, props.lat],
              [pLng, pLat],
            ],
          },
        },
      })
      map.addLayer({
        id: 'compare-line-layer',
        type: 'line',
        source: 'compare-line',
        paint: {
          'line-color': '#0f766e',
          'line-width': 2.5,
          'line-dasharray': [2, 2],
        },
      })

      const swLng = Math.min(props.lng, pLng)
      const swLat = Math.min(props.lat, pLat)
      const neLng = Math.max(props.lng, pLng)
      const neLat = Math.max(props.lat, pLat)
      map.fitBounds(
        [
          [swLng, swLat],
          [neLng, neLat],
        ],
        { padding: 48, maxZoom: 16, duration: 0 },
      )
    })
  }
})

onBeforeUnmount(() => {
  proposedMarker?.remove()
  marker?.remove()
  map?.remove()
  proposedMarker = null
  marker = null
  map = null
})
</script>

<template>
  <div class="space-y-1.5">
    <div
      ref="containerRef"
      class="h-48 w-full overflow-hidden rounded-xl border border-stone-300 bg-[#e9e4d8]"
    />
    <div v-if="hasComparison" class="flex items-center gap-4 text-[11px] text-stone-600">
      <span class="inline-flex items-center gap-1.5">
        <i class="inline-block h-2.5 w-2.5 rounded-full bg-stone-500" />
        Actual
      </span>
      <span class="inline-flex items-center gap-1.5">
        <i class="inline-block h-2.5 w-2.5 rounded-full bg-teal-700" />
        Propuesta
      </span>
    </div>
  </div>
</template>
