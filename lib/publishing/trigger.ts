import 'server-only'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

// 발행 작업 실행 요청. 실제 스냅샷·배포·검증은 scripts/publish.ts 가 한다.
// github: 서버 전용 fine-grained token 으로 workflow_dispatch (저장소 1개, Actions: write 권한만)
// local : 개발 전용. 같은 스크립트를 로컬에서 실행 (production 에서는 동작하지 않음)

export type TriggerResult = { ok: boolean; message: string }

export async function triggerPublisher(reason: string): Promise<TriggerResult> {
  const mode = process.env.PUBLISH_MODE
  if (mode === 'github') {
    const repo = process.env.GITHUB_PUBLISH_REPO
    const token = process.env.GITHUB_PUBLISH_TOKEN
    if (!repo || !token || !/^[\w.-]+\/[\w.-]+$/.test(repo)) {
      return { ok: false, message: '발행 연결(GitHub)이 설정되지 않았습니다. 기술 관리자에게 알려 주세요.' }
    }
    try {
      const res = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/publish.yml/dispatches`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'calligraphy-news-publisher',
        },
        body: JSON.stringify({ ref: process.env.GITHUB_PUBLISH_REF || 'main', inputs: { reason: reason.slice(0, 100) } }),
        signal: AbortSignal.timeout(15000),
      })
      if (res.status === 204) return { ok: true, message: '발행 작업을 시작했습니다.' }
      return { ok: false, message: `발행 작업을 시작하지 못했습니다 (GitHub 응답 ${res.status}). 발행 기록에서 다시 시도하세요.` }
    } catch {
      return { ok: false, message: '발행 작업 서버(GitHub)에 연결하지 못했습니다. 발행 기록에서 다시 시도하세요.' }
    }
  }
  if (mode === 'local' && process.env.NODE_ENV !== 'production') {
    const logDir = path.join(/*turbopackIgnore: true*/ process.cwd(), '.publish-log')
    fs.mkdirSync(logDir, { recursive: true })
    const log = fs.openSync(path.join(logDir, 'publish.log'), 'a')
    const child = spawn(path.join(/*turbopackIgnore: true*/ process.cwd(), 'node_modules/.bin/tsx'), ['scripts/publish.ts', '--reason', reason], {
      cwd: process.cwd(),
      detached: true,
      stdio: ['ignore', log, log],
      env: process.env,
    })
    child.unref()
    return { ok: true, message: '로컬 발행 작업을 시작했습니다. (개발 모드)' }
  }
  return { ok: false, message: '발행 방식(PUBLISH_MODE)이 설정되지 않았습니다. 기술 관리자에게 알려 주세요.' }
}
