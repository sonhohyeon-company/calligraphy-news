// DB/네트워크 오류 → 편집인이 이해할 수 있는 한국어 안내. 비밀값·내부 메시지는 노출하지 않는다.

export const PAUSED_MESSAGE = '저장소가 일시 중지되었습니다. 복구 후 다시 시도하세요.'

// 화면에서 서버 작업을 부르다 연결이 끊겼을 때 (입력한 내용은 화면에 그대로 둔다)
export const OFFLINE_SAVE = '연결이 끊겨 저장하지 못했습니다. 입력한 내용은 그대로 있으니 잠시 뒤 다시 시도하세요.'
export const OFFLINE_ACTION = '연결이 끊겨 처리하지 못했습니다. 잠시 뒤 다시 시도하세요.'

const CODES: Record<string, string> = {
  FORBIDDEN: '편집 권한이 없습니다. 편집인 계정으로 로그인했는지 확인하세요.',
  NOT_FOUND: '기사를 찾을 수 없습니다. 목록에서 다시 열어 주세요.',
  TRASHED: '휴지통에 있는 기사입니다. 먼저 복원하세요.',
  CONFLICT: '다른 창이나 기기에서 이 기사가 먼저 수정되었습니다.',
  SLUG_LOCKED: '이미 공개된 기사의 주소는 바꿀 수 없습니다.',
  SLUG_TAKEN: '같은 주소(고유 주소)를 쓰는 기사가 이미 있습니다. 다른 주소를 입력하세요.',
  BUSY: '이 기사의 발행 작업이 진행 중입니다. 발행 기록에서 결과를 확인한 뒤 다시 시도하세요.',
  INCOMPLETE: '제목, 본문, 분류, 작성자를 모두 입력해야 발행할 수 있습니다.',
  RIGHTS_UNCONFIRMED: '게재 권한을 확인하지 않은 사진이 있습니다. 사진마다 권리 확인 상태를 선택하세요.',
  NOT_PUBLIC: '공개 중인 기사만 발행 취소할 수 있습니다.',
  PUBLIC_MUST_WITHDRAW: '공개 중인 기사는 먼저 발행 취소(비공개)를 해야 휴지통으로 옮길 수 있습니다.',
  NOT_TRASHED: '휴지통에 있는 기사만 영구 삭제할 수 있습니다.',
  CONFIRM_MISMATCH: '확인용으로 입력한 주소가 기사 주소와 다릅니다.',
  MEDIA_IN_USE: '기사에서 사용 중인 사진은 삭제할 수 없습니다.',
  REVISION_FROZEN: '이미 발행된 내용은 수정할 수 없습니다. 페이지를 새로 고친 뒤 다시 저장하세요.',
  BAD_TARGET: '잘못된 요청입니다.',
  STALE_REVISION: '실패한 뒤 기사가 더 수정되어 옛 내용을 다시 내보내지 않습니다. 편집 화면에서 ‘발행’을 다시 눌러 주세요.',
}

export type ActionError = { ok: false; code: string; message: string; detail?: string }

export function toActionError(err: unknown): ActionError {
  const raw = err as { message?: string; code?: string; status?: number } | null
  const msg = raw?.message ?? String(err)
  if (/fetch failed|ECONNREFUSED|ENOTFOUND|network|Failed to fetch|timed out|5\d\d|paused|Service Unavailable/i.test(msg) || (raw?.status ?? 0) >= 500) {
    return { ok: false, code: 'UNAVAILABLE', message: PAUSED_MESSAGE }
  }
  const m = msg.match(/^([A-Z_]+)(?::(\S+))?/)
  const known = m?.[1] ? CODES[m[1]] : undefined
  if (m?.[1] && known) return { ok: false, code: m[1], message: known, detail: m[2] }
  if (raw?.code === '23505') return { ok: false, code: 'DUPLICATE', message: '같은 값이 이미 있습니다. 다른 값을 입력하세요.' }
  if (raw?.code === '23503') return { ok: false, code: 'IN_USE', message: '다른 곳에서 사용 중이라 바꾸거나 지울 수 없습니다.' }
  if (raw?.code === '42501') return { ok: false, code: 'FORBIDDEN', message: CODES.FORBIDDEN! }
  return { ok: false, code: 'UNKNOWN', message: '처리하지 못했습니다. 잠시 후 다시 시도하세요. 계속되면 기술 관리자에게 알려 주세요.' }
}
