'use client'

import { useRef, useState } from 'react'
import type { PublicImage } from '@/lib/content/schema'
import { ArtworkInfo, isArtwork } from './Artwork'

// 작품 사진: 원래 비율 유지. 누르면 확대 대화상자(ESC·닫기 버튼·포커스 복귀).
// 확대용 고해상도 파일은 누를 때만 불러온다. JS가 없으면 링크로 확대 이미지를 연다.

export function ZoomFigure({ image, priority = false, sizes = '(max-width: 48rem) 100vw, 47.5rem', maxHeight = 'max-h-[min(78svh,46rem)]' }: { image: PublicImage; priority?: boolean; sizes?: string; maxHeight?: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const triggerRef = useRef<HTMLAnchorElement>(null)
  const [open, setOpen] = useState(false)
  const [big, setBig] = useState(false)
  const zoom = image.large ?? image.body
  const srcSet = `${image.thumb.src} ${image.thumb.width}w, ${image.body.src} ${image.body.width}w`

  const show = (e: React.MouseEvent) => {
    if (!dialogRef.current?.showModal) return // 구형 브라우저: 링크로 이동
    e.preventDefault()
    setOpen(true)
    dialogRef.current.showModal()
  }
  const close = () => {
    dialogRef.current?.close()
  }

  const core = (t: string) => t.replace(/\(.*?\)|제공|누리집|\s/g, '')
  const sameOrg = Boolean(image.credit && image.source && (core(image.source).includes(core(image.credit)) || core(image.credit).includes(core(image.source))))
  // 촬영·제공처와 출처가 같으면 출처 한 번만
  const photoCredit = [image.credit && !sameOrg && `사진 ${image.credit}`, image.source && `출처 ${image.source}`]
  const credit = [image.artworkTitle && `「${image.artworkTitle}」`, image.artist, ...photoCredit].filter(Boolean).join(', ')

  const dialog = (
      <dialog
      ref={dialogRef}
      onClose={() => {
        setOpen(false)
        setBig(false)
        triggerRef.current?.focus()
      }}
      // 사진 바깥 빈 곳(data-backdrop)을 누르면 닫는다. 사진·단추·석문을 누를 때는 그대로
      onClick={(e) => (e.target === dialogRef.current || (e.target as HTMLElement).hasAttribute('data-backdrop')) && close()}
      aria-label={isArtwork(image) ? '원본 크게 보기' : '사진 크게 보기'}
      className="m-auto max-h-none max-w-none bg-transparent p-0"
    >
      <div data-backdrop className="flex h-dvh w-dvw flex-col gap-3 p-3">
        <div data-backdrop className="flex justify-end gap-2">
          <button type="button" onClick={() => setBig((v) => !v)} className="btn" aria-pressed={big}>
            {big ? '화면에 맞추기' : '원래 크기로 보기'}
          </button>
          <button type="button" onClick={close} className="btn" autoFocus>
            닫기 (ESC)
          </button>
        </div>
        {/* 원래 크기(확대 파일의 실제 너비, width 속성)일 때는 손가락·스크롤로 옮겨 가며 획과 낙관을 본다 */}
        <div data-backdrop className={`min-h-0 flex-1 ${big ? 'overflow-auto' : 'flex items-center justify-center'}`}>
          {open && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={zoom.src} width={zoom.width} height={zoom.height} alt={image.alt} className={big ? 'h-auto max-w-none' : 'max-h-full w-auto max-w-full object-contain'} />
          )}
        </div>
        {/* 크게 본 붓글씨를 활자와 맞춰 볼 수 있게 석문도 함께 (길면 이 칸 안에서 내려 읽는다) */}
        {image.transcription.trim() && (
          <div className="mx-auto max-h-[30dvh] w-full max-w-3xl shrink-0 overflow-y-auto text-white">
            <p className="font-bold text-on-dark-muted">석문</p>
            <p className="whitespace-pre-line text-xl leading-8">{image.transcription.trim()}</p>
          </div>
        )}
        {image.caption && <p className="max-w-3xl text-center text-white">{image.caption}</p>}
      </div>
    </dialog>
  )

  // 작품: 매트 안에 원본 비율 그대로 크게 → 석문·작품 정보 → ‘원본 보기’ (design-spec-v3 5절)
  if (isArtwork(image)) {
    const tallArt = image.body.height > image.body.width
    return (
      <figure className="my-8">
        <div onClick={show} className={`mat flex cursor-zoom-in items-center justify-center ${tallArt ? 'h-[28.75rem] px-5 py-6 lg:h-[min(75svh,45rem)] lg:p-8' : 'p-5 lg:p-8'}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- 사전 압축된 정적 파생 이미지 */}
          <img
            src={image.body.src}
            srcSet={srcSet}
            sizes={sizes}
            width={image.body.width}
            height={image.body.height}
            alt={image.alt}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : undefined}
            decoding="async"
            className={tallArt ? 'h-full w-auto max-w-full object-contain' : 'h-auto w-full'}
          />
        </div>
        <figcaption className="mt-6">
          <ArtworkInfo image={image} />
          {(image.caption || photoCredit.some(Boolean)) && (
            <p className="mt-3 text-[1rem] leading-relaxed text-muted">
              {image.caption && <span>{image.caption} </span>}
              {photoCredit.filter(Boolean).join(', ')}
            </p>
          )}
          <a ref={triggerRef} href={zoom.src} onClick={show} className="btn no-print mt-5" aria-label={`원본 보기: ${image.artworkTitle || image.alt || '작품'}`}>
            원본 보기
          </a>
        </figcaption>
        {dialog}
      </figure>
    )
  }

  return (
    <figure className="my-8">
      <a ref={triggerRef} href={zoom.src} onClick={show} className="mat flex justify-center" aria-label={`사진 크게 보기: ${image.alt || image.caption || '기사 사진'}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- 사전 압축된 정적 파생 이미지를 그대로 사용 (런타임 변환 없음) */}
        <img
          src={image.body.src}
          srcSet={srcSet}
          sizes={sizes}
          width={image.body.width}
          height={image.body.height}
          alt={image.alt}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          decoding="async"
          className={`artwork-img ${maxHeight}`}
        />
      </a>
      <figcaption className="mt-2 flex items-start justify-between gap-4 text-[1rem] leading-relaxed">
        <span>
          {image.caption && <span>{image.caption} </span>}
          {credit && <span className="text-muted">{credit}</span>}
        </span>
        <a href={zoom.src} onClick={show} className="no-print -mt-2.5 inline-flex min-h-11 flex-none items-center text-muted underline underline-offset-4 hover:text-ink" aria-hidden="true" tabIndex={-1}>
          크게 보기
        </a>
      </figcaption>
      {dialog}
    </figure>
  )
}
