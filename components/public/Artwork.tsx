import { Fragment } from 'react'
import type { PublicImage } from '@/lib/content/schema'

// 시그니처 ‘작품과 석문 한 쌍’ (design-spec-v3 5절).
// 작품은 자르지 않고 매트(CSS 배경)에 온전히 싣고, 곁에 석문(글씨 내용을 활자로 풀어 쓴 글)과 확인된 작품 정보를 둔다.
// 인물·행사 사진에는 쓰지 않는다: 작품명이나 석문이 적힌 사진만 작품으로 본다.

export const isArtwork = (img: PublicImage) => Boolean(img.artworkTitle || img.transcription)
const isShort = (t: string) => t.length <= 4 && !t.includes('\n')

/** 작품 정보: 석문 → 작품명·작가·서체·재료·크기 (비어 있는 줄은 생략) */
export function ArtworkInfo({ image }: { image: PublicImage }) {
  const t = image.transcription.trim()
  const rows = [
    ['작품명', image.artworkTitle],
    ['작가', image.artist],
    ['서체', image.scriptStyle],
    ['재료·크기', image.materials],
  ].filter(([, v]) => v)
  return (
    <div>
      {t && (
        <>
          <p className="text-[1rem] font-semibold text-accent">석문</p>
          <p className={isShort(t) ? 'mt-1 text-[2.625rem] font-semibold leading-tight' : 'mt-1 whitespace-pre-line text-[1.25rem] leading-[1.75]'}>{t}</p>
        </>
      )}
      {rows.length > 0 && (
        <dl className="mt-4 grid grid-cols-[6.5rem_minmax(0,1fr)] gap-y-1.5 text-[1.0625rem] leading-relaxed">
          {rows.map(([k, v]) => (
            <Fragment key={k}>
              <dt className="text-muted">{k}</dt>
              <dd>{v}</dd>
            </Fragment>
          ))}
        </dl>
      )}
    </div>
  )
}
