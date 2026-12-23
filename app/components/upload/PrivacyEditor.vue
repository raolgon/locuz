<script setup lang="ts">
import {
  MAX_IMAGE_DIMENSION,
  MAX_THUMB_DIMENSION,
} from '../../../shared/schemas/photo'

export interface ExportedPhoto {
  imageBlob: Blob
  thumbBlob: Blob
  previewUrl: string
  thumbDataUrl: string
  width: number
  height: number
  ext: 'webp' | 'jpg'
}

type EditorTool = 'pixel' | 'solid' | 'crop'

interface CropRect {
  x: number
  y: number
  w: number
  h: number
}

const props = defineProps<{
  file: File
}>()

const emit = defineEmits<{
  back: []
  cancel: []
  done: [payload: ExportedPhoto]
}>()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const tool = ref<EditorTool>('pixel')
const brushSize = ref<number>(36)
const loading = ref(true)
const exporting = ref(false)
const loadError = ref<string | null>(null)
const undoCount = ref(0)
const cropRect = ref<CropRect | null>(null)
const canvasDims = ref({ w: 0, h: 0 })

let undoStack: ImageData[] = []
const MAX_UNDO = 15

let painting = false
let cropStart: { x: number; y: number } | null = null

function pushUndo() {
  const canvas = canvasRef.value
  if (!canvas || canvas.width === 0 || canvas.height === 0) return
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return
  undoStack.push(ctx.getImageData(0, 0, canvas.width, canvas.height))
  if (undoStack.length > MAX_UNDO) {
    undoStack.shift()
  }
  undoCount.value = undoStack.length
}

async function loadImageFile(file: File) {
  loading.value = true
  loadError.value = null
  cropRect.value = null
  undoStack = []
  undoCount.value = 0

  try {
    const objectUrl = URL.createObjectURL(file)
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image()
        el.onload = () => resolve(el)
        el.onerror = () => reject(new Error('No se pudo leer la imagen'))
        el.src = objectUrl
      })

      await nextTick()
      const canvas = canvasRef.value
      if (!canvas) throw new Error('Canvas no disponible')

      // Trabajar a máximo 1600px para mantener edición fluida y sin EXIF
      const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight))
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
      canvasDims.value = { w: canvas.width, h: canvas.height }

      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) throw new Error('Contexto 2D no disponible')
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    } finally {
      URL.revokeObjectURL(objectUrl)
    }
  } catch {
    loadError.value = 'No pudimos abrir este archivo. Prueba con una imagen JPG, PNG o WebP.'
  } finally {
    loading.value = false
  }
}

watch(
  () => props.file,
  (file) => {
    if (file) loadImageFile(file)
  },
  { immediate: true },
)

function getCanvasPoint(e: PointerEvent): { x: number; y: number } {
  const canvas = canvasRef.value!
  const rect = canvas.getBoundingClientRect()
  const x = Math.max(0, Math.min(canvas.width, ((e.clientX - rect.left) / rect.width) * canvas.width))
  const y = Math.max(0, Math.min(canvas.height, ((e.clientY - rect.top) / rect.height) * canvas.height))
  return { x, y }
}

function applyBrush(cx: number, cy: number) {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return

  // Escalar el pincel proporcionalmente al tamaño de la imagen para que se sienta igual en fotos grandes
  const rect = canvas.getBoundingClientRect()
  const ratio = rect.width > 0 ? canvas.width / rect.width : 1
  const r = Math.max(12, Math.round((brushSize.value * ratio) / 1.4))

  const x0 = Math.max(0, Math.floor(cx - r))
  const y0 = Math.max(0, Math.floor(cy - r))
  const w = Math.min(canvas.width - x0, r * 2)
  const h = Math.min(canvas.height - y0, r * 2)
  if (w <= 0 || h <= 0) return

  if (tool.value === 'solid') {
    ctx.fillStyle = '#1c1917'
    ctx.fillRect(x0, y0, w, h)
    return
  }

  // Pixelado irreversible por promedio de bloques
  const block = Math.max(10, Math.round(r / 2.6))
  const imgData = ctx.getImageData(x0, y0, w, h)
  const data = imgData.data

  for (let by = 0; by < h; by += block) {
    for (let bx = 0; bx < w; bx += block) {
      let sr = 0
      let sg = 0
      let sb = 0
      let count = 0
      const maxY = Math.min(by + block, h)
      const maxX = Math.min(bx + block, w)
      for (let y = by; y < maxY; y++) {
        for (let x = bx; x < maxX; x++) {
          const i = (y * w + x) * 4
          sr += data[i] ?? 0
          sg += data[i + 1] ?? 0
          sb += data[i + 2] ?? 0
          count++
        }
      }
      if (count > 0) {
        ctx.fillStyle = `rgb(${Math.round(sr / count)},${Math.round(sg / count)},${Math.round(sb / count)})`
        ctx.fillRect(x0 + bx, y0 + by, maxX - bx, maxY - by)
      }
    }
  }
}

function onPointerDown(e: PointerEvent) {
  const canvas = canvasRef.value
  if (!canvas || loading.value || exporting.value) return
  canvas.setPointerCapture(e.pointerId)
  const pt = getCanvasPoint(e)

  if (tool.value === 'crop') {
    cropStart = pt
    cropRect.value = { x: pt.x, y: pt.y, w: 0, h: 0 }
    return
  }

  painting = true
  pushUndo()
  applyBrush(pt.x, pt.y)
}

function onPointerMove(e: PointerEvent) {
  const canvas = canvasRef.value
  if (!canvas) return
  const pt = getCanvasPoint(e)

  if (tool.value === 'crop' && cropStart) {
    cropRect.value = {
      x: Math.min(cropStart.x, pt.x),
      y: Math.min(cropStart.y, pt.y),
      w: Math.abs(pt.x - cropStart.x),
      h: Math.abs(pt.y - cropStart.y),
    }
    return
  }

  if (painting) {
    applyBrush(pt.x, pt.y)
  }
}

function onPointerUp() {
  painting = false
  cropStart = null
}

function applyCrop() {
  const canvas = canvasRef.value
  const rect = cropRect.value
  if (!canvas || !rect || rect.w < 24 || rect.h < 24) {
    cropRect.value = null
    return
  }
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return

  pushUndo()
  const sx = Math.round(rect.x)
  const sy = Math.round(rect.y)
  const sw = Math.max(1, Math.min(canvas.width - sx, Math.round(rect.w)))
  const sh = Math.max(1, Math.min(canvas.height - sy, Math.round(rect.h)))
  const cropped = ctx.getImageData(sx, sy, sw, sh)

  canvas.width = sw
  canvas.height = sh
  canvasDims.value = { w: sw, h: sh }
  ctx.putImageData(cropped, 0, 0)
  cropRect.value = null
  tool.value = 'pixel'
}

function rotate(direction: 1 | -1) {
  const canvas = canvasRef.value
  if (!canvas || loading.value) return
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return

  cropRect.value = null
  pushUndo()

  const temp = document.createElement('canvas')
  temp.width = canvas.height
  temp.height = canvas.width
  const tctx = temp.getContext('2d')
  if (!tctx) return

  tctx.translate(temp.width / 2, temp.height / 2)
  tctx.rotate((direction * Math.PI) / 2)
  tctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2)

  canvas.width = temp.width
  canvas.height = temp.height
  canvasDims.value = { w: canvas.width, h: canvas.height }
  ctx.drawImage(temp, 0, 0)
}

function undo() {
  const canvas = canvasRef.value
  const prev = undoStack.pop()
  undoCount.value = undoStack.length
  if (!canvas || !prev) return
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return
  cropRect.value = null
  canvas.width = prev.width
  canvas.height = prev.height
  canvasDims.value = { w: prev.width, h: prev.height }
  ctx.putImageData(prev, 0, 0)
}

function resizeCanvas(source: HTMLCanvasElement, maxDim: number): HTMLCanvasElement {
  const scale = Math.min(1, maxDim / Math.max(source.width, source.height))
  const out = document.createElement('canvas')
  out.width = Math.max(1, Math.round(source.width * scale))
  out.height = Math.max(1, Math.round(source.height * scale))
  const octx = out.getContext('2d')!
  octx.drawImage(source, 0, 0, out.width, out.height)
  return out
}

function canvasToBlob(target: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => target.toBlob((blob) => resolve(blob), mime, quality))
}

async function handleExport() {
  const canvas = canvasRef.value
  if (!canvas || loading.value || exporting.value) return
  exporting.value = true
  try {
    let mainCanvas = resizeCanvas(canvas, MAX_IMAGE_DIMENSION)
    const thumbCanvas = resizeCanvas(canvas, MAX_THUMB_DIMENSION)
    const miniCanvas = resizeCanvas(canvas, 160)

    let imageBlob = await canvasToBlob(mainCanvas, 'image/webp', 0.82)
    let ext: 'webp' | 'jpg' = 'webp'
    if (!imageBlob || imageBlob.type !== 'image/webp') {
      imageBlob = await canvasToBlob(mainCanvas, 'image/jpeg', 0.85)
      ext = 'jpg'
    }
    if (!imageBlob) throw new Error('No se pudo exportar la imagen principal')

    const mime = ext === 'webp' ? 'image/webp' : 'image/jpeg'

    // Compresión adaptativa para mantenerse bajo el límite seguro de 820 KB (compatible con D1 y carga rápida)
    const TARGET_MAX_BYTES = 820 * 1024
    if (imageBlob.size > TARGET_MAX_BYTES) {
      const steps: Array<{ dim: number; quality: number }> = [
        { dim: MAX_IMAGE_DIMENSION, quality: 0.72 },
        { dim: 1280, quality: 0.72 },
        { dim: 1080, quality: 0.65 },
      ]
      for (const step of steps) {
        const candidateCanvas = resizeCanvas(canvas, step.dim)
        const candidate = await canvasToBlob(candidateCanvas, mime, step.quality)
        if (candidate) {
          mainCanvas = candidateCanvas
          imageBlob = candidate
          if (imageBlob.size <= TARGET_MAX_BYTES) break
        }
      }
    }
    const thumbBlob = await canvasToBlob(thumbCanvas, mime, 0.8)
    if (!thumbBlob) throw new Error('No se pudo exportar la miniatura')

    const previewUrl = URL.createObjectURL(imageBlob)
    const thumbDataUrl = miniCanvas.toDataURL(mime, 0.65)

    emit('done', {
      imageBlob,
      thumbBlob,
      previewUrl,
      thumbDataUrl,
      width: mainCanvas.width,
      height: mainCanvas.height,
      ext,
    })
  } catch {
    loadError.value = 'Error al procesar la imagen para envío. Intenta de nuevo.'
  } finally {
    exporting.value = false
  }
}

const cropOverlayStyle = computed(() => {
  const r = cropRect.value
  const d = canvasDims.value
  if (!r || d.w === 0 || d.h === 0) return null
  return {
    left: `${(r.x / d.w) * 100}%`,
    top: `${(r.y / d.h) * 100}%`,
    width: `${(r.w / d.w) * 100}%`,
    height: `${(r.h / d.h) * 100}%`,
  }
})
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-start justify-between gap-3 border-b border-[#c5b59b] pb-2.5">
      <div>
        <p class="font-mono text-[11px] font-semibold tracking-wider text-[#8f2d1f] uppercase">
          Paso 2 de 3 · Privacidad
        </p>
        <h2 class="locuz-serif text-xl font-bold">
          Oculta caras o datos sensibles
        </h2>
        <p class="mt-0.5 text-xs opacity-70">
          Pasa el cursor o dedo sobre la imagen para pixelar. Todo ocurre en tu dispositivo.
        </p>
      </div>
      <button
        type="button"
        class="px-2.5 py-1 text-xs font-semibold uppercase opacity-70 hover:opacity-100"
        @click="emit('cancel')"
      >
        Cancelar
      </button>
    </div>

    <!-- Barra de herramientas -->
    <div class="flex flex-wrap items-center justify-between gap-2 border border-[#c5b59b] bg-[#f2ead8] p-2">
      <div class="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          class="border px-2.5 py-1.5 text-xs font-semibold transition"
          :class="tool === 'pixel' ? 'border-[#8f2d1f] bg-[#8f2d1f] text-[#fbf6ed]' : 'border-[#6e5d4b] bg-[#faf4e8] text-[#261d16] hover:bg-[#ede3cf]'"
          @click="tool = 'pixel'; cropRect = null"
        >
          Pixelar
        </button>
        <button
          type="button"
          class="border px-2.5 py-1.5 text-xs font-semibold transition"
          :class="tool === 'solid' ? 'border-[#8f2d1f] bg-[#8f2d1f] text-[#fbf6ed]' : 'border-[#6e5d4b] bg-[#faf4e8] text-[#261d16] hover:bg-[#ede3cf]'"
          @click="tool = 'solid'; cropRect = null"
        >
          Bloque sólido
        </button>
        <button
          type="button"
          class="border px-2.5 py-1.5 text-xs font-semibold transition"
          :class="tool === 'crop' ? 'border-[#8f2d1f] bg-[#8f2d1f] text-[#fbf6ed]' : 'border-[#6e5d4b] bg-[#faf4e8] text-[#261d16] hover:bg-[#ede3cf]'"
          @click="tool = 'crop'"
        >
          Recortar
        </button>

        <template v-if="tool !== 'crop'">
          <span class="mx-1 h-4 w-px bg-[#b8a58a]" />
          <span class="text-xs opacity-70">Tamaño:</span>
          <button
            v-for="opt in [{ label: 'S', value: 20 }, { label: 'M', value: 36 }, { label: 'L', value: 60 }]"
            :key="opt.label"
            type="button"
            class="border px-2 py-1 text-xs font-semibold transition"
            :class="brushSize === opt.value ? 'border-[#8f2d1f] bg-[#8f2d1f] text-[#fbf6ed]' : 'border-[#6e5d4b] bg-[#faf4e8] text-[#261d16] hover:bg-[#ede3cf]'"
            @click="brushSize = opt.value"
          >
            {{ opt.label }}
          </button>
        </template>
      </div>

      <div class="flex items-center gap-1.5">
        <button
          type="button"
          class="border border-[#6e5d4b] bg-[#faf4e8] px-2.5 py-1.5 text-xs font-semibold hover:bg-[#ede3cf]"
          title="Rotar 90° a la izquierda"
          @click="rotate(-1)"
        >
          ↺ 90°
        </button>
        <button
          type="button"
          class="border border-[#6e5d4b] bg-[#faf4e8] px-2.5 py-1.5 text-xs font-semibold hover:bg-[#ede3cf]"
          title="Rotar 90° a la derecha"
          @click="rotate(1)"
        >
          ↻ 90°
        </button>
        <button
          type="button"
          :disabled="undoCount === 0"
          class="border border-[#6e5d4b] bg-[#faf4e8] px-2.5 py-1.5 text-xs font-semibold hover:bg-[#ede3cf] disabled:cursor-not-allowed disabled:opacity-45"
          @click="undo"
        >
          Deshacer
        </button>
      </div>
    </div>

    <!-- Barra de confirmación de recorte -->
    <div
      v-if="tool === 'crop'"
      class="flex items-center justify-between gap-2 border border-[#a56822] bg-[#f7edd9] px-3 py-2 text-xs text-[#69400e]"
    >
      <span>Arrastra sobre la foto para elegir el área que quieres conservar.</span>
      <div class="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          class="px-2 py-1 font-semibold hover:underline"
          @click="cropRect = null; tool = 'pixel'"
        >
          Cancelar
        </button>
        <button
          type="button"
          :disabled="!cropRect || cropRect.w < 24 || cropRect.h < 24"
          class="border border-[#5f1b12] bg-[#8f2d1f] px-2.5 py-1 font-semibold text-[#fbf6ed] disabled:opacity-45"
          @click="applyCrop"
        >
          Aplicar recorte
        </button>
      </div>
    </div>

    <!-- Área del Canvas -->
    <div class="relative flex min-h-[260px] items-center justify-center overflow-hidden border border-[#6e5d4b] bg-[#ebe2cf] p-2.5">
      <p v-if="loading" class="text-xs italic opacity-70">Cargando imagen…</p>
      <p v-else-if="loadError" class="max-w-sm text-center text-xs text-[#8f2d1f]">{{ loadError }}</p>
      <div v-show="!loading && !loadError" class="relative inline-block max-w-full">
        <canvas
          ref="canvasRef"
          class="block max-h-[380px] max-w-full cursor-crosshair border border-[#c5b59b] shadow-sm"
          style="touch-action: none;"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
        />
        <div
          v-if="tool === 'crop' && cropOverlayStyle && cropRect && cropRect.w > 4"
          class="pointer-events-none absolute border-2 border-dashed border-[#8f2d1f] bg-[#8f2d1f]/15 shadow-[0_0_0_9999px_rgba(24,18,13,0.48)]"
          :style="cropOverlayStyle"
        />
      </div>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
      <p class="text-xs opacity-65">
        Los metadatos EXIF se borran automáticamente y la foto original nunca se sube.
      </p>
      <div class="ml-auto flex items-center gap-2">
        <button
          type="button"
          class="border border-[#6e5d4b] bg-[#f2ead8] px-3.5 py-2 text-xs font-semibold tracking-wider uppercase hover:bg-[#e7dac1]"
          @click="emit('back')"
        >
          ← Ubicación
        </button>
        <button
          type="button"
          :disabled="loading || exporting || Boolean(loadError)"
          class="border border-[#5f1b12] bg-[#8f2d1f] px-4 py-2 text-xs font-semibold tracking-wider text-[#fbf6ed] uppercase hover:bg-[#742216] disabled:opacity-50"
          @click="handleExport"
        >
          {{ exporting ? 'Procesando…' : 'Continuar →' }}
        </button>
      </div>
    </div>
  </div>
</template>
