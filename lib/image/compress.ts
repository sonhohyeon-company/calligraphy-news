// 브라우저 사전 압축 (Worker 또는 메인 스레드에서 같은 코드 실행).
// - EXIF 방향을 반영해 디코딩하고 Canvas 로 다시 그리므로 GPS 등 메타데이터가 공개 파일에서 제거된다.
// - 원본 비율 유지, 업스케일 금지, 가는 획 보존을 위해 절반씩 단계적으로 축소.
// - WebP 인코딩 지원을 실제 결과 MIME 으로 확인하고, 안 되면 JPEG(투명 이미지는 PNG)로 대체.

import { MAX_PIXELS } from './validate'

export type VariantName = 'thumb' | 'body' | 'large'
export type OutFormat = 'webp' | 'jpeg' | 'png'
export const VARIANT_SPECS: { name: VariantName; longSide: number; target: number; label: string }[] = [
  { name: 'thumb', longSide: 480, target: 65 * 1024, label: '목록 썸네일' },
  { name: 'body', longSide: 1280, target: 220 * 1024, label: '기사 본문' },
  { name: 'large', longSide: 1920, target: 450 * 1024, label: '확대 보기' },
]

export type CompressOptions = { qualityFirst: boolean; includeLarge: boolean }
export type CompressedVariant = {
  name: VariantName
  blob: Blob
  width: number
  height: number
  bytes: number
  format: OutFormat
  quality: number
  overTarget: boolean
}
export type CompressResult = { sourceWidth: number; sourceHeight: number; hasAlpha: boolean; variants: CompressedVariant[] }

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement

function makeCanvas(w: number, h: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

function ctx2d(c: AnyCanvas) {
  const ctx = c.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
  if (!ctx) throw new Error('이 기기에서는 사진을 처리할 수 없습니다. 다른 브라우저(크롬·사파리 최신판)로 시도하세요.')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  return ctx
}

async function encode(c: AnyCanvas, type: string, quality?: number): Promise<Blob> {
  if ('convertToBlob' in c) return c.convertToBlob({ type, quality })
  return new Promise((resolve, reject) => (c as HTMLCanvasElement).toBlob((b) => (b ? resolve(b) : reject(new Error('사진 변환에 실패했습니다.'))), type, quality))
}

let webpSupport: boolean | null = null
async function canEncodeWebp(): Promise<boolean> {
  if (webpSupport !== null) return webpSupport
  try {
    const b = await encode(makeCanvas(2, 2), 'image/webp', 0.8)
    webpSupport = b.type === 'image/webp' // Safari 등은 PNG 를 돌려준다
  } catch {
    webpSupport = false
  }
  return webpSupport
}

function hasTransparency(bmp: ImageBitmap): boolean {
  const w = Math.min(64, bmp.width)
  const h = Math.max(1, Math.round((bmp.height / bmp.width) * w))
  const c = makeCanvas(w, h)
  const ctx = ctx2d(c)
  ctx.drawImage(bmp, 0, 0, w, h)
  const data = ctx.getImageData(0, 0, w, h).data
  for (let i = 3; i < data.length; i += 4) if (data[i]! < 250) return true
  return false
}

export function fitSize(w: number, h: number, longSide: number) {
  const scale = Math.min(1, longSide / Math.max(w, h)) // 업스케일 금지
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) }
}

/** 절반씩 단계 축소로 가는 획이 뭉개지지 않게 그린다 */
function drawScaled(bmp: ImageBitmap, width: number, height: number, background: string | null): AnyCanvas {
  let src: CanvasImageSource = bmp
  let sw = bmp.width
  let sh = bmp.height
  while (sw / 2 > width * 1.05) {
    const nw = Math.round(sw / 2)
    const nh = Math.round(sh / 2)
    const step = makeCanvas(nw, nh)
    ctx2d(step).drawImage(src, 0, 0, nw, nh)
    src = step as CanvasImageSource
    sw = nw
    sh = nh
  }
  const out = makeCanvas(width, height)
  const ctx = ctx2d(out)
  if (background) {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, width, height)
  }
  ctx.drawImage(src, 0, 0, width, height)
  return out
}

export async function compressImage(source: Blob, opts: CompressOptions): Promise<CompressResult> {
  const bmp = await createImageBitmap(source, { imageOrientation: 'from-image' })
  try {
    if (bmp.width * bmp.height > MAX_PIXELS) {
      throw new Error(`사진 해상도가 너무 큽니다 (${bmp.width}×${bmp.height}). 4천만 화소 이하로 줄여 주세요.`)
    }
    const hasAlpha = hasTransparency(bmp)
    const format: OutFormat = (await canEncodeWebp()) ? 'webp' : hasAlpha ? 'png' : 'jpeg'
    const mime = `image/${format}`
    const longest = Math.max(bmp.width, bmp.height)
    const variants: CompressedVariant[] = []
    for (const spec of VARIANT_SPECS) {
      if (spec.name === 'large' && (!opts.includeLarge || longest <= 1280 * 1.15)) continue // 본문용과 거의 같으면 만들지 않는다
      const { width, height } = fitSize(bmp.width, bmp.height, spec.longSide)
      const canvas = drawScaled(bmp, width, height, format === 'jpeg' ? '#ffffff' : null)
      const ladder = format === 'png' ? [1] : opts.qualityFirst ? [0.9] : [0.82, 0.78, 0.74]
      let blob: Blob | null = null
      let quality = ladder[0]!
      for (const q of ladder) {
        quality = q
        blob = await encode(canvas, mime, format === 'png' ? undefined : q)
        if (blob.size <= spec.target) break
      }
      variants.push({ name: spec.name, blob: blob!, width, height, bytes: blob!.size, format, quality, overTarget: blob!.size > spec.target })
      canvas.width = 0 // 메모리 해제
      canvas.height = 0
    }
    return { sourceWidth: bmp.width, sourceHeight: bmp.height, hasAlpha, variants }
  } finally {
    bmp.close()
  }
}

export async function sha256Hex(data: Blob | ArrayBuffer): Promise<string> {
  const buf = data instanceof Blob ? await data.arrayBuffer() : data
  const digest = await crypto.subtle.digest('SHA-256', buf)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}
