// 업로드 파일 1차 검증: 크기, 실제 형식(파일 시그니처), 확장자·MIME 위장. 디코딩 후 픽셀 수는 압축 단계에서 확인.
// 같은 함수를 발행 스크립트에서도 사용한다 (Storage 파일 재검증).

export const MAX_SOURCE_BYTES = 15 * 1024 * 1024
export const MAX_PIXELS = 40_000_000

export type Sniffed = 'jpeg' | 'png' | 'webp' | 'heic' | 'gif' | 'svg' | 'unknown'

export function sniffImage(b: Uint8Array): Sniffed {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg'
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return 'png'
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to))
  if (b.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp'
  if (b.length >= 12 && ascii(4, 8) === 'ftyp' && /^(heic|heix|hevc|hevx|mif1|msf1|heim|heis|avif)/.test(ascii(8, 12))) return 'heic'
  if (b.length >= 6 && ascii(0, 6).startsWith('GIF8')) return 'gif'
  const head = ascii(0, Math.min(b.length, 256)).trimStart().toLowerCase()
  if (head.startsWith('<?xml') || head.startsWith('<svg')) return 'svg'
  return 'unknown'
}

const MIME: Record<string, Sniffed> = { 'image/jpeg': 'jpeg', 'image/jpg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' }
const EXT: Record<string, Sniffed> = { jpg: 'jpeg', jpeg: 'jpeg', png: 'png', webp: 'webp' }

export type ValidateResult = { ok: true; format: 'jpeg' | 'png' | 'webp' } | { ok: false; message: string }

export function validateSource(file: { name: string; size: number; type: string }, head: Uint8Array): ValidateResult {
  const sniffed = sniffImage(head)
  if (sniffed === 'heic') {
    return {
      ok: false,
      message:
        '아이폰 사진 형식(HEIC)은 아직 바로 올릴 수 없습니다. 사진 앱에서 사진을 ‘JPEG로 내보내기’ 하거나, 아이폰 설정 → 카메라 → 포맷 → ‘높은 호환성’을 선택한 뒤 다시 찍어 올려 주세요.',
    }
  }
  if (sniffed !== 'jpeg' && sniffed !== 'png' && sniffed !== 'webp') {
    return { ok: false, message: `‘${file.name}’은(는) 올릴 수 없는 파일입니다. JPG, PNG, WebP 사진만 올릴 수 있습니다.` }
  }
  const ext = file.name.toLowerCase().split('.').pop() ?? ''
  const declared = MIME[file.type] ?? EXT[ext]
  if ((file.type && MIME[file.type] && MIME[file.type] !== sniffed) || (EXT[ext] && EXT[ext] !== sniffed) || (!declared && file.type)) {
    return { ok: false, message: `‘${file.name}’의 파일 이름(확장자)과 실제 형식이 다릅니다. 원본 사진 파일을 다시 선택하세요.` }
  }
  if (file.size > MAX_SOURCE_BYTES) {
    return { ok: false, message: `‘${file.name}’이(가) 너무 큽니다 (${(file.size / 1024 / 1024).toFixed(1)}MB). 15MB 이하 사진만 올릴 수 있습니다.` }
  }
  if (file.size === 0) return { ok: false, message: `‘${file.name}’이(가) 비어 있는 파일입니다.` }
  return { ok: true, format: sniffed }
}

export function formatBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)}MB`
  return `${Math.max(1, Math.round(n / 1024))}KB`
}
