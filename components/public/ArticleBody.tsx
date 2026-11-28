import { Fragment, type ReactNode } from 'react'
import { sanitizeBody, type BodyNode } from '@/lib/content/body'
import type { PublicImage } from '@/lib/content/schema'
import { ZoomFigure } from './ZoomFigure'

// 구조화 JSON → React. 렌더링 직전에도 화이트리스트 정제를 다시 통과한다 (HTML 문자열 삽입 없음).

function renderText(node: BodyNode, key: number): ReactNode {
  let out: ReactNode = node.text
  for (const m of node.marks ?? []) {
    if (m.type === 'bold') out = <strong>{out}</strong>
    else if (m.type === 'italic') out = <em>{out}</em>
    else if (m.type === 'link') {
      const external = !m.attrs.href.startsWith('/')
      out = (
        <a href={m.attrs.href} {...(external ? { rel: 'noopener noreferrer' } : {})}>
          {out}
        </a>
      )
    }
  }
  return <Fragment key={key}>{out}</Fragment>
}

type Scope = 'col' | 'row'

function renderNodes(nodes: BodyNode[] | undefined, images: Map<string, PublicImage>, scope?: Scope): ReactNode {
  return nodes?.map((n, i) => renderNode(n, i, images, scope))
}

/** scope: 표 머리 줄(thead)의 제목 칸은 열 제목(col), 본문 줄의 제목 칸은 행 제목(row) */
function renderNode(n: BodyNode, key: number, images: Map<string, PublicImage>, scope?: Scope): ReactNode {
  const kids = () => renderNodes(n.content, images, scope)
  switch (n.type) {
    case 'text':
      return renderText(n, key)
    case 'hardBreak':
      return <br key={key} />
    case 'paragraph':
      return <p key={key}>{kids()}</p>
    case 'heading':
      return n.attrs?.level === 3 ? <h3 key={key}>{kids()}</h3> : <h2 key={key}>{kids()}</h2>
    case 'blockquote':
      return <blockquote key={key}>{kids()}</blockquote>
    case 'bulletList':
      return <ul key={key}>{kids()}</ul>
    case 'orderedList':
      return (
        <ol key={key} start={typeof n.attrs?.start === 'number' ? n.attrs.start : undefined}>
          {kids()}
        </ol>
      )
    case 'listItem':
      return <li key={key}>{kids()}</li>
    case 'horizontalRule':
      return <hr key={key} />
    case 'table': {
      const rows = n.content ?? []
      const headRow = rows[0]?.content?.every((c) => c.type === 'tableHeader') ? rows[0] : null
      const bodyRows = headRow ? rows.slice(1) : rows
      return (
        <div key={key} className="table-wrap" role="region" aria-label="표 (좌우로 밀어서 보기)" tabIndex={0}>
          <table>
            {headRow && <thead>{renderNode(headRow, 0, images, 'col')}</thead>}
            <tbody>{renderNodes(bodyRows, images, 'row')}</tbody>
          </table>
        </div>
      )
    }
    case 'tableRow':
      return <tr key={key}>{kids()}</tr>
    case 'tableHeader':
    case 'tableCell': {
      const Tag = n.type === 'tableHeader' ? 'th' : 'td'
      const colSpan = typeof n.attrs?.colspan === 'number' ? n.attrs.colspan : undefined
      const rowSpan = typeof n.attrs?.rowspan === 'number' ? n.attrs.rowspan : undefined
      return (
        <Tag key={key} colSpan={colSpan} rowSpan={rowSpan} scope={Tag === 'th' ? scope : undefined}>
          {/* 셀 안의 문단은 줄 간격만 유지 */}
          {n.content?.map((c, i) => (c.type === 'paragraph' ? <div key={i}>{renderNodes(c.content, images)}</div> : renderNode(c, i, images)))}
        </Tag>
      )
    }
    case 'figure': {
      const img = images.get(String(n.attrs?.mediaId))
      return img ? <ZoomFigure key={key} image={img} /> : null
    }
    default:
      return null
  }
}

export function ArticleBody({ body, photos, skipFigureIds = [], inset }: { body: unknown; photos: PublicImage[]; skipFigureIds?: string[]; inset?: ReactNode }) {
  const doc = sanitizeBody(body)
  // 이미 기사 위에 크게 실은 대표 사진은 본문에서 되풀이하지 않는다
  const images = new Map(photos.filter((p) => !skipFigureIds.includes(p.id)).map((p) => [p.id, p]))
  // 도입 두 문단 뒤에 끼워 넣을 내용(핵심 내용). 문단이 둘보다 적으면 본문 끝에
  let paragraphs = 0
  let at = doc.content.length
  doc.content.forEach((n, i) => {
    if (n.type === 'paragraph' && ++paragraphs === 2 && at === doc.content.length) at = i + 1
  })
  const nodes = doc.content.map((n, i) => renderNode(n, i, images))
  if (inset) nodes.splice(at, 0, <div key="inset">{inset}</div>)
  return <div className="prose-ko">{nodes}</div>
}
