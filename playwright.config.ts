import { defineConfig, devices } from '@playwright/test'

// public: 샘플 콘텐츠 정적 빌드(next start)로 독자 화면 검수
// admin : 로컬 Supabase + 개발 서버(PUBLISH_MODE=local)로 편집국 전체 흐름 검수
const PUBLIC_URL = process.env.PUBLIC_BASE_URL ?? 'http://localhost:3400'
const ADMIN_URL = process.env.ADMIN_BASE_URL ?? 'http://localhost:3300'

export default defineConfig({
  testDir: 'tests/e2e',
  globalTeardown: './tests/cleanup.ts',
  timeout: 180_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { locale: 'ko-KR', timezoneId: 'Asia/Seoul', trace: 'retain-on-failure' },
  projects: [
    { name: 'public', testMatch: /public\..*\.spec\.ts/, use: { ...devices['Desktop Chrome'], baseURL: PUBLIC_URL } },
    { name: 'admin', testMatch: /admin\..*\.spec\.ts/, use: { ...devices['Desktop Chrome'], baseURL: ADMIN_URL } },
  ],
  webServer: [
    { command: 'npm run build:sample && npx next start -p 3400', url: `${PUBLIC_URL}/`, reuseExistingServer: true, timeout: 600_000 },
    { command: 'npx next dev -p 3300', url: `${ADMIN_URL}/admin/login`, reuseExistingServer: true, timeout: 180_000 },
  ],
})
