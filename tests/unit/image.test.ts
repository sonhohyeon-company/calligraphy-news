import { describe, expect, it } from 'vitest'
import { sniffImage, validateSource } from '@/lib/image/validate'
import { fitSize } from '@/lib/image/compress'

// T06: 형식·위장·크기
const bytes = (...b: number[]) => new Uint8Array(b)
const ascii = (s: string) => new TextEncoder().encode(s)
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0)
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
const WEBP = ascii('RIFF\0\0\0\0WEBPVP8 ')
const HEIC = ascii('\0\0\0\x18ftypheic\0\0\0\0')

describe('사진 파일 확인', () => {
  it('실제 형식 판별', () => {
    expect(sniffImage(JPEG)).toBe('jpeg')
    expect(sniffImage(PNG)).toBe('png')
    expect(sniffImage(WEBP)).toBe('webp')
    expect(sniffImage(HEIC)).toBe('heic')
    expect(sniffImage(ascii('<svg xmlns="'))).toBe('svg')
    expect(sniffImage(ascii('MZ\x90\0'))).toBe('unknown')
  })
  it('확장자 위장(SVG·실행파일) 거부', () => {
    expect(validateSource({ name: 'a.jpg', size: 100, type: 'image/jpeg' }, ascii('<svg>')).ok).toBe(false)
    expect(validateSource({ name: 'a.jpg', size: 100, type: 'image/jpeg' }, ascii('MZ')).ok).toBe(false)
    expect(validateSource({ name: 'a.png', size: 100, type: 'image/png' }, JPEG).ok).toBe(false)
  })
  it('HEIC 는 변환 안내', () => {
    const r = validateSource({ name: 'IMG.HEIC', size: 100, type: 'image/heic' }, HEIC)
    expect(r.ok).toBe(false)
    expect(!r.ok && r.message).toContain('JPEG로 내보내기')
  })
  it('15MB 초과·빈 파일 거부, 정상 통과', () => {
    expect(validateSource({ name: 'a.jpg', size: 15 * 1024 * 1024 + 1, type: 'image/jpeg' }, JPEG).ok).toBe(false)
    expect(validateSource({ name: 'a.jpg', size: 0, type: 'image/jpeg' }, JPEG).ok).toBe(false)
    expect(validateSource({ name: 'a.JPG', size: 5000, type: 'image/jpeg' }, JPEG)).toEqual({ ok: true, format: 'jpeg' })
  })
  it('비율 유지·업스케일 금지', () => {
    expect(fitSize(4000, 6000, 1280)).toEqual({ width: 853, height: 1280 })
    expect(fitSize(800, 600, 1280)).toEqual({ width: 800, height: 600 })
  })
})
