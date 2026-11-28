import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { bodyToText, safeHref, sanitizeBody } from '@/lib/content/body'
import { ArticleBody } from '@/components/public/ArticleBody'

// T08: 위험한 HTML·링크 차단
describe('본문 정제', () => {
  const evil = {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1, onclick: 'x()' }, content: [{ type: 'text', text: '큰 제목' }] },
      { type: 'paragraph', content: [{ type: 'text', text: '클릭', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] }] },
      { type: 'paragraph', content: [{ type: 'text', text: '안전', marks: [{ type: 'link', attrs: { href: 'https://example.com/a?b=1' } }, { type: 'bold' }, { type: 'textStyle', attrs: { color: 'red' } }] }] },
      { type: 'iframe', attrs: { src: 'https://evil' } },
      { type: 'script', content: [{ type: 'text', text: 'alert(1)' }] },
      { type: 'figure', attrs: { mediaId: '"><img src=x onerror=alert(1)>' } },
      { type: 'paragraph', attrs: { style: 'color:red' }, content: [{ type: 'text', text: '<img src=x onerror=alert(1)>' }] },
    ],
  }
  const doc = sanitizeBody(evil)

  it('본문 H1 은 H2 로 낮추고 이벤트 속성은 버린다', () => {
    expect(doc.content[0]).toEqual({ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '큰 제목' }] })
  })
  it('javascript: 링크는 제거하고 글자만 남긴다', () => {
    expect(doc.content[1]).toEqual({ type: 'paragraph', content: [{ type: 'text', text: '클릭' }] })
  })
  it('허용된 마크만 남긴다', () => {
    expect(doc.content[2]!.content![0]!.marks).toEqual([{ type: 'link', attrs: { href: 'https://example.com/a?b=1' } }, { type: 'bold' }])
  })
  it('iframe·잘못된 사진 id 는 버린다', () => {
    expect(JSON.stringify(doc)).not.toContain('iframe')
    expect(JSON.stringify(doc)).not.toContain('mediaId')
    expect(doc.content.some((n) => n.type === 'figure')).toBe(false)
  })
  it('렌더링 결과에 스크립트·이벤트 속성이 없다 (텍스트는 이스케이프)', () => {
    const html = renderToStaticMarkup(createElement(ArticleBody, { body: evil, photos: [] }))
    expect(html).not.toMatch(/<script|<iframe|javascript:|<[^>]*\son\w+=|<[^>]*style=/i)
    expect(html).not.toContain('alert(1)</p>') // script 내용도 버림
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(html).toContain('<h2>큰 제목</h2>')
    expect(html).toContain('rel="noopener noreferrer"')
  })
  it('safeHref', () => {
    expect(safeHref('JaVaScRiPt:alert(1)')).toBeNull()
    expect(safeHref('data:text/html;base64,xx')).toBeNull()
    expect(safeHref('//evil.com')).toBeNull()
    expect(safeHref('/\\evil.com')).toBeNull() // 브라우저가 https://evil.com 으로 해석
    expect(safeHref('/articles/a')).toBe('/articles/a')
    expect(safeHref('/articles/abc')).toBe('/articles/abc')
    expect(safeHref('mailto:news@example.com')).toBe('mailto:news@example.com')
  })
  it('평문 추출', () => {
    expect(bodyToText(doc)).toContain('큰 제목\n클릭')
  })
})
