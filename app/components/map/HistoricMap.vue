<script setup lang="ts">
import type { GeoJSONSource, IControl, Map as MapLibreMap, Marker } from 'maplibre-gl'
import { MAP_CONFIG } from '../../../shared/config/map'
import type {
  DatePrecision,
  LocalPendingUpload,
  LocationPrecision,
  PhotoCategory,
} from '../../../shared/schemas/photo'
import {
  buildEraMapStyle,
  getEraById,
  preloadEraFonts,
  registerAllCartoPatterns,
  registerCartoPattern,
  type CartoEraId,
} from '~/utils/mapEraStyles'

export interface PhotoFeatureProperties {
  id: string
  title: string
  category: PhotoCategory
  yearApprox: number
  yearEnd: number | null
  datePrecision: DatePrecision
  locationPrecision: LocationPrecision
  addressHint: string | null
  thumbUrl: string
}

export interface PhotoFeatureCollection {
  type: 'FeatureCollection'
  features: Array<{
    type: 'Feature'
    id: string
    geometry: {
      type: 'Point'
      coordinates: [number, number]
    }
    properties: PhotoFeatureProperties
  }>
}

export interface MapComparisonOverlay {
  fromLat: number
  fromLng: number
  toLat: number
  toLng: number
  showTargetMarker?: boolean
}

const props = withDefaults(
  defineProps<{
    geojson: PhotoFeatureCollection
    selectedId?: string | null
    localUploads?: LocalPendingUpload[]
    placing?: boolean
    comparison?: MapComparisonOverlay | null
    eraId?: CartoEraId
  }>(),
  {
    selectedId: null,
    localUploads: () => [],
    placing: false,
    comparison: null,
    eraId: '1880',
  },
)

const emit = defineEmits<{
  selectPhoto: [id: string]
  selectLocalUpload: [upload: LocalPendingUpload]
  boundsChange: [bbox: string]
  centerChange: [coords: { lat: number; lng: number }]
  contextUpload: [payload: { lat: number; lng: number; x: number; y: number }]
  locate: []
}>()

const mapContainer = ref<HTMLElement | null>(null)
const mapError = ref<string | null>(null)
const eraTransitioning = ref(false)

let map: MapLibreMap | null = null
let MarkerCtor:
  | (new (options?: { element?: HTMLElement; anchor?: 'bottom'; color?: string }) => Marker)
  | null = null
let mapReady = false
let appliedEraId: CartoEraId | null = null
let boundsTimer: ReturnType<typeof setTimeout> | null = null
let eraTimer: ReturnType<typeof setTimeout> | null = null
let fadeTimer: ReturnType<typeof setTimeout> | null = null
const ghostMarkers = new Map<string, Marker>()
let comparisonMarker: Marker | null = null
let compassSvg: SVGSVGElement | null = null
let compassNorthPoly: SVGPolygonElement | null = null

const SOURCE_ID = 'historic-photos'
const COMPARISON_SOURCE_ID = 'location-comparison'

function eraLabelFont(eraId: CartoEraId): string {
  if (eraId === '2000') return 'Noto Sans Bold'
  if (eraId === '1880') return 'LocuzSerifStrong'
  if (eraId === '1910' || eraId === '1940') return 'LocuzJostStrong'
  if (eraId === '1970') return 'LocuzCondStrong'
  return 'LocuzBarlowStrong'
}

function syncComparisonOverlay() {
  if (!map || !mapReady) return
  const source = map.getSource(COMPARISON_SOURCE_ID) as GeoJSONSource | undefined
  const cmp = props.comparison

  if (comparisonMarker) {
    comparisonMarker.remove()
    comparisonMarker = null
  }

  if (!cmp) {
    source?.setData({ type: 'FeatureCollection', features: [] })
    return
  }

  source?.setData({
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: [
            [cmp.fromLng, cmp.fromLat],
            [cmp.toLng, cmp.toLat],
          ],
        },
      },
    ],
  })

  if (cmp.showTargetMarker && MarkerCtor) {
    comparisonMarker = new MarkerCtor({ color: '#1d5c55' })
      .setLngLat([cmp.toLng, cmp.toLat])
      .addTo(map)
  }
}

function syncSourceData() {
  if (!map || !mapReady) return
  const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined
  if (source) {
    source.setData(props.geojson)
  }
}

function syncSelectedFilter() {
  if (!map || !mapReady) return
  if (map.getLayer('unclustered-point-selected')) {
    map.setFilter('unclustered-point-selected', ['==', ['get', 'id'], props.selectedId ?? ''])
  }
}

function ensureCustomLayers() {
  if (!map || !map.isStyleLoaded()) return
  const era = getEraById(appliedEraId ?? props.eraId)

  if (!map.getSource(SOURCE_ID)) {
    map.addSource(SOURCE_ID, {
      type: 'geojson',
      data: props.geojson,
      cluster: true,
      clusterMaxZoom: 13,
      clusterRadius: 50,
    })

    map.addLayer({
      id: 'clusters',
      type: 'circle',
      source: SOURCE_ID,
      filter: ['has', 'point_count'],
      paint: {
        'circle-color': [
          'step',
          ['get', 'point_count'],
          era.clusterColor,
          10,
          '#6d2217',
          50,
          '#3d2818',
        ],
        'circle-radius': ['step', ['get', 'point_count'], 20, 10, 26, 50, 32],
        'circle-stroke-width': 2.5,
        'circle-stroke-color': era.isModern ? '#ffffff' : '#faf4e8',
      },
    })

    map.addLayer({
      id: 'cluster-count',
      type: 'symbol',
      source: SOURCE_ID,
      filter: ['has', 'point_count'],
      layout: {
        'text-field': ['get', 'point_count_abbreviated'],
        'text-size': 13,
        'text-font': [eraLabelFont(era.id)],
      },
      paint: {
        'text-color': '#faf4e8',
      },
    })

    // Pines con tinta por época + borde más marcado en ubicaciones especulativas
    map.addLayer({
      id: 'unclustered-point',
      type: 'circle',
      source: SOURCE_ID,
      filter: ['!', ['has', 'point_count']],
      paint: {
        'circle-color': [
          'step',
          ['get', 'yearApprox'],
          era.pinColors[0],
          1901,
          era.pinColors[1],
          1960,
          era.pinColors[2],
        ],
        'circle-radius': 10,
        'circle-stroke-width': [
          'case',
          ['==', ['get', 'locationPrecision'], 'speculative'],
          3.5,
          2.5,
        ],
        'circle-stroke-color': [
          'case',
          ['==', ['get', 'locationPrecision'], 'speculative'],
          '#f6e7d4',
          era.isModern ? '#ffffff' : '#faf4e8',
        ],
      },
    })

    map.addLayer({
      id: 'unclustered-point-year',
      type: 'symbol',
      source: SOURCE_ID,
      minzoom: 11,
      filter: ['!', ['has', 'point_count']],
      layout: {
        'text-field': ['to-string', ['get', 'yearApprox']],
        'text-font': [eraLabelFont(era.id)],
        'text-size': 11.5,
        'text-offset': [0, 1.55],
        'text-anchor': 'top',
      },
      paint: {
        'text-color': era.isModern ? '#1e293b' : '#231b14',
        'text-halo-color': era.haloColor,
        'text-halo-width': 2,
      },
    })

    map.addLayer({
      id: 'unclustered-point-selected',
      type: 'circle',
      source: SOURCE_ID,
      filter: ['==', ['get', 'id'], props.selectedId ?? ''],
      paint: {
        'circle-color': '#261d16',
        'circle-radius': 13.5,
        'circle-stroke-width': 3.5,
        'circle-stroke-color': '#f5e2b8',
      },
    })
  } else {
    syncSourceData()
    syncSelectedFilter()
  }

  if (!map.getSource(COMPARISON_SOURCE_ID)) {
    map.addSource(COMPARISON_SOURCE_ID, {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    })

    map.addLayer({
      id: 'location-comparison-line',
      type: 'line',
      source: COMPARISON_SOURCE_ID,
      paint: {
        'line-color': '#1d5c55',
        'line-width': 3,
        'line-dasharray': [2, 2],
      },
    })
  }

  syncGhostMarkers()
  syncComparisonOverlay()
}

function syncGhostMarkers() {
  if (!map || !mapReady || !MarkerCtor) return
  const nextIds = new Set(props.localUploads.map((u) => u.id))

  for (const [id, marker] of ghostMarkers.entries()) {
    if (!nextIds.has(id)) {
      marker.remove()
      ghostMarkers.delete(id)
    }
  }

  for (const upload of props.localUploads) {
    if (ghostMarkers.has(upload.id)) continue
    const el = document.createElement('button')
    el.type = 'button'
    el.title = `${upload.title} (${upload.yearApprox}) — En revisión`
    el.style.cssText =
      'display:flex;flex-direction:column;align-items:center;background:none;border:none;padding:0;cursor:pointer;'
    const card = document.createElement('div')
    card.style.cssText =
      'width:70px;padding:3px 3px 5px;border-radius:3px;background:rgba(250,244,232,0.96);border:2px dashed #8f2d1f;box-shadow:0 4px 12px rgba(38,29,22,0.24);display:flex;flex-direction:column;align-items:center;'
    const img = document.createElement('img')
    img.alt = ''
    img.src = upload.thumbDataUrl.startsWith('data:image/') ? upload.thumbDataUrl : ''
    img.style.cssText =
      'width:100%;height:38px;object-fit:cover;border:1px solid #c5b59b;display:block;'
    const label = document.createElement('span')
    label.textContent = 'En revisión'
    label.style.cssText =
      'margin-top:3px;font-size:10px;font-weight:700;color:#8f2d1f;line-height:1;letter-spacing:0.02em;'
    card.appendChild(img)
    card.appendChild(label)

    const tip = document.createElement('div')
    tip.style.cssText =
      'width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid #8f2d1f;'
    el.appendChild(card)
    el.appendChild(tip)
    el.addEventListener('click', (e) => {
      e.stopPropagation()
      if (!props.placing) emit('selectLocalUpload', upload)
    })

    const marker = new MarkerCtor({ element: el, anchor: 'bottom' })
      .setLngLat([upload.lng, upload.lat])
      .addTo(map)
    ghostMarkers.set(upload.id, marker)
  }
}

watch(() => props.geojson, syncSourceData, { deep: false })
watch(() => props.localUploads, syncGhostMarkers, { deep: true })
watch(() => props.comparison, syncComparisonOverlay, { deep: true })
watch(() => props.selectedId, syncSelectedFilter)

// Cambia el estilo de MapLibre con un debounce corto cuando cambia de época
watch(
  () => props.eraId,
  (nextId) => {
    const era = getEraById(nextId)
    if (compassNorthPoly) {
      compassNorthPoly.setAttribute('fill', era.accent)
    }
    if (!map || nextId === appliedEraId) return
    if (eraTimer) clearTimeout(eraTimer)
    eraTimer = setTimeout(() => {
      if (!map || nextId === appliedEraId) return
      appliedEraId = nextId
      eraTransitioning.value = true
      map.setStyle(buildEraMapStyle(nextId))
      if (fadeTimer) clearTimeout(fadeTimer)
      fadeTimer = setTimeout(() => {
        eraTransitioning.value = false
      }, 240)
    }, 140)
  },
)

function flyTo(lng: number, lat: number, zoom?: number) {
  if (!map) return
  map.flyTo({
    center: [lng, lat],
    zoom: zoom ?? Math.max(map.getZoom(), 14),
    duration: 700,
  })
}

function getCenter(): { lat: number; lng: number } {
  if (!map) return { lat: MAP_CONFIG.center[1], lng: MAP_CONFIG.center[0] }
  const c = map.getCenter()
  return { lat: c.lat, lng: c.lng }
}

defineExpose({ flyTo, getCenter })

onMounted(async () => {
  if (!mapContainer.value) return

  try {
    await preloadEraFonts()

    const maplibregl = await import('maplibre-gl')
    const MapConstructor = maplibregl.Map ?? maplibregl.default?.Map
    const ScaleControl = maplibregl.ScaleControl ?? maplibregl.default?.ScaleControl
    MarkerCtor = maplibregl.Marker ?? maplibregl.default?.Marker

    appliedEraId = props.eraId
    const initialEra = getEraById(appliedEraId)

    map = new MapConstructor({
      container: mapContainer.value,
      style: buildEraMapStyle(appliedEraId),
      center: MAP_CONFIG.center,
      zoom: MAP_CONFIG.zoom,
      minZoom: MAP_CONFIG.minZoom,
      maxZoom: MAP_CONFIG.maxZoom,
      attributionControl: { compact: true },
    })

    // Escala métrica cartográfica en bottom-left
    map.addControl(new ScaleControl({ maxWidth: 130, unit: 'metric' }), 'bottom-left')

    // Rosa de los vientos interactiva (apilada por MapLibre en bottom-right, sin solapamientos)
    const compassControl: IControl = {
      onAdd(m) {
        const container = document.createElement('div')
        container.className = 'maplibregl-ctrl maplibregl-ctrl-group'
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.title = 'Rosa de los vientos · Orientar al Norte'
        btn.setAttribute('aria-label', 'Orientar al Norte')
        btn.style.cssText =
          'width:36px;height:36px;display:flex;align-items:center;justify-content:center;padding:0;'
        btn.innerHTML = `<svg width="26" height="26" viewBox="0 0 32 32" fill="none" style="transition:transform 140ms ease;" aria-hidden="true"><circle cx="16" cy="16" r="13" stroke="#6e5d4b" stroke-width="1"/><polygon data-north="1" points="16,4 18.8,15.5 16,13.5 13.2,15.5" fill="${initialEra.accent}"/><polygon points="16,28 18.8,16.5 16,18.5 13.2,16.5" fill="#544639"/><line x1="5" y1="16" x2="27" y2="16" stroke="#6e5d4b" stroke-width="0.9"/><circle cx="16" cy="16" r="2" fill="#faf4e8" stroke="#261d16" stroke-width="1"/></svg>`
        compassSvg = btn.querySelector('svg')
        compassNorthPoly = btn.querySelector('polygon[data-north="1"]')
        btn.addEventListener('click', () => {
          m.easeTo({ bearing: 0, pitch: 0, duration: 350 })
        })
        container.appendChild(btn)
        return container
      },
      onRemove() {
        compassSvg = null
        compassNorthPoly = null
      },
    }

    // Zoom cartográfico (+ / −)
    const zoomControl: IControl = {
      onAdd(m) {
        const container = document.createElement('div')
        container.className = 'maplibregl-ctrl maplibregl-ctrl-group'

        const zoomIn = document.createElement('button')
        zoomIn.type = 'button'
        zoomIn.title = 'Acercar'
        zoomIn.setAttribute('aria-label', 'Acercar')
        zoomIn.textContent = '+'
        zoomIn.style.cssText =
          'width:36px;height:32px;display:flex;align-items:center;justify-content:center;font-family:LocuzSerifStrong,Palatino,Georgia,serif;font-size:18px;font-weight:700;line-height:1;'
        zoomIn.addEventListener('click', () => {
          m.easeTo({ zoom: m.getZoom() + 1, duration: 260 })
        })

        const zoomOut = document.createElement('button')
        zoomOut.type = 'button'
        zoomOut.title = 'Alejar'
        zoomOut.setAttribute('aria-label', 'Alejar')
        zoomOut.textContent = '−'
        zoomOut.style.cssText =
          'width:36px;height:32px;display:flex;align-items:center;justify-content:center;font-family:LocuzSerifStrong,Palatino,Georgia,serif;font-size:18px;font-weight:700;line-height:1;'
        zoomOut.addEventListener('click', () => {
          m.easeTo({ zoom: m.getZoom() - 1, duration: 260 })
        })

        container.appendChild(zoomIn)
        container.appendChild(zoomOut)
        return container
      },
      onRemove() {},
    }

    // Botón "Cerca de mí" apilado limpiamente por MapLibre en bottom-right
    const locateControl: IControl = {
      onAdd() {
        const container = document.createElement('div')
        container.className = 'maplibregl-ctrl maplibregl-ctrl-group'
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.title = 'Cerca de mí'
        btn.setAttribute('aria-label', 'Centrar en mi ubicación')
        btn.style.cssText =
          'width:36px;height:34px;display:flex;align-items:center;justify-content:center;padding:0;'
        btn.innerHTML =
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#261d16" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/></svg>'
        btn.addEventListener('click', () => emit('locate'))
        container.appendChild(btn)
        return container
      },
      onRemove() {},
    }

    map.addControl(compassControl, 'bottom-right')
    map.addControl(zoomControl, 'bottom-right')
    map.addControl(locateControl, 'bottom-right')

    map.on('error', (event) => {
      const msg = event?.error?.message
      if (msg && !mapReady) {
        mapError.value =
          'No se pudieron cargar los mapas de OpenFreeMap (verifica tu conexión a internet).'
      }
    })

    // Registra cualquier trama procedural al vuelo cuando el estilo la solicita
    map.on('styleimagemissing', (e) => {
      if (map) registerCartoPattern(map, e.id)
    })

    map.on('style.load', () => {
      if (!map) return
      mapReady = true
      registerAllCartoPatterns(map)
      ensureCustomLayers()
    })

    map.on('click', 'clusters', async (e) => {
      if (!map || props.placing) return
      const features = map.queryRenderedFeatures(e.point, { layers: ['clusters'] })
      const cluster = features[0]
      const clusterId = cluster?.properties?.cluster_id
      if (!cluster || typeof clusterId !== 'number') return
      const source = map.getSource(SOURCE_ID) as GeoJSONSource
      const zoom = await source.getClusterExpansionZoom(clusterId)
      const geom = cluster.geometry
      if (geom.type === 'Point') {
        map.easeTo({
          center: geom.coordinates as [number, number],
          zoom,
          duration: 450,
        })
      }
    })

    map.on('click', 'unclustered-point', (e) => {
      if (props.placing) return
      const feature = e.features?.[0]
      const id = feature?.properties?.id
      if (typeof id === 'string') {
        emit('selectPhoto', id)
      }
    })

    for (const layerId of ['clusters', 'unclustered-point']) {
      map.on('mouseenter', layerId, () => {
        if (map && !props.placing) map.getCanvas().style.cursor = 'pointer'
      })
      map.on('mouseleave', layerId, () => {
        if (map) map.getCanvas().style.cursor = ''
      })
    }

    map.on('move', () => {
      if (!map) return
      const c = map.getCenter()
      emit('centerChange', { lat: c.lat, lng: c.lng })
      if (compassSvg) {
        compassSvg.style.transform = `rotate(${-map.getBearing()}deg)`
      }
    })

    map.on('moveend', () => {
      if (!map) return
      if (boundsTimer) clearTimeout(boundsTimer)
      boundsTimer = setTimeout(() => {
        if (!map) return
        const b = map.getBounds()
        const bbox = [
          b.getWest().toFixed(4),
          b.getSouth().toFixed(4),
          b.getEast().toFixed(4),
          b.getNorth().toFixed(4),
        ].join(',')
        emit('boundsChange', bbox)
      }, 250)
    })

    map.on('contextmenu', (e) => {
      emit('contextUpload', {
        lat: e.lngLat.lat,
        lng: e.lngLat.lng,
        x: e.originalEvent.clientX,
        y: e.originalEvent.clientY,
      })
    })
  } catch {
    mapError.value = 'No se pudo inicializar el visor del mapa en este navegador.'
  }
})

onBeforeUnmount(() => {
  if (boundsTimer) clearTimeout(boundsTimer)
  if (eraTimer) clearTimeout(eraTimer)
  if (fadeTimer) clearTimeout(fadeTimer)
  comparisonMarker?.remove()
  comparisonMarker = null
  for (const marker of ghostMarkers.values()) {
    marker.remove()
  }
  ghostMarkers.clear()
  compassSvg = null
  compassNorthPoly = null
  map?.remove()
  map = null
  mapReady = false
})
</script>

<template>
  <div class="relative h-full w-full" :style="{ backgroundColor: getEraById(eraId).surfaceBg }">
    <div
      ref="mapContainer"
      class="h-full w-full transition-opacity duration-200"
      :class="eraTransitioning ? 'opacity-80' : 'opacity-100'"
    />
    <div
      v-if="mapError"
      class="pointer-events-none absolute inset-x-4 bottom-24 z-30 flex justify-center"
    >
      <p class="locuz-panel pointer-events-auto px-4 py-2 text-sm text-[#8f2d1f]">
        {{ mapError }}
      </p>
    </div>
  </div>
</template>
