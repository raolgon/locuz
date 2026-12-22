import { z } from 'zod'
import { MAP_CONFIG } from '../../shared/config/map'

interface PhotonFeature {
  geometry?: {
    coordinates?: [number, number]
  }
  properties?: {
    name?: string
    street?: string
    housenumber?: string
    district?: string
    locality?: string
    city?: string
    county?: string
    state?: string
    country?: string
    countrycode?: string
    osm_value?: string
    type?: string
  }
}

interface PhotonResponse {
  features?: PhotonFeature[]
}

export interface GeocodeResult {
  label: string
  subtitle: string
  lat: number
  lng: number
  countryCode: string | null
  zoom: number
}

const geocodeQuerySchema = z.object({
  q: z.string().trim().min(2).max(100),
  lat: z.coerce.number().min(-85).max(85).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
})

function zoomForFeature(props: NonNullable<PhotonFeature['properties']>): number {
  const kind = props.type ?? props.osm_value ?? ''
  if (kind === 'country') return 5
  if (kind === 'state') return 7
  if (kind === 'city' || kind === 'county') return 11.5
  if (kind === 'district' || kind === 'locality') return 13.5
  return 15.5
}

export default defineEventHandler(async (event) => {
  const parsed = geocodeQuerySchema.safeParse(getQuery(event))
  if (!parsed.success) {
    return { results: [] as GeocodeResult[] }
  }

  const { q, lat, lng } = parsed.data
  const biasLat = lat ?? MAP_CONFIG.center[1]
  const biasLng = lng ?? MAP_CONFIG.center[0]

  const url = new URL('https://photon.komoot.io/api/')
  url.searchParams.set('q', q)
  url.searchParams.set('limit', '6')
  url.searchParams.set('lat', biasLat.toFixed(3))
  url.searchParams.set('lon', biasLng.toFixed(3))
  url.searchParams.set('location_bias_scale', '0.15')

  let data: PhotonResponse
  try {
    const res = await fetch(url.toString(), {
      headers: {
        'User-Agent': 'Locuz/1.0 (https://locuz.app)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) {
      throw new Error(`Photon HTTP ${res.status}`)
    }
    data = (await res.json()) as PhotonResponse
  } catch {
    throw createError({
      statusCode: 502,
      statusMessage: 'Buscador no disponible',
      message: 'No pudimos consultar el buscador de direcciones en este momento.',
    })
  }

  const results: GeocodeResult[] = []
  const seen = new Set<string>()

  for (const feature of data.features ?? []) {
    const coords = feature.geometry?.coordinates
    const props = feature.properties
    if (!coords || coords.length < 2 || !props) continue

    const [fLng, fLat] = coords
    if (typeof fLng !== 'number' || typeof fLat !== 'number') continue

    const streetLine = [props.street, props.housenumber].filter(Boolean).join(' ')
    const primary = props.name || streetLine || props.city || props.state || props.country
    if (!primary) continue

    const secondaryParts = [
      props.name && streetLine && streetLine !== props.name ? streetLine : null,
      props.district || props.locality,
      props.city && props.city !== primary ? props.city : null,
      props.state && props.state !== primary ? props.state : null,
      props.country && props.country !== primary ? props.country : null,
    ].filter((v): v is string => Boolean(v))

    const subtitle = Array.from(new Set(secondaryParts)).join(', ')
    const dedupeKey = `${primary}|${subtitle}`.toLowerCase()
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)

    results.push({
      label: primary,
      subtitle,
      lat: fLat,
      lng: fLng,
      countryCode: props.countrycode ? props.countrycode.toUpperCase() : null,
      zoom: zoomForFeature(props),
    })
  }

  setHeader(event, 'Cache-Control', 'public, max-age=3600')
  return { results }
})
