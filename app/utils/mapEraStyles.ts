import type { Map as MapLibreMap, StyleSpecification } from 'maplibre-gl'
import { MAP_CONFIG } from '../../shared/config/map'

export type CartoEraId = '1880' | '1910' | '1940' | '1970' | '1990' | '2000'

export interface CartoEraMeta {
  id: CartoEraId
  minYear: number
  maxYear: number
  rangeLabel: string
  shortName: string
  title: string
  reference: string
  subtitle: string
  accent: string
  surfaceBg: string
  frameType: 'neatline' | 'artdeco' | 'roadfold' | 'atlasgrid' | 'print90s' | 'modern'
  hasPatina: boolean
  defaultPatina: 'suave' | 'media' | 'antigua'
  pinColors: [string, string, string]
  clusterColor: string
  haloColor: string
  isModern: boolean
}

export const CARTO_ERAS: CartoEraMeta[] = [
  {
    id: '1880',
    minYear: 1880,
    maxYear: 1909,
    rangeLabel: '1880–1909',
    shortName: 'Litografía s. XIX',
    title: 'Litografía de Fin de Siglo',
    reference: 'García Cubas · Baedeker',
    subtitle: 'Achurado en piedra, papel algodón y doble ribera',
    accent: '#8f2d1f',
    surfaceBg: '#efe4cc',
    frameType: 'neatline',
    hasPatina: true,
    defaultPatina: 'media',
    pinColors: ['#3d2818', '#8f2d1f', '#a56822'],
    clusterColor: '#8f2d1f',
    haloColor: '#efe4cc',
    isModern: false,
  },
  {
    id: '1910',
    minYear: 1910,
    maxYear: 1939,
    rangeLabel: '1910–1939',
    shortName: 'Sanborn · Art Déco',
    title: 'Entreguerras y Planos Sanborn',
    reference: 'Plano Oficial · Sanborn · Michelin',
    subtitle: 'Manzanas por altura/material y trazo geométrico',
    accent: '#9c2c22',
    surfaceBg: '#f4ecd9',
    frameType: 'artdeco',
    hasPatina: true,
    defaultPatina: 'suave',
    pinColors: ['#3e2d24', '#9c2c22', '#b37b2c'],
    clusterColor: '#9c2c22',
    haloColor: '#f4ecd9',
    isModern: false,
  },
  {
    id: '1940',
    minYear: 1940,
    maxYear: 1969,
    rangeLabel: '1940–1969',
    shortName: 'Pemex · Medio Siglo',
    title: 'Mapas Carreteros y Guía Temprana',
    reference: 'Pemex · Esso · Rand McNally · Roji 62',
    subtitle: 'Offset CMYK, rutas bermellón y doblez de guantera',
    accent: '#c92e24',
    surfaceBg: '#f8f3e3',
    frameType: 'roadfold',
    hasPatina: false,
    defaultPatina: 'suave',
    pinColors: ['#3b2a1e', '#c92e24', '#c5841b'],
    clusterColor: '#c92e24',
    haloColor: '#f8f3e3',
    isModern: false,
  },
  {
    id: '1970',
    minYear: 1970,
    maxYear: 1989,
    rangeLabel: '1970–1989',
    shortName: 'Guía Roji 70s–80s',
    title: 'Guía Roji Clásica y Atlas Urbano',
    reference: 'Guía Roji · INEGI/CETENAL · A–Z',
    subtitle: 'Ejes naranja/rojo, sans condensada y cuadrícula A1–F4',
    accent: '#cc2920',
    surfaceBg: '#faf6ea',
    frameType: 'atlasgrid',
    hasPatina: false,
    defaultPatina: 'suave',
    pinColors: ['#2d2520', '#cc2920', '#d17b19'],
    clusterColor: '#cc2920',
    haloColor: '#faf6ea',
    isModern: false,
  },
  {
    id: '1990',
    minYear: 1990,
    maxYear: 1999,
    rangeLabel: '1990–1999',
    shortName: 'Guía Roji 90s',
    title: 'Guía Impresa Full-Color 90s',
    reference: 'Guía Roji 90s · Offset a todo color',
    subtitle: 'Impresión limpia de alta nitidez sin papel viejo',
    accent: '#b81f2d',
    surfaceBg: '#f9f9f4',
    frameType: 'print90s',
    hasPatina: false,
    defaultPatina: 'suave',
    pinColors: ['#27313d', '#b81f2d', '#d47e1c'],
    clusterColor: '#b81f2d',
    haloColor: '#f9f9f4',
    isModern: false,
  },
  {
    id: '2000',
    minYear: 2000,
    maxYear: 2026,
    rangeLabel: '2000–2026',
    shortName: 'Mapa moderno',
    title: 'Cartografía Web Moderna',
    reference: 'OpenFreeMap Positron · Estilo Maps',
    subtitle: 'Vista digital contemporánea sin pátina ni marco',
    accent: '#9a440a',
    surfaceBg: '#f2f3f5',
    frameType: 'modern',
    hasPatina: false,
    defaultPatina: 'suave',
    pinColors: ['#3d2818', '#9a440a', '#b8681f'],
    clusterColor: '#9a440a',
    haloColor: '#ffffff',
    isModern: true,
  },
]

export function resolveEraForYear(year: number): CartoEraMeta {
  if (year < 1910) return CARTO_ERAS[0]!
  if (year < 1940) return CARTO_ERAS[1]!
  if (year < 1970) return CARTO_ERAS[2]!
  if (year < 1990) return CARTO_ERAS[3]!
  if (year < 2000) return CARTO_ERAS[4]!
  return CARTO_ERAS[5]!
}

export function getEraById(id: CartoEraId): CartoEraMeta {
  return CARTO_ERAS.find((e) => e.id === id) ?? CARTO_ERAS[0]!
}

// ============================================================================
// Precarga de fuentes locales (.woff2) para MapLibre GL 5.24 TinySDF (48px 2x)
// ============================================================================

const ERA_FONT_LOAD_SPECS = [
  '400 24px LocuzSerif',
  '400 24px LocuzSerifStrong',
  'italic 400 24px LocuzSerifItalic',
  '400 24px LocuzJost',
  '400 24px LocuzJostStrong',
  '400 24px LocuzCond',
  '400 24px LocuzCondStrong',
  '400 24px LocuzBarlow',
  '400 24px LocuzBarlowStrong',
]

export async function preloadEraFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return
  await Promise.allSettled(ERA_FONT_LOAD_SPECS.map((spec) => document.fonts.load(spec)))
}

// ============================================================================
// Generador procedural de tramas impresas en <canvas> (fill-pattern a 2x)
// ============================================================================

function makePatternImage(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): ImageData | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  draw(ctx, w, h)
  return ctx.getImageData(0, 0, w, h)
}

function buildPatternData(id: string): ImageData | null {
  switch (id) {
    // 1880: Achurado diagonal litográfico para manzanas y edificios
    case 'pat-hatch-1880':
      return makePatternImage(16, 16, (ctx, w, h) => {
        ctx.fillStyle = '#e5d4b3'
        ctx.fillRect(0, 0, w, h)
        ctx.strokeStyle = 'rgba(110, 87, 60, 0.48)'
        ctx.lineWidth = 1.15
        for (let offset = -h; offset <= w + h; offset += 5.33) {
          ctx.beginPath()
          ctx.moveTo(offset, h)
          ctx.lineTo(offset + h, 0)
          ctx.stroke()
        }
      })

    // 1880: Achurado cruzado para edificios notables / zonas consolidadas
    case 'pat-crosshatch-1880':
      return makePatternImage(16, 16, (ctx, w, h) => {
        ctx.fillStyle = '#d7b589'
        ctx.fillRect(0, 0, w, h)
        ctx.strokeStyle = 'rgba(92, 65, 38, 0.52)'
        ctx.lineWidth = 1.1
        for (let offset = -h; offset <= w + h; offset += 5.33) {
          ctx.beginPath()
          ctx.moveTo(offset, h)
          ctx.lineTo(offset + h, 0)
          ctx.stroke()
          ctx.beginPath()
          ctx.moveTo(offset, 0)
          ctx.lineTo(offset + h, h)
          ctx.stroke()
        }
      })

    // 1880: Punteado orgánico (stippling) y trazos botánicos en parques
    case 'pat-park-1880':
      return makePatternImage(24, 24, (ctx, w, h) => {
        ctx.fillStyle = '#cdd6b8'
        ctx.fillRect(0, 0, w, h)
        ctx.fillStyle = 'rgba(84, 108, 70, 0.45)'
        const dots: Array<[number, number, number]> = [
          [4, 5, 1.1],
          [14, 3, 0.95],
          [20, 10, 1.15],
          [8, 13, 0.9],
          [16, 17, 1.1],
          [3, 20, 1.0],
          [11, 22, 0.85],
          [22, 21, 0.95],
        ]
        for (const [x, y, r] of dots) {
          ctx.beginPath()
          ctx.arc(x, y, r, 0, Math.PI * 2)
          ctx.fill()
        }
        // Pequeños trazos de follaje grabado
        ctx.strokeStyle = 'rgba(72, 96, 60, 0.36)'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.arc(10, 8, 2.3, Math.PI, Math.PI * 2)
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(20, 18, 2.1, Math.PI, Math.PI * 2)
        ctx.stroke()
      })

    // 1880: Líneas horizontales de agua grabada (water-lining)
    case 'pat-water-1880':
      return makePatternImage(32, 16, (ctx, w, h) => {
        ctx.fillStyle = '#b9cdd2'
        ctx.fillRect(0, 0, w, h)
        ctx.strokeStyle = 'rgba(86, 122, 135, 0.42)'
        ctx.lineWidth = 1
        const lines: Array<[number, number, number]> = [
          [2, 3, 12],
          [18, 3, 29],
          [8, 8, 22],
          [0, 13, 9],
          [15, 13, 28],
        ]
        for (const [x1, y, x2] of lines) {
          ctx.beginPath()
          ctx.moveTo(x1, y)
          ctx.lineTo(x2, y)
          ctx.stroke()
        }
      })

    // 1910–1939: Rayado técnico fino para bloques industriales/comerciales (Sanborn)
    case 'pat-sanborn-hatch':
      return makePatternImage(16, 16, (ctx, w, h) => {
        ctx.fillStyle = '#e4c8a6'
        ctx.fillRect(0, 0, w, h)
        ctx.strokeStyle = 'rgba(82, 69, 58, 0.32)'
        ctx.lineWidth = 1
        for (let offset = -h; offset <= w + h; offset += 8) {
          ctx.beginPath()
          ctx.moveTo(offset, h)
          ctx.lineTo(offset + h, 0)
          ctx.stroke()
        }
      })

    // 1910–1939: Punteado regular Art Déco en parques
    case 'pat-park-1920':
      return makePatternImage(18, 18, (ctx, w, h) => {
        ctx.fillStyle = '#bdd2b5'
        ctx.fillRect(0, 0, w, h)
        ctx.fillStyle = 'rgba(66, 98, 66, 0.36)'
        ctx.beginPath()
        ctx.arc(4.5, 4.5, 1.1, 0, Math.PI * 2)
        ctx.arc(13.5, 13.5, 1.1, 0, Math.PI * 2)
        ctx.fill()
      })

    // 1910–1939: Ondulación fina en agua dusty teal
    case 'pat-water-1920':
      return makePatternImage(28, 14, (ctx, w, h) => {
        ctx.fillStyle = '#9fc3c6'
        ctx.fillRect(0, 0, w, h)
        ctx.strokeStyle = 'rgba(64, 110, 118, 0.35)'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(2, 4)
        ctx.lineTo(13, 4)
        ctx.moveTo(15, 10)
        ctx.lineTo(26, 10)
        ctx.stroke()
      })

    // 1940–1969: Semitono offset Ben-Day para zonas urbanas
    case 'pat-halftone-1950':
      return makePatternImage(12, 12, (ctx, w, h) => {
        ctx.fillStyle = '#f2e9d3'
        ctx.fillRect(0, 0, w, h)
        ctx.fillStyle = 'rgba(182, 152, 104, 0.28)'
        ctx.beginPath()
        ctx.arc(3, 3, 1.05, 0, Math.PI * 2)
        ctx.arc(9, 9, 1.05, 0, Math.PI * 2)
        ctx.fill()
      })

    // 1940–1969: Semitono menta/oliva para parques
    case 'pat-park-1950':
      return makePatternImage(12, 12, (ctx, w, h) => {
        ctx.fillStyle = '#bfe0b5'
        ctx.fillRect(0, 0, w, h)
        ctx.fillStyle = 'rgba(84, 136, 76, 0.25)'
        ctx.beginPath()
        ctx.arc(3, 3, 1, 0, Math.PI * 2)
        ctx.arc(9, 9, 1, 0, Math.PI * 2)
        ctx.fill()
      })

    // 1970–1989: Papel bond manila con leve trama offset para manzanas de Guía Roji
    case 'pat-urban-1970':
      return makePatternImage(16, 16, (ctx, w, h) => {
        ctx.fillStyle = '#eee6cf'
        ctx.fillRect(0, 0, w, h)
        ctx.fillStyle = 'rgba(164, 148, 114, 0.16)'
        ctx.fillRect(2, 3, 1, 1)
        ctx.fillRect(10, 7, 1, 1)
        ctx.fillRect(6, 13, 1, 1)
        ctx.fillRect(14, 11, 1, 1)
      })

    default:
      return null
  }
}

export const ALL_CARTO_PATTERN_IDS = [
  'pat-hatch-1880',
  'pat-crosshatch-1880',
  'pat-park-1880',
  'pat-water-1880',
  'pat-sanborn-hatch',
  'pat-park-1920',
  'pat-water-1920',
  'pat-halftone-1950',
  'pat-park-1950',
  'pat-urban-1970',
] as const

export function registerCartoPattern(map: MapLibreMap, id: string): boolean {
  if (map.hasImage(id)) return true
  const data = buildPatternData(id)
  if (!data) return false
  map.addImage(id, data, { pixelRatio: 2 })
  return true
}

export function registerAllCartoPatterns(map: MapLibreMap): void {
  for (const id of ALL_CARTO_PATTERN_IDS) {
    registerCartoPattern(map, id)
  }
}

// ============================================================================
// Constructor de estilos MapLibre v8 (sin `glyphs` -> usa TinySDF 48px 2x)
// ============================================================================

interface EraThemeSpec {
  name: string
  bg: string
  residentialFill: string
  residentialPattern?: string
  industrialFill: string
  industrialPattern?: string
  parkFill: string
  parkPattern?: string
  parkOutline: string
  waterFill: string
  waterPattern?: string
  waterInnerStroke: string
  waterOuterStroke: string
  waterThirdStroke?: string
  waterwayColor: string
  buildingFill?: unknown
  buildingPattern?: string
  buildingOutline: string
  buildingMinZoom: number
  // Vías
  minorCasing: string
  minorFill: string
  secondaryCasing: string
  secondaryFill: string
  primaryCasing: string
  primaryFill: string
  trunkCasing: string
  trunkFill: string
  motorwayCasing: string
  motorwayFill: string
  motorwayDash?: string
  hideModernHighways?: boolean
  railBase: string
  railDash: string
  railWidth: number
  borderColor: string
  // Tipografía (usa nuestras fuentes locales .woff2 cargadas en DOM)
  fontTitle: string
  fontBody: string
  fontWater: string
  fontRoad: string
  textColor: string
  textSubColor: string
  textWaterColor: string
  textParkColor: string
  haloColor: string
  roadTextUpper?: boolean
}

const ERA_THEMES: Record<Exclude<CartoEraId, '2000'>, EraThemeSpec> = {
  '1880': {
    name: 'Locuz 1880–1909 Litografía',
    bg: '#efe4cc',
    residentialFill: '#eae0c6',
    industrialFill: '#e1d1b1',
    parkFill: '#cdd6b8',
    parkPattern: 'pat-park-1880',
    parkOutline: '#7e936b',
    waterFill: '#b9cdd2',
    waterPattern: 'pat-water-1880',
    waterInnerStroke: '#577783',
    waterOuterStroke: '#8da9b3',
    waterThirdStroke: '#73919c',
    waterwayColor: '#7294a0',
    buildingPattern: 'pat-hatch-1880',
    buildingOutline: '#7d664b',
    buildingMinZoom: 12.5,
    minorCasing: '#9d8a72',
    minorFill: '#f9f3e4',
    secondaryCasing: '#836f57',
    secondaryFill: '#f6eedc',
    primaryCasing: '#695540',
    primaryFill: '#f0dfbe',
    trunkCasing: '#624e3a',
    trunkFill: '#e9d3ad',
    motorwayCasing: '#5e4a37',
    motorwayFill: '#e6cea6',
    hideModernHighways: true,
    railBase: '#3c3024',
    railDash: '#f8f2e4',
    railWidth: 2.2,
    borderColor: '#7a5244',
    fontTitle: 'LocuzSerifStrong',
    fontBody: 'LocuzSerif',
    fontWater: 'LocuzSerifItalic',
    fontRoad: 'LocuzSerifItalic',
    textColor: '#291f16',
    textSubColor: '#4e3f30',
    textWaterColor: '#375866',
    textParkColor: '#3f5a38',
    haloColor: '#efe4cc',
  },
  '1910': {
    name: 'Locuz 1910–1939 Sanborn Art Déco',
    bg: '#f4ecd9',
    residentialFill: '#efe5ce',
    industrialFill: '#e4c8a6',
    industrialPattern: 'pat-sanborn-hatch',
    parkFill: '#bdd2b5',
    parkPattern: 'pat-park-1920',
    parkOutline: '#5d7c58',
    waterFill: '#9fc3c6',
    waterPattern: 'pat-water-1920',
    waterInnerStroke: '#48757d',
    waterOuterStroke: '#7aa5ab',
    waterwayColor: '#5c8c94',
    // Paleta Sanborn determinista según altura del edificio (ladrillo rosa / ocre / marfil)
    buildingFill: [
      'case',
      ['>=', ['coalesce', ['get', 'render_height'], 0], 15],
      '#dfa89b',
      ['>=', ['coalesce', ['get', 'render_height'], 0], 8],
      '#e6cb8f',
      '#e4d8bd',
    ],
    buildingOutline: '#52473d',
    buildingMinZoom: 12.5,
    minorCasing: '#6c6256',
    minorFill: '#fbf7ec',
    secondaryCasing: '#483f37',
    secondaryFill: '#f3e4c3',
    primaryCasing: '#322a24',
    primaryFill: '#dfa957',
    trunkCasing: '#29211c',
    trunkFill: '#cf744c',
    motorwayCasing: '#261e1a',
    motorwayFill: '#c76440',
    railBase: '#9c2c22',
    railDash: '#faf4e6',
    railWidth: 2.1,
    borderColor: '#6d3d35',
    fontTitle: 'LocuzSerifStrong',
    fontBody: 'LocuzJost',
    fontWater: 'LocuzSerifItalic',
    fontRoad: 'LocuzJostStrong',
    textColor: '#231d18',
    textSubColor: '#483d33',
    textWaterColor: '#2c5b63',
    textParkColor: '#365836',
    haloColor: '#f4ecd9',
    roadTextUpper: true,
  },
  '1940': {
    name: 'Locuz 1940–1969 Medio Siglo Pemex',
    bg: '#f8f3e3',
    residentialFill: '#f2e9d3',
    residentialPattern: 'pat-halftone-1950',
    industrialFill: '#e8dec5',
    parkFill: '#bfe0b5',
    parkPattern: 'pat-park-1950',
    parkOutline: '#679b60',
    waterFill: '#9ed5df',
    waterInnerStroke: '#42879c',
    waterOuterStroke: '#73b3c4',
    waterwayColor: '#4d97ad',
    buildingFill: '#e9dfc7',
    buildingOutline: '#c2b599',
    buildingMinZoom: 13.5,
    minorCasing: '#9e9788',
    minorFill: '#fffdf7',
    secondaryCasing: '#6d665a',
    secondaryFill: '#faf1d4',
    primaryCasing: '#5c4a26',
    primaryFill: '#f0be38',
    trunkCasing: '#5b1e18',
    trunkFill: '#de4533',
    motorwayCasing: '#4a140f',
    motorwayFill: '#d63328',
    motorwayDash: '#fdf7e3',
    railBase: '#4c4640',
    railDash: '#f8f3e3',
    railWidth: 1.8,
    borderColor: '#b34338',
    fontTitle: 'LocuzJostStrong',
    fontBody: 'LocuzJost',
    fontWater: 'LocuzSerifItalic',
    fontRoad: 'LocuzJost',
    textColor: '#241e19',
    textSubColor: '#52493f',
    textWaterColor: '#24667a',
    textParkColor: '#356b34',
    haloColor: '#f8f3e3',
  },
  '1970': {
    name: 'Locuz 1970–1989 Guía Roji Clásica',
    bg: '#faf6ea',
    residentialFill: '#eee6cf',
    residentialPattern: 'pat-urban-1970',
    industrialFill: '#e1d9c4',
    parkFill: '#b6d585',
    parkOutline: '#698f42',
    waterFill: '#84c6e3',
    waterInnerStroke: '#3b82a3',
    waterOuterStroke: '#66aad0',
    waterwayColor: '#4693b8',
    buildingFill: '#e4dac0',
    buildingOutline: '#c4b89b',
    buildingMinZoom: 14,
    minorCasing: '#6e695f',
    minorFill: '#ffffff',
    secondaryCasing: '#5e584e',
    secondaryFill: '#fbf5de',
    primaryCasing: '#635327',
    primaryFill: '#f4d04e',
    trunkCasing: '#6e3b10',
    trunkFill: '#ef8522',
    motorwayCasing: '#4f120d',
    motorwayFill: '#d93626',
    motorwayDash: '#ffffff',
    railBase: '#33302c',
    railDash: '#faf6ea',
    railWidth: 2,
    borderColor: '#c43228',
    fontTitle: 'LocuzCondStrong',
    fontBody: 'LocuzCond',
    fontWater: 'LocuzCond',
    fontRoad: 'LocuzCondStrong',
    textColor: '#1f1c18',
    textSubColor: '#4a453d',
    textWaterColor: '#1f5e80',
    textParkColor: '#345e23',
    haloColor: '#faf6ea',
    roadTextUpper: true,
  },
  '1990': {
    name: 'Locuz 1990–1999 Guía Roji 90s',
    bg: '#f9f9f4',
    residentialFill: '#f3ead6',
    industrialFill: '#e7e5dd',
    parkFill: '#a8de8a',
    parkOutline: '#569e46',
    waterFill: '#85c3f0',
    waterInnerStroke: '#3a82c4',
    waterOuterStroke: '#6cb0e3',
    waterwayColor: '#4a96d6',
    buildingFill: '#e6e1d5',
    buildingOutline: '#c5beb0',
    buildingMinZoom: 13.8,
    minorCasing: '#8f959c',
    minorFill: '#ffffff',
    secondaryCasing: '#6c737c',
    secondaryFill: '#fcf9eb',
    primaryCasing: '#7a692c',
    primaryFill: '#fae37c',
    trunkCasing: '#7d4b13',
    trunkFill: '#f29f33',
    motorwayCasing: '#521118',
    motorwayFill: '#cc2936',
    motorwayDash: '#ffffff',
    railBase: '#3b424c',
    railDash: '#f9f9f4',
    railWidth: 1.9,
    borderColor: '#b82534',
    fontTitle: 'LocuzBarlowStrong',
    fontBody: 'LocuzBarlow',
    fontWater: 'LocuzBarlow',
    fontRoad: 'LocuzBarlowStrong',
    textColor: '#1b2129',
    textSubColor: '#47505c',
    textWaterColor: '#1e5e96',
    textParkColor: '#2c6b27',
    haloColor: '#ffffff',
  },
}

export function buildEraMapStyle(eraId: CartoEraId): StyleSpecification | string {
  if (eraId === '2000') {
    return MAP_CONFIG.styleUrl
  }

  const t = ERA_THEMES[eraId]
  const layers: Record<string, unknown>[] = [
    {
      id: 'era-background',
      type: 'background',
      paint: { 'background-color': t.bg },
    },
    {
      id: 'era-landuse-residential',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landuse',
      filter: ['in', 'class', 'residential', 'neighbourhood', 'suburb', 'commercial'],
      paint: t.residentialPattern
        ? { 'fill-pattern': t.residentialPattern, 'fill-opacity': 0.9 }
        : { 'fill-color': t.residentialFill, 'fill-opacity': 0.72 },
    },
    {
      id: 'era-landuse-industrial',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landuse',
      filter: ['in', 'class', 'industrial', 'railway', 'cemetery'],
      paint: t.industrialPattern
        ? { 'fill-pattern': t.industrialPattern, 'fill-opacity': 0.85 }
        : { 'fill-color': t.industrialFill, 'fill-opacity': 0.7 },
    },
    {
      id: 'era-park-fill',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'park',
      paint: t.parkPattern
        ? { 'fill-pattern': t.parkPattern, 'fill-opacity': 0.92 }
        : { 'fill-color': t.parkFill, 'fill-opacity': 0.88 },
    },
    {
      id: 'era-landcover-green',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landcover',
      filter: ['in', 'class', 'wood', 'grass', 'farmland'],
      paint: t.parkPattern
        ? { 'fill-pattern': t.parkPattern, 'fill-opacity': 0.75 }
        : { 'fill-color': t.parkFill, 'fill-opacity': 0.72 },
    },
    {
      id: 'era-park-outline',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'park',
      minzoom: 11,
      paint: {
        'line-color': t.parkOutline,
        'line-width': 0.9,
        'line-opacity': 0.72,
      },
    },
    {
      id: 'era-water-fill',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'water',
      paint: t.waterPattern
        ? { 'fill-pattern': t.waterPattern }
        : { 'fill-color': t.waterFill },
    },
    {
      id: 'era-water-shore-outer',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'water',
      paint: {
        'line-color': t.waterOuterStroke,
        'line-width': 3.2,
        'line-opacity': 0.55,
      },
    },
    {
      id: 'era-water-shore-inner',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'water',
      paint: {
        'line-color': t.waterInnerStroke,
        'line-width': 1.15,
        'line-opacity': 0.88,
      },
    },
    ...(t.waterThirdStroke
      ? [
          {
            id: 'era-water-shore-ripple',
            type: 'line' as const,
            source: 'openmaptiles',
            'source-layer': 'water',
            minzoom: 10,
            paint: {
              'line-color': t.waterThirdStroke,
              'line-width': 0.8,
              'line-offset': 3,
              'line-dasharray': [6, 3],
              'line-opacity': 0.52,
            },
          },
        ]
      : []),
    {
      id: 'era-waterway',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'waterway',
      paint: {
        'line-color': t.waterwayColor,
        'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.8, 14, 2.4],
      },
    },
    // Edificios: achurado litográfico en 1880, paleta Sanborn en 1910, relleno limpio en 1940–90
    {
      id: 'era-building-fill',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'building',
      minzoom: t.buildingMinZoom,
      paint: t.buildingPattern
        ? {
            'fill-pattern': t.buildingPattern,
            'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12.5, 0.45, 14.5, 0.94],
          }
        : {
            'fill-color': (t.buildingFill ?? '#e5dbc6') as never,
            'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12.5, 0.4, 14.5, 0.9],
          },
    },
    // En 1880 destacamos edificios altos/monumentales con achurado cruzado ocre
    ...(eraId === '1880'
      ? [
          {
            id: 'era-building-landmark-1880',
            type: 'fill' as const,
            source: 'openmaptiles',
            'source-layer': 'building',
            minzoom: 13,
            filter: ['>=', ['coalesce', ['get', 'render_height'], 0], 14],
            paint: {
              'fill-pattern': 'pat-crosshatch-1880',
              'fill-opacity': 0.95,
            },
          },
        ]
      : []),
    {
      id: 'era-building-outline',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'building',
      minzoom: Math.max(t.buildingMinZoom, 13.4),
      paint: {
        'line-color': t.buildingOutline,
        'line-width': ['interpolate', ['linear'], ['zoom'], 13.4, 0.45, 16, 1.05],
        'line-opacity': 0.82,
      },
    },
    // Calles menores (doble filete)
    {
      id: 'era-road-minor-casing',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      minzoom: 12,
      filter: ['in', 'class', 'minor', 'service', 'tertiary', 'path'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': t.minorCasing,
        'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.4, 15, 5.2, 17, 10.5],
      },
    },
    {
      id: 'era-road-minor-fill',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      minzoom: 12,
      filter: ['in', 'class', 'minor', 'service', 'tertiary'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': t.minorFill,
        'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.65, 15, 3.6, 17, 8.2],
      },
    },
    // Calles secundarias
    {
      id: 'era-road-secondary-casing',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      minzoom: 10,
      filter: ['==', 'class', 'secondary'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': t.secondaryCasing,
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.8, 14, 6.4, 17, 13.5],
      },
    },
    {
      id: 'era-road-secondary-fill',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      minzoom: 10,
      filter: ['==', 'class', 'secondary'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': t.secondaryFill,
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.9, 14, 4.6, 17, 11],
      },
    },
    // Avenidas primarias
    {
      id: 'era-road-primary-casing',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      minzoom: 8,
      filter: ['==', 'class', 'primary'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': t.primaryCasing,
        'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1.4, 12, 4.6, 16, 12.5],
      },
    },
    {
      id: 'era-road-primary-fill',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      minzoom: 8,
      filter: ['==', 'class', 'primary'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': t.primaryFill,
        'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.8, 12, 3.2, 16, 9.8],
      },
    },
    // Troncales / Ejes viales
    {
      id: 'era-road-trunk-casing',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      minzoom: 6,
      filter: ['==', 'class', 'trunk'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': t.trunkCasing,
        'line-width': [
          'interpolate',
          ['linear'],
          ['zoom'],
          6,
          t.hideModernHighways ? 1.1 : 1.8,
          12,
          t.hideModernHighways ? 4.4 : 6.4,
          16,
          t.hideModernHighways ? 11 : 14.5,
        ],
      },
    },
    {
      id: 'era-road-trunk-fill',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      minzoom: 6,
      filter: ['==', 'class', 'trunk'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': t.trunkFill,
        'line-width': [
          'interpolate',
          ['linear'],
          ['zoom'],
          6,
          t.hideModernHighways ? 0.6 : 1.1,
          12,
          t.hideModernHighways ? 3 : 4.5,
          16,
          t.hideModernHighways ? 8.5 : 11.4,
        ],
      },
    },
    // Autopistas / Periféricos (suavizadas en 1880, protagonistas en 1940–90)
    {
      id: 'era-road-motorway-casing',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      minzoom: t.hideModernHighways ? 9 : 5,
      filter: ['==', 'class', 'motorway'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': t.motorwayCasing,
        'line-width': [
          'interpolate',
          ['linear'],
          ['zoom'],
          5,
          t.hideModernHighways ? 1 : 2.2,
          12,
          t.hideModernHighways ? 4.2 : 7.4,
          16,
          t.hideModernHighways ? 10 : 16,
        ],
      },
    },
    {
      id: 'era-road-motorway-fill',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      minzoom: t.hideModernHighways ? 9 : 5,
      filter: ['==', 'class', 'motorway'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': t.motorwayFill,
        'line-width': [
          'interpolate',
          ['linear'],
          ['zoom'],
          5,
          t.hideModernHighways ? 0.5 : 1.3,
          12,
          t.hideModernHighways ? 2.8 : 5.2,
          16,
          t.hideModernHighways ? 7.8 : 12.6,
        ],
      },
    },
    ...(t.motorwayDash
      ? [
          {
            id: 'era-road-motorway-center',
            type: 'line' as const,
            source: 'openmaptiles',
            'source-layer': 'transportation',
            minzoom: 11,
            filter: ['==', 'class', 'motorway'],
            paint: {
              'line-color': t.motorwayDash,
              'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.8, 15, 1.4],
              'line-dasharray': [4, 3],
              'line-opacity': 0.85,
            },
          },
        ]
      : []),
    // Ferrocarriles y tranvías (trazo Baedeker a cuadros)
    {
      id: 'era-rail-base',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      minzoom: 10,
      filter: ['in', 'class', 'rail', 'transit'],
      paint: {
        'line-color': t.railBase,
        'line-width': t.railWidth,
      },
    },
    {
      id: 'era-rail-ties',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      minzoom: 10,
      filter: ['in', 'class', 'rail', 'transit'],
      paint: {
        'line-color': t.railDash,
        'line-width': Math.max(1, t.railWidth - 0.8),
        'line-dasharray': [3, 3],
      },
    },
    // Fronteras
    {
      id: 'era-boundary-country',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'boundary',
      filter: ['all', ['==', 'admin_level', 2], ['!=', 'maritime', 1]],
      paint: {
        'line-color': t.borderColor,
        'line-width': ['interpolate', ['linear'], ['zoom'], 2, 1.1, 8, 2.2],
        'line-dasharray': [6, 2, 1.5, 2],
      },
    },
    {
      id: 'era-boundary-state',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'boundary',
      minzoom: 4,
      filter: ['all', ['==', 'admin_level', 4], ['!=', 'maritime', 1]],
      paint: {
        'line-color': t.borderColor,
        'line-width': 1,
        'line-dasharray': [4, 3],
        'line-opacity': 0.65,
      },
    },
    // Etiquetas de agua
    {
      id: 'era-label-water',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'water_name',
      layout: {
        'text-field': ['coalesce', ['get', 'name:es'], ['get', 'name']],
        'text-font': [t.fontWater],
        'text-size': ['interpolate', ['linear'], ['zoom'], 5, 11, 13, 14.5],
        'text-letter-spacing': 0.14,
      },
      paint: {
        'text-color': t.textWaterColor,
        'text-halo-color': t.haloColor,
        'text-halo-width': 1.4,
      },
    },
    // Etiquetas de parques y plazas
    {
      id: 'era-label-park',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'poi',
      minzoom: 12,
      filter: ['in', 'class', 'park', 'garden', 'cemetery', 'square'],
      layout: {
        'text-field': ['coalesce', ['get', 'name:es'], ['get', 'name']],
        'text-font': [t.fontBody],
        'text-size': ['interpolate', ['linear'], ['zoom'], 12, 10.5, 15, 13],
        'text-letter-spacing': 0.08,
        'text-max-width': 9,
      },
      paint: {
        'text-color': t.textParkColor,
        'text-halo-color': t.haloColor,
        'text-halo-width': 1.4,
      },
    },
    // Nombres de calles
    {
      id: 'era-label-road',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'transportation_name',
      minzoom: 12.5,
      layout: {
        'symbol-placement': 'line',
        'text-field': ['coalesce', ['get', 'name:es'], ['get', 'name']],
        'text-font': [t.fontRoad],
        'text-transform': t.roadTextUpper ? 'uppercase' : 'none',
        'text-size': ['interpolate', ['linear'], ['zoom'], 12.5, 10, 16, 13.5],
        'text-letter-spacing': t.roadTextUpper ? 0.09 : 0.04,
      },
      paint: {
        'text-color': t.textSubColor,
        'text-halo-color': t.haloColor,
        'text-halo-width': 1.8,
      },
    },
    // Barrios y colonias
    {
      id: 'era-label-neighbourhood',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'place',
      minzoom: 11,
      maxzoom: 16,
      filter: ['in', 'class', 'suburb', 'neighbourhood', 'quarter'],
      layout: {
        'text-field': ['upcase', ['coalesce', ['get', 'name:es'], ['get', 'name']]],
        'text-font': [t.fontTitle],
        'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10.5, 14, 14],
        'text-letter-spacing': eraId === '1970' ? 0.09 : 0.22,
      },
      paint: {
        'text-color': t.textSubColor,
        'text-halo-color': t.haloColor,
        'text-halo-width': 1.8,
      },
    },
    // Ciudades y pueblos
    {
      id: 'era-label-city',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'place',
      minzoom: 4,
      filter: ['in', 'class', 'city', 'town'],
      layout: {
        'text-field': ['coalesce', ['get', 'name:es'], ['get', 'name']],
        'text-font': [t.fontTitle],
        'text-size': ['interpolate', ['linear'], ['zoom'], 4, 12, 10, 18.5, 13, 22],
        'text-letter-spacing': eraId === '1970' ? 0.05 : 0.1,
      },
      paint: {
        'text-color': t.textColor,
        'text-halo-color': t.haloColor,
        'text-halo-width': 2.1,
      },
    },
    // Países
    {
      id: 'era-label-country',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'place',
      maxzoom: 7,
      filter: ['==', 'class', 'country'],
      layout: {
        'text-field': ['upcase', ['coalesce', ['get', 'name:es'], ['get', 'name']]],
        'text-font': [t.fontTitle],
        'text-size': ['interpolate', ['linear'], ['zoom'], 2, 11, 6, 17],
        'text-letter-spacing': 0.28,
      },
      paint: {
        'text-color': t.textColor,
        'text-halo-color': t.haloColor,
        'text-halo-width': 2,
      },
    },
  ]

  return {
    version: 8,
    name: t.name,
    sources: {
      openmaptiles: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
      },
    },
    layers,
  } as unknown as StyleSpecification
}
