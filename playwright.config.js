import { defineConfig } from '@playwright/test';

export default defineConfig({
    testDir: './tests/smoke',
    timeout: 30_000,
    retries: 0,
    use: {
        baseURL: 'http://localhost:8081',
        headless: true,
    },
    webServer: {
        command: 'npx http-server . -c-1 -p 8081',
        port: 8081,
        reuseExistingServer: true,
        timeout: 10_000,
    },
});
