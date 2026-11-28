import { defineConfig } from 'vitest/config'
import path from 'node:path'

export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname) } },
  // 통합 시험은 같은 로컬 DB·발행 잠금·release.json 을 쓰므로 파일 단위로 차례로 실행한다
  test: { include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'], environment: 'node', testTimeout: 20000, fileParallelism: false, globalSetup: ['tests/vitest-teardown.ts'] },
})
