/**
 * Configuración base del mapa.
 * Vista inicial enfocada en México, pero preparada para escalar de forma global:
 * no se bloquean coordenadas fuera de México para no requerir migraciones después.
 */
export const MAP_CONFIG = {
  // País prioritario para la vista inicial y sesgo de búsqueda (no restrictivo)
  defaultCountryCode: 'MX',
  countryName: 'México',
  // Vista inicial: CDMX (cubre las fotos históricas de prueba; se puede explorar todo el país y el mundo)
  center: [-99.132, 19.455] as [number, number],
  zoom: 11.4,
  // Permite alejar hasta ver todo el planeta cuando crezca a nivel global
  minZoom: 1.5,
  maxZoom: 19,
  // Estilo vectorial personalizado estilo litografía s. XIX (OpenFreeMap sin API key)
  lithographStyleUrl: '/styles/locuz-lithograph.json',
  // Estilo vectorial moderno gratuito de OpenFreeMap (alternativa seleccionable)
  styleUrl: 'https://tiles.openfreemap.org/styles/positron',
  // Límites globales válidos [minLng, minLat, maxLng, maxLat]
  worldBounds: [-180, -85, 180, 85] as [number, number, number, number],
  minYear: 1850,
  maxYear: 2026,
} as const
