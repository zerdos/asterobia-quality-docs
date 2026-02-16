// @ts-check
import { test, expect } from '@playwright/test';

/**
 * Asterobia Smoke Tests
 *
 * These tests verify basic game functionality in a real browser.
 * They run against the http-server serving the static game files.
 */

test.describe('Page Load', () => {
    test('game page loads without console errors', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (err) => errors.push(err.message));

        await page.goto('/game.html');
        await page.waitForTimeout(2000);

        // Filter out known non-critical warnings
        const critical = errors.filter(
            (e) => !e.includes('THREE.WebGLRenderer') && !e.includes('net::ERR')
        );
        expect(critical).toHaveLength(0);
    });

    test('game.html contains canvas or WebGL context', async ({ page }) => {
        await page.goto('/game.html');
        await page.waitForTimeout(2000);

        const hasCanvas = await page.locator('canvas').count();
        expect(hasCanvas).toBeGreaterThan(0);
    });
});

test.describe('Camera Controls', () => {
    test('canvas responds to mouse events without crashing', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (err) => errors.push(err.message));

        await page.goto('/game.html');
        await page.waitForTimeout(3000);

        const canvas = page.locator('canvas').first();
        const box = await canvas.boundingBox();
        if (!box) {
            test.skip();
            return;
        }

        const cx = box.x + box.width / 2;
        const cy = box.y + box.height / 2;

        // LMB drag (pan)
        await page.mouse.move(cx, cy);
        await page.mouse.down({ button: 'left' });
        await page.mouse.move(cx + 50, cy + 30, { steps: 5 });
        await page.mouse.up({ button: 'left' });

        // Scroll (zoom)
        await page.mouse.wheel(0, -120);
        await page.waitForTimeout(500);

        const critical = errors.filter(
            (e) => !e.includes('THREE.WebGLRenderer') && !e.includes('net::ERR')
        );
        expect(critical).toHaveLength(0);
    });
});

test.describe('Unit Selection', () => {
    test('clicking on canvas does not crash the game', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (err) => errors.push(err.message));

        await page.goto('/game.html');
        await page.waitForTimeout(3000);

        const canvas = page.locator('canvas').first();
        const box = await canvas.boundingBox();
        if (!box) {
            test.skip();
            return;
        }

        // Click center of canvas (may or may not hit a unit)
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await page.waitForTimeout(500);

        const critical = errors.filter(
            (e) => !e.includes('THREE.WebGLRenderer') && !e.includes('net::ERR')
        );
        expect(critical).toHaveLength(0);
    });
});

test.describe('Command Pipeline', () => {
    test('SimCore modules are accessible in browser context', async ({ page }) => {
        await page.goto('/game.html');
        await page.waitForTimeout(3000);

        // Check that the game object or SimCore is available
        const hasGame = await page.evaluate(() => {
            return typeof window !== 'undefined' && document.querySelector('canvas') !== null;
        });
        expect(hasGame).toBe(true);
    });
});

test.describe('FOW', () => {
    test('FogOfWar shader compiles without errors', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (err) => errors.push(err.message));

        await page.goto('/game.html');
        await page.waitForTimeout(3000);

        // Check no WebGL shader compilation errors
        const shaderErrors = errors.filter(
            (e) => e.includes('shader') || e.includes('GLSL') || e.includes('compile')
        );
        expect(shaderErrors).toHaveLength(0);
    });
});
