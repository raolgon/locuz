<script setup lang="ts">
import type { ExportedPhoto } from './PrivacyEditor.vue'
import {
  DATE_PRECISIONS,
  DATE_PRECISION_LABELS,
  LOCATION_PRECISIONS,
  LOCATION_PRECISION_LABELS,
  MAX_RAW_FILE_BYTES,
  PHOTO_CATEGORIES,
  PHOTO_CATEGORY_LABELS,
  type DatePrecision,
  type LocalPendingUpload,
  type LocationPrecision,
  type PhotoCategory,
} from '../../../shared/schemas/photo'
import { MAP_CONFIG } from '../../../shared/config/map'

const props = defineProps<{
  active: boolean
  step: 1 | 2 | 3
  coords: { lat: number; lng: number }
  stagedFile: File | null
}>()

const emit = defineEmits<{
  'update:step': [step: 1 | 2 | 3]
  'update:stagedFile': [file: File | null]
  cancel: []
  submitted: [upload: LocalPendingUpload]
}>()

const fileError = ref<string | null>(null)
const exported = ref<ExportedPhoto | null>(null)
const turnstileToken = ref('')
const turnstileRef = ref<{ reset: () => void } | null>(null)

// Campos del paso 3
const title = ref('')
const yearApprox = ref<number | undefined>(undefined)
const datePrecision = ref<DatePrecision>('year')
const category = ref<PhotoCategory>('negocio')
const description = ref('')
const addressHint = ref('')
const locationPrecision = ref<LocationPrecision>('approximate')
const locationNote = ref('')
const creditName = ref('')
const confirmed = ref(false)

const submitting = ref(false)
const submitError = ref<string | null>(null)

const DECADE_SHORTCUTS = [1920, 1930, 1940, 1950, 1960, 1970, 1980, 1990]

function clearPreviewUrl() {
  if (exported.value?.previewUrl) {
    URL.revokeObjectURL(exported.value.previewUrl)
  }
  exported.value = null
}

function resetAll() {
  fileError.value = null
  submitError.value = null
  clearPreviewUrl()
  title.value = ''
  yearApprox.value = undefined
  datePrecision.value = 'year'
  category.value = 'negocio'
  description.value = ''
  addressHint.value = ''
  locationPrecision.value = 'approximate'
  locationNote.value = ''
  creditName.value = ''
  confirmed.value = false
  turnstileToken.value = ''
  submitting.value = false
}

watch(
  () => props.active,
  (isActive) => {
    if (!isActive) {
      resetAll()
    }
  },
)

onBeforeUnmount(clearPreviewUrl)

function handleFileChange(e: Event) {
  fileError.value = null
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  if (!file.type.startsWith('image/')) {
    fileError.value = 'Selecciona un archivo de imagen válido (JPG, PNG o WebP).'
    return
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    fileError.value = 'La imagen supera el límite de 15 MB antes de comprimir.'
    return
  }

  emit('update:stagedFile', file)
  emit('update:step', 2)
}

function handleEditorDone(payload: ExportedPhoto) {
  clearPreviewUrl()
  exported.value = payload
  submitError.value = null
  emit('update:step', 3)
}

function pickDecade(decade: number) {
  yearApprox.value = decade
  datePrecision.value = 'decade'
}

function handleCancel() {
  resetAll()
  emit('cancel')
}

async function handleSubmit() {
  if (!exported.value || submitting.value) return
  submitError.value = null

  if (!yearApprox.value) {
    submitError.value = 'Indica un año aproximado o elige una década.'
    return
  }

  submitting.value = true
  try {
    const metadata = {
      title: title.value,
      description: description.value,
      category: category.value,
      yearApprox: yearApprox.value,
      datePrecision: datePrecision.value,
      lat: Number(props.coords.lat.toFixed(6)),
      lng: Number(props.coords.lng.toFixed(6)),
      locationPrecision: locationPrecision.value,
      locationNote: locationNote.value,
      addressHint: addressHint.value,
      creditName: creditName.value,
      width: exported.value.width,
      height: exported.value.height,
      turnstileToken: turnstileToken.value,
    }

    const formData = new FormData()
    formData.append('image', exported.value.imageBlob, `photo.${exported.value.ext}`)
    formData.append('thumb', exported.value.thumbBlob, `thumb.${exported.value.ext}`)
    formData.append('metadata', JSON.stringify(metadata))

    const res = await $fetch<{ id: string; status: 'pending'; createdAt: number; message: string }>(
      '/api/photos',
      {
        method: 'POST',
        body: formData,
      },
    )

    emit('submitted', {
      id: res.id,
      title: title.value.trim(),
      yearApprox: yearApprox.value,
      category: category.value,
      lat: metadata.lat,
      lng: metadata.lng,
      thumbDataUrl: exported.value.thumbDataUrl,
      createdAt: res.createdAt,
    })
    resetAll()
  } catch (err: unknown) {
    const fetchErr = err as { data?: { message?: string }; statusCode?: number }
    if (fetchErr?.statusCode === 429) {
      submitError.value =
        fetchErr.data?.message ??
        'Has alcanzado el límite temporal de envíos. Intenta más tarde.'
    } else {
      submitError.value =
        fetchErr?.data?.message ?? 'No pudimos enviar tu foto. Revisa los datos e intenta de nuevo.'
    }
    // Los tokens de Turnstile son de un solo uso: reiniciar tras cualquier intento fallido
    turnstileRef.value?.reset()
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <template v-if="active">
    <!-- Mira central fija para el paso 1 -->
    <div
      v-if="step === 1"
      class="pointer-events-none fixed inset-0 z-20 flex items-center justify-center"
    >
      <div class="flex -translate-y-6 flex-col items-center">
        <div class="locuz-panel mb-2 whitespace-nowrap px-3.5 py-1.5 text-xs font-semibold">
          Mueve el plano para cuadrar el punto exacto
        </div>
        <svg width="40" height="50" viewBox="0 0 40 50" fill="none" class="drop-shadow-lg">
          <path
            d="M20 48C20 48 36 31.5 36 18C36 9.163 28.837 2 20 2C11.163 2 4 9.163 4 18C4 31.5 20 48 20 48Z"
            fill="#8f2d1f"
            stroke="#faf4e8"
            stroke-width="3"
          />
          <circle cx="20" cy="18" r="6" fill="#faf4e8" />
        </svg>
        <div class="-mt-1 h-1.5 w-3 rounded-full bg-black/30" />
      </div>
    </div>

    <!-- Paso 1: Dock inferior (el mapa sigue interactivo) -->
    <div
      v-if="step === 1"
      class="locuz-panel locuz-panel-framed fixed bottom-5 left-1/2 z-40 w-[calc(100%-2rem)] max-w-[460px] -translate-x-1/2 space-y-3 p-4"
    >
      <div class="flex items-start justify-between gap-2 border-b border-[#c5b59b] pb-2">
        <div>
          <p class="font-mono text-[11px] font-semibold tracking-wider text-[#8f2d1f] uppercase">
            Paso 1 de 3 · Sin cuenta
          </p>
          <h2 class="locuz-serif text-lg font-bold">
            Elige ubicación y fotografía
          </h2>
        </div>
        <button
          type="button"
          class="px-2 py-1 text-xs font-semibold uppercase opacity-70 hover:opacity-100"
          @click="handleCancel"
        >
          Cancelar
        </button>
      </div>

      <p class="border border-[#c5b59b] bg-[#f2ead8] px-3 py-1.5 font-mono text-xs opacity-85 tabular-nums">
        Punto: <strong>{{ coords.lat.toFixed(5) }}, {{ coords.lng.toFixed(5) }}</strong>
      </p>

      <p v-if="fileError" class="text-xs font-medium text-[#8f2d1f]">{{ fileError }}</p>

      <div class="flex flex-wrap items-center gap-2">
        <button
          v-if="stagedFile"
          type="button"
          class="flex-1 border border-[#5f1b12] bg-[#8f2d1f] px-3.5 py-2.5 text-xs font-semibold tracking-wider text-[#fbf6ed] uppercase hover:bg-[#742216]"
          @click="emit('update:step', 2)"
        >
          Usar "{{ stagedFile.name }}" →
        </button>

        <label
          class="flex flex-1 cursor-pointer items-center justify-center border px-3.5 py-2.5 text-center text-xs font-semibold tracking-wider uppercase transition"
          :class="
            stagedFile
              ? 'border-[#6e5d4b] bg-[#f2ead8] text-[#261d16] hover:bg-[#e7dac1]'
              : 'border-[#5f1b12] bg-[#8f2d1f] text-[#fbf6ed] hover:bg-[#742216]'
          "
        >
          <span>{{ stagedFile ? 'Cambiar foto' : 'Elegir foto de mi dispositivo' }}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/*"
            class="hidden"
            @change="handleFileChange"
          />
        </label>
      </div>
    </div>

    <!-- Pasos 2 y 3: Modal centrado -->
    <div
      v-if="step === 2 || step === 3"
      class="fixed inset-0 z-50 flex items-center justify-center bg-[#18120d]/65 p-3 backdrop-blur-xs sm:p-5"
    >
      <div class="locuz-panel locuz-panel-framed max-h-[92vh] w-full max-w-2xl overflow-y-auto p-5 sm:p-6">
        <UploadPrivacyEditor
          v-if="step === 2 && stagedFile"
          :file="stagedFile"
          @back="emit('update:step', 1)"
          @cancel="handleCancel"
          @done="handleEditorDone"
        />

        <!-- Paso 3: Ficha express -->
        <form v-else-if="step === 3 && exported" class="space-y-4" @submit.prevent="handleSubmit">
          <div class="flex items-start justify-between gap-3 border-b border-[#c5b59b] pb-2.5">
            <div>
              <p class="font-mono text-[11px] font-semibold tracking-wider text-[#8f2d1f] uppercase">
                Paso 3 de 3 · Casi listo
              </p>
              <h2 class="locuz-serif text-xl font-bold">
                Cuéntanos qué es esta fotografía
              </h2>
            </div>
            <button
              type="button"
              class="px-2.5 py-1 text-xs font-semibold uppercase opacity-70 hover:opacity-100"
              @click="handleCancel"
            >
              Cancelar
            </button>
          </div>

          <div
            v-if="submitError"
            class="border border-[#8f2d1f] bg-[#f8e4df] px-3.5 py-2.5 text-xs font-medium text-[#7a2216]"
          >
            {{ submitError }}
          </div>

          <div class="grid grid-cols-1 items-start gap-4 sm:grid-cols-[160px_1fr]">
            <div class="space-y-1.5">
              <div class="border border-[#6e5d4b] bg-[#f5eee0] p-1.5">
                <img
                  :src="exported.previewUrl"
                  alt="Vista previa editada"
                  class="aspect-[4/3] w-full border border-[#c5b59b] object-cover"
                />
              </div>
              <p class="font-mono text-[11px] opacity-65 tabular-nums">
                {{ exported.width }}×{{ exported.height }} · {{ Math.round(exported.imageBlob.size / 1024) }} KB
              </p>
            </div>

            <div class="space-y-3">
              <div>
                <label for="upload-title" class="mb-1 block text-xs font-semibold">
                  ¿Qué lugar es? *
                </label>
                <input
                  id="upload-title"
                  v-model="title"
                  type="text"
                  required
                  minlength="3"
                  maxlength="100"
                  placeholder="Ej. Nevería La Violeta en la esquina de Madero"
                  class="w-full border border-[#b8a58a] bg-[#fffdf8] px-3 py-2 text-sm text-[#261d16] focus:border-[#8f2d1f] focus:outline-none"
                />
              </div>

              <div>
                <label for="upload-year" class="mb-1 block text-xs font-semibold">
                  ¿De qué año aproximado? *
                </label>
                <div class="mb-2 flex flex-wrap gap-1">
                  <button
                    v-for="dec in DECADE_SHORTCUTS"
                    :key="dec"
                    type="button"
                    class="border border-[#c5b59b] bg-[#f2ead8] px-2 py-1 text-xs font-semibold hover:bg-[#e7dac1]"
                    @click="pickDecade(dec)"
                  >
                    {{ dec }}s
                  </button>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <input
                    id="upload-year"
                    v-model.number="yearApprox"
                    type="number"
                    required
                    :min="MAP_CONFIG.minYear"
                    :max="MAP_CONFIG.maxYear"
                    placeholder="Ej. 1964"
                    class="w-32 border border-[#b8a58a] bg-[#fffdf8] px-3 py-1.5 text-sm text-[#261d16] tabular-nums focus:border-[#8f2d1f] focus:outline-none"
                  />
                  <select
                    v-model="datePrecision"
                    aria-label="Precisión de la fecha"
                    class="border border-[#b8a58a] bg-[#fffdf8] px-2.5 py-1.5 text-xs font-medium text-[#261d16] focus:border-[#8f2d1f] focus:outline-none"
                  >
                    <option v-for="prec in DATE_PRECISIONS" :key="prec" :value="prec">
                      {{ DATE_PRECISION_LABELS[prec] }}
                    </option>
                  </select>
                </div>
              </div>

              <div>
                <span class="mb-1 block text-xs font-semibold">Categoría *</span>
                <div class="flex flex-wrap gap-1.5">
                  <button
                    v-for="cat in PHOTO_CATEGORIES"
                    :key="cat"
                    type="button"
                    class="border px-2.5 py-1 text-xs font-semibold transition"
                    :class="
                      category === cat
                        ? 'border-[#8f2d1f] bg-[#8f2d1f] text-[#fbf6ed]'
                        : 'border-[#6e5d4b] bg-[#f5eee0] text-[#261d16] hover:bg-[#ede3cf]'
                    "
                    @click="category = cat"
                  >
                    {{ PHOTO_CATEGORY_LABELS[cat] }}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <details class="border border-[#c5b59b] bg-[#f2ead8]/80 px-3.5 py-2.5 text-xs">
            <summary class="cursor-pointer font-semibold">
              Añadir historia, referencia o crédito (opcional)
            </summary>
            <div class="mt-3 space-y-2.5">
              <textarea
                v-model="description"
                rows="3"
                maxlength="1000"
                placeholder="¿Qué recuerdas de este lugar? ¿Qué hay ahí hoy?"
                class="w-full border border-[#b8a58a] bg-[#fffdf8] px-3 py-2 text-sm text-[#261d16] focus:border-[#8f2d1f] focus:outline-none"
              />
              <input
                v-model="addressHint"
                type="text"
                maxlength="140"
                placeholder="Referencia (ej. Centro Histórico, Guadalajara)"
                class="w-full border border-[#b8a58a] bg-[#fffdf8] px-3 py-1.5 text-sm text-[#261d16] focus:border-[#8f2d1f] focus:outline-none"
              />
              <div class="grid grid-cols-1 gap-2 sm:grid-cols-[190px_1fr]">
                <select
                  v-model="locationPrecision"
                  aria-label="Precisión de la ubicación"
                  class="border border-[#b8a58a] bg-[#fffdf8] px-2.5 py-1.5 text-xs font-medium text-[#261d16] focus:border-[#8f2d1f] focus:outline-none"
                >
                  <option v-for="lp in LOCATION_PRECISIONS" :key="lp" :value="lp">
                    {{ LOCATION_PRECISION_LABELS[lp] }}
                  </option>
                </select>
                <input
                  v-model="locationNote"
                  type="text"
                  maxlength="400"
                  placeholder="Nota de localización (ej. esquina aproximada, mirando al norte)"
                  class="w-full border border-[#b8a58a] bg-[#fffdf8] px-3 py-1.5 text-xs text-[#261d16] focus:border-[#8f2d1f] focus:outline-none"
                />
              </div>
              <input
                v-model="creditName"
                type="text"
                maxlength="60"
                placeholder="Crédito opcional (si lo dejas vacío dirá Anónimo)"
                class="w-full border border-[#b8a58a] bg-[#fffdf8] px-3 py-1.5 text-sm text-[#261d16] focus:border-[#8f2d1f] focus:outline-none"
              />
            </div>
          </details>

          <label class="flex cursor-pointer items-start gap-2 text-xs opacity-80">
            <input
              v-model="confirmed"
              type="checkbox"
              required
              class="mt-0.5 accent-[#8f2d1f]"
            />
            <span>
              Confirmo que esta foto es mía, de archivo familiar o de dominio público, y que oculté
              caras o datos sensibles si era necesario.
            </span>
          </label>

          <ClientOnly>
            <UploadTurnstileWidget
              ref="turnstileRef"
              action="upload_photo"
              @token="(tok) => (turnstileToken = tok)"
            />
          </ClientOnly>

          <div class="flex items-center justify-between pt-1">
            <button
              type="button"
              :disabled="submitting"
              class="border border-[#6e5d4b] bg-[#f2ead8] px-3.5 py-2 text-xs font-semibold tracking-wider uppercase hover:bg-[#e7dac1] disabled:opacity-50"
              @click="emit('update:step', 2)"
            >
              ← Editar foto
            </button>
            <button
              type="submit"
              :disabled="submitting || !confirmed || !title.trim() || !yearApprox"
              class="border border-[#5f1b12] bg-[#8f2d1f] px-5 py-2.5 text-xs font-semibold tracking-wider text-[#fbf6ed] uppercase shadow-md hover:bg-[#742216] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {{ submitting ? 'Enviando…' : 'Enviar a revisión' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </template>
</template>
