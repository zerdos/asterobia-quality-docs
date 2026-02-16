import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
    root: '.',
    server: {
        port: 8081,
    },
    build: {
        rollupOptions: {
            input: {
                main: resolve(__dirname, 'index.html'),
                game: resolve(__dirname, 'game.html'),
            },
        },
    },
    test: {
        include: [
            'src/**/__tests__/**/*.test.{js,ts}',
            'mcp-server/**/__tests__/**/*.test.{js,ts}',
        ],
    },
});
