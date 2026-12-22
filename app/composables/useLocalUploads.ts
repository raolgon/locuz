import type { LocalPendingUpload, PhotoStatus } from '../../shared/schemas/photo'

const STORAGE_KEY = 'locuz_my_uploads_v1'
const MAX_LOCAL_ITEMS = 20

type LookupStatus = PhotoStatus | 'deleted'

export function useLocalUploads() {
  const uploads = useState<LocalPendingUpload[]>('locuz-local-uploads', () => [])
  const hydrated = useState<boolean>('locuz-local-uploads-hydrated', () => false)

  const pendingUploads = computed(() =>
    uploads.value.filter((u) => (u.status ?? 'pending') === 'pending'),
  )

  function load() {
    if (!import.meta.client || hydrated.value) return
    hydrated.value = true
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        uploads.value = parsed.slice(0, MAX_LOCAL_ITEMS)
      }
    } catch {
      uploads.value = []
    }
  }

  function persist() {
    if (!import.meta.client) return
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(uploads.value.slice(0, MAX_LOCAL_ITEMS)))
    } catch {
      uploads.value = uploads.value.slice(0, Math.max(1, uploads.value.length - 5))
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(uploads.value))
      } catch {
        // Ignorar en modo privado estricto
      }
    }
  }

  function addUpload(item: LocalPendingUpload) {
    load()
    const entry: LocalPendingUpload = { ...item, status: item.status ?? 'pending' }
    uploads.value = [entry, ...uploads.value.filter((u) => u.id !== item.id)].slice(0, MAX_LOCAL_ITEMS)
    persist()
  }

  function removeUpload(id: string) {
    load()
    uploads.value = uploads.value.filter((u) => u.id !== id)
    persist()
  }

  function pruneApproved(approvedIds: Set<string>) {
    if (approvedIds.size === 0 || uploads.value.length === 0) return
    let changed = false
    const next = uploads.value.map((u) => {
      if (approvedIds.has(u.id) && u.status !== 'approved') {
        changed = true
        return { ...u, status: 'approved' as const }
      }
      return u
    })
    if (changed) {
      uploads.value = next
      persist()
    }
  }

  /**
   * Consulta al servidor el estado real de los envíos guardados en este dispositivo.
   * - `deleted`: se elimina de la lista local y del mapa.
   * - `rejected`: quita el pin fantasma del mapa y lo marca como "No aprobada" en Mis envíos.
   * - `approved`: quita el pin fantasma (ya está el pin público) y lo marca como "Publicada".
   */
  async function syncStatuses(): Promise<boolean> {
    if (!import.meta.client) return false
    load()
    if (uploads.value.length === 0) return false

    const ids = uploads.value.map((u) => u.id).slice(0, MAX_LOCAL_ITEMS)
    try {
      const res = await $fetch<{ statuses: Record<string, LookupStatus> }>('/api/photos/status', {
        query: { ids: ids.join(',') },
      })
      const map = res.statuses ?? {}
      let changed = false
      const next: LocalPendingUpload[] = []

      for (const item of uploads.value) {
        const remote = map[item.id]
        if (!remote || remote === 'deleted') {
          changed = true
          continue
        }
        if ((item.status ?? 'pending') !== remote) {
          changed = true
          next.push({ ...item, status: remote })
        } else {
          next.push(item)
        }
      }

      if (changed) {
        uploads.value = next
        persist()
      }
      return changed
    } catch {
      return false
    }
  }

  return {
    uploads,
    pendingUploads,
    load,
    addUpload,
    removeUpload,
    pruneApproved,
    syncStatuses,
  }
}
