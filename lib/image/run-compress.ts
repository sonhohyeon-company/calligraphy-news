'use client'

import { compressImage, type CompressOptions, type CompressResult } from './compress'

// Worker(OffscreenCanvas) 를 우선 사용하고, 지원하지 않는 기기에서는 메인 스레드로 처리한다.
// 한 번에 한 장씩 처리해 메모리 사용을 제한한다.

let chain: Promise<unknown> = Promise.resolve()

function viaWorker(file: Blob, opts: CompressOptions): Promise<CompressResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./compress.worker.ts', import.meta.url), { type: 'module' })
    const done = () => worker.terminate()
    worker.onmessage = (e: MessageEvent<{ ok: boolean; result?: CompressResult; message?: string }>) => {
      done()
      if (e.data.ok && e.data.result) resolve(e.data.result)
      else reject(new Error(e.data.message ?? '사진을 처리하지 못했습니다.'))
    }
    worker.onerror = () => {
      done()
      reject(new Error('worker-failed'))
    }
    worker.postMessage({ file, opts })
  })
}

export function runCompress(file: Blob, opts: CompressOptions): Promise<CompressResult> {
  const job = chain.then(async () => {
    if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined') {
      try {
        return await viaWorker(file, opts)
      } catch (e) {
        if ((e as Error).message !== 'worker-failed') throw e
      }
    }
    return compressImage(file, opts)
  })
  chain = job.catch(() => undefined)
  return job
}
