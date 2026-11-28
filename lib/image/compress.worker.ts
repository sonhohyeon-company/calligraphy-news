/// <reference lib="webworker" />
import { compressImage, type CompressOptions } from './compress'

// 큰 사진 처리 중에도 화면이 멈추지 않도록 별도 스레드에서 압축한다.
self.onmessage = async (e: MessageEvent<{ file: Blob; opts: CompressOptions }>) => {
  try {
    const result = await compressImage(e.data.file, e.data.opts)
    self.postMessage({ ok: true, result })
  } catch (err) {
    self.postMessage({ ok: false, message: err instanceof Error ? err.message : '사진을 처리하지 못했습니다.' })
  }
}
