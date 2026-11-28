import 'suneditor/dist/css/suneditor.min.css'
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { generateHTML, generateJSON, Node, type Extensions } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { TableKit } from '@tiptap/extension-table'
import type SunEditorCore from 'suneditor/src/lib/core'
import { safeHref } from '@/lib/content/body'

// 기사 본문 편집기: SunEditor 2 (MIT, 무료). 화면은 SunEditor, 저장 형식은 예전과 같은 구조화 JSON(Tiptap 스키마)이다.
// 불러올 때 JSON → HTML, 고칠 때마다 HTML → JSON 으로 바꾸고, 공개 렌더링 전에 서버에서 다시 정제된다.
// 허용: 문단, 소제목(H2/H3), 굵게, 기울임, 인용, 목록, 링크, 표, 사진, 구분선 (글꼴·색·크기는 신문 서식이라 넣지 않는다)

// 사진: 본문에는 <img data-media-id> 로만 남는다. 주소(src)는 화면용 서명 주소라 저장하지 않는다
const Figure = Node.create({
  name: 'figure',
  group: 'block',
  atom: true,
  addAttributes() {
    return { mediaId: { default: null } }
  },
  parseHTML() {
    const inner = (el: HTMLElement) => {
      const id = el.querySelector('img[data-media-id]')?.getAttribute('data-media-id')
      return id ? { mediaId: id } : false
    }
    return [
      { tag: 'div.se-component', getAttrs: (el) => inner(el as HTMLElement) },
      { tag: 'figure', getAttrs: (el) => (el as HTMLElement).getAttribute('data-media-id') ? { mediaId: (el as HTMLElement).getAttribute('data-media-id') } : inner(el as HTMLElement) },
      { tag: 'img[data-media-id]', getAttrs: (el) => ({ mediaId: (el as HTMLElement).getAttribute('data-media-id') }) },
    ]
  },
  renderHTML({ HTMLAttributes }) {
    return ['img', { 'data-media-id': HTMLAttributes.mediaId, alt: '' }]
  },
})

const SCHEMA: Extensions = [
  StarterKit.configure({
    heading: { levels: [2, 3] },
    code: false,
    codeBlock: false,
    strike: false,
    underline: false,
    link: { openOnClick: false, autolink: false, protocols: ['http', 'https', 'mailto'], isAllowedUri: (url) => Boolean(safeHref(url)) },
  }),
  TableKit.configure({ table: { resizable: false } }),
  Figure,
]
const EMPTY = { type: 'doc', content: [] }
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
const figureHtml = (id: string, src = '') => `<div class="se-component se-image-container __se__float-none"><figure><img src="${esc(src)}" data-media-id="${esc(id)}" alt=""></figure></div>`
const toHtml = (json: unknown, urls: Record<string, string | undefined>) => {
  let html = ''
  try {
    html = generateHTML((json as Parameters<typeof generateHTML>[0]) ?? EMPTY, SCHEMA)
  } catch {
    html = ''
  }
  return html.replace(/<img data-media-id="([^"]+)" alt="">/g, (_, id: string) => figureHtml(id, urls[id]))
}
// SunEditor 가 서식을 바꿀 때 넣는 보이지 않는 글자(U+200B)·줄 끝 <br>·빈 줄은 저장하지 않는다 (검색·독자 화면에 섞이지 않게)
const toJson = (html: string) => {
  const doc = generateJSON(html.replace(/\u200B/g, '').replace(/<br\s*\/?>(\s*<\/(p|h2|h3|li|div|th|td|blockquote)>)/gi, '$1'), SCHEMA) as { content?: { type: string; content?: unknown[] }[] }
  const blank = (n: { content?: unknown[] }) => !JSON.stringify(n.content ?? []).includes('"text"')
  doc.content = (doc.content ?? [])
    .map((n) => (/^(bullet|ordered)List$/.test(n.type) ? { ...n, content: (n.content as { content?: unknown[] }[]).filter((li) => !blank(li)) } : n))
    .filter((n) => (n.type !== 'paragraph' && !/List$/.test(n.type)) || n.content?.length)
  return doc
}
// 한글·워드에서 붙여넣은 글꼴·색·크기와 바깥 그림은 버린다 (사진은 ‘사진’ 단추로만 넣는다)
const cleanPaste = (html: string) =>
  html
    .replace(/<img(?![^>]*data-media-id)[^>]*>/gi, '')
    .replace(/\sstyle="[^"]*"/gi, '')
    .replace(/<\/?(font|span|o:p)[^>]*>/gi, '')

const ICON_PHOTO = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4M15 9h.01"/></svg>'
const ICON_LIB = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h14v12H3zM7 3h14v12M3 15l4-4 3 3 2-2 5 5"/></svg>'

export type RichEditorHandle = { insertFigure: (mediaId: string) => void }

type Props = {
  initial: unknown
  onChange: (json: unknown) => void
  photoUrls: Record<string, string | undefined>
  onPhoto: () => void
  onLibrary: () => void
  onPasteImages: (files: File[]) => void
  allowedFigureIds: string[]
  ref?: Ref<RichEditorHandle>
}

export function RichEditor({ initial, onChange, photoUrls, onPhoto, onLibrary, onPasteImages, allowedFigureIds, ref }: Props) {
  const areaRef = useRef<HTMLTextAreaElement>(null)
  const edRef = useRef<SunEditorCore | null>(null)
  const [ready, setReady] = useState(false)
  // SunEditor 는 한 번만 만든다. 바뀌는 값은 ref 로 넘긴다
  const live = useRef({ onChange, onPhoto, onLibrary, onPasteImages, photoUrls, last: '' })
  useEffect(() => {
    live.current = { ...live.current, onChange, onPhoto, onLibrary, onPasteImages, photoUrls }
  })

  const emit = () => {
    const ed = edRef.current
    if (!ed) return
    // 표·사진·구분선이 맨 끝이면 그 아래에 이어 쓸 빈 줄을 둔다 (빈 줄은 저장하지 않는다)
    const box = ed.core.context.element.wysiwyg
    if (/^(TABLE|HR)$/.test(box.lastElementChild?.tagName ?? '') || box.lastElementChild?.classList.contains('se-component')) box.insertAdjacentHTML('beforeend', '<p><br></p>')
    const json = toJson(ed.getContents(true))
    const key = JSON.stringify(json)
    if (key === live.current.last) return
    live.current.last = key
    live.current.onChange(json)
  }

  useEffect(() => {
    let dead = false
    let ed: SunEditorCore | null = null
    void (async () => {
      const [{ default: suneditor }, plugins, { default: ko }] = await Promise.all([import('suneditor'), import('suneditor/src/plugins'), import('suneditor/src/lang/ko')])
      const area = areaRef.current
      if (dead || !area) return
      const command = (name: string, title: string, html: string, run: () => void) => ({
        name,
        display: 'command',
        title,
        buttonClass: `se-btn-text se-btn-${name}`,
        innerHTML: html,
        add() {},
        active() {
          return false
        },
        action: run,
      })
      area.value = toHtml(initial, live.current.photoUrls)
      live.current.last = JSON.stringify(toJson(area.value))
      ed = suneditor.create(area, {
        lang: ko,
        plugins: {
          blockquote: plugins.default.blockquote,
          formatBlock: plugins.default.formatBlock,
          list: plugins.default.list,
          link: plugins.default.link,
          table: plugins.default.table,
          horizontalRule: plugins.default.horizontalRule,
          image: plugins.default.image,
          photo: command('photo', '사진 올리기', `${ICON_PHOTO}<span>사진</span>`, () => live.current.onPhoto()),
          photoLibrary: command('photoLibrary', '올린 사진에서 고르기', `${ICON_LIB}<span>보관함</span>`, () => live.current.onLibrary()),
        } as never,
        buttonList: [['undo', 'redo'], ['formatBlock'], ['bold', 'italic', 'removeFormat'], ['blockquote', 'list'], ['link', 'table', 'horizontalRule'], ['photo', 'photoLibrary'], ['fullScreen']] as never,
        formats: [
          { tag: 'p', name: '본문', command: 'replace', class: '' },
          { tag: 'h2', name: '소제목', command: 'replace', class: '' },
          { tag: 'h3', name: '작은 소제목', command: 'replace', class: '' },
        ] as never,
        attributesWhitelist: { img: 'data-media-id' },
        width: '100%',
        minHeight: '420px',
        height: 'auto',
        stickyToolbar: 60,
        resizingBar: false,
        imageResizing: false,
        imageFileInput: false,
        imageUrlInput: false,
        linkTargetNewWindow: false,
        placeholder: '여기에 본문을 쓰세요. 사진은 위 ‘사진’ 단추를 누르거나 이 칸에 끌어다 놓으면 들어갑니다.',
      })
      const box = ed.core.context.element.wysiwyg
      box.setAttribute('role', 'textbox')
      box.setAttribute('aria-multiline', 'true')
      box.setAttribute('aria-label', '기사 본문')
      ed.onChange = emit
      ed.onInput = emit
      ed.onPaste = (_e, cleanData) => cleanPaste(cleanData)
      // 붙여넣거나 끌어다 놓은 사진은 승인된 압축·업로드 과정(MediaUploader)을 거친다
      ed.onImageUploadBefore = (files) => {
        live.current.onPasteImages(Array.from(files as File[]))
        return false
      }
      edRef.current = ed
      setReady(true)
    })()
    return () => {
      dead = true
      ed?.destroy()
      edRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 편집기는 처음 한 번만 만든다
  }, [])

  // 서명 주소가 늦게 오면 본문 사진의 화면용 주소만 채운다 (저장 내용은 그대로)
  useEffect(() => {
    const box = edRef.current?.core.context.element.wysiwyg
    box?.querySelectorAll<HTMLImageElement>('img[data-media-id]').forEach((img) => {
      const url = photoUrls[img.dataset.mediaId ?? '']
      if (url && img.getAttribute('src') !== url) img.setAttribute('src', url)
    })
  }, [photoUrls, ready])

  // 사진 목록에서 뺀 사진은 본문에서도 지운다
  const allowedKey = allowedFigureIds.join('|')
  useEffect(() => {
    const box = edRef.current?.core.context.element.wysiwyg
    if (!box) return
    const allowed = new Set(allowedKey ? allowedKey.split('|') : [])
    let removed = false
    box.querySelectorAll<HTMLImageElement>('img[data-media-id]').forEach((img) => {
      if (allowed.has(img.dataset.mediaId ?? '')) return
      ;(img.closest('.se-component') ?? img).remove()
      removed = true
    })
    if (removed) emit()
     
  }, [allowedKey, ready])

  // 사진을 커서 자리에 넣는다 (사진을 올리거나 보관함에서 고른 직후)
  useImperativeHandle(ref, () => ({
    insertFigure: (mediaId) => {
      const ed = edRef.current
      if (!ed) return
      const core = ed.core
      const box = core.context.element.wysiwyg
      const tpl = document.createElement('div')
      tpl.innerHTML = figureHtml(mediaId, live.current.photoUrls[mediaId])
      const comp = tpl.firstElementChild!
      // 커서가 있던 줄이 비어 있으면 그 자리를 사진으로 바꾼다 (빈 줄이 남지 않게)
      const sel = core.getSelectionNode()
      const line = (sel?.nodeType === 1 ? (sel as Element) : sel?.parentElement)?.closest('p,h2,h3')
      const empty = line && box.contains(line) && !line.textContent?.replace(/\u200B/g, '').trim()
      core.insertComponent(comp, false, false, true)
      if (empty && line.isConnected && box.childElementCount > 1) line.remove()
      // 사진 다음 줄에서 바로 이어 쓰게 커서를 옮긴다
      let after = comp.nextElementSibling
      if (!after || !/^(P|H2|H3)$/.test(after.tagName)) {
        after = document.createElement('p')
        after.innerHTML = '<br>'
        comp.after(after)
      }
      core.setRange(after, 0, after, 0)
      emit()
    },
  }), [])

  return (
    <div className="article-editor">
      {!ready && <p className="py-5 text-muted">편집기를 준비하고 있습니다…</p>}
      <textarea ref={areaRef} hidden readOnly aria-hidden="true" />
    </div>
  )
}
