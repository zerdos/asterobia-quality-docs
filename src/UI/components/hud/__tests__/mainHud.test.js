/**
 * MainHud Tests
 *
 * @vitest-environment happy-dom
 *
 * Tests the HUD shell logic: visibility toggling, multiplayer flag,
 * keyboard handling, show/hide API.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { MainHud, HudVisibility } from '../main-hud.js';

/** Create and mount a MainHud element */
function createHud() {
    const hud = document.createElement('ast-main-hud');
    document.body.appendChild(hud);
    return hud;
}

function cleanup() {
    const el = document.querySelector('ast-main-hud');
    if (el) el.remove();
}

describe('HudVisibility enum', () => {
    it('has VISIBLE and HIDDEN', () => {
        expect(HudVisibility.VISIBLE).toBe('VISIBLE');
        expect(HudVisibility.HIDDEN).toBe('HIDDEN');
    });
});

describe('MainHud visibility', () => {
    let hud;

    beforeEach(() => {
        cleanup();
        hud = createHud();
    });

    it('starts VISIBLE', () => {
        expect(hud.visibility).toBe(HudVisibility.VISIBLE);
    });

    it('toggle hides when visible', () => {
        hud.toggle();
        expect(hud.visibility).toBe(HudVisibility.HIDDEN);
    });

    it('toggle shows when hidden', () => {
        hud.toggle();
        hud.toggle();
        expect(hud.visibility).toBe(HudVisibility.VISIBLE);
    });

    it('show() is no-op when already visible', () => {
        hud.show();
        expect(hud.visibility).toBe(HudVisibility.VISIBLE);
    });

    it('show() transitions from hidden to visible', () => {
        hud.hide();
        hud.show();
        expect(hud.visibility).toBe(HudVisibility.VISIBLE);
    });

    it('hide() transitions from visible to hidden', () => {
        hud.hide();
        expect(hud.visibility).toBe(HudVisibility.HIDDEN);
    });

    it('hide() is no-op when already hidden', () => {
        hud.hide();
        hud.hide();
        expect(hud.visibility).toBe(HudVisibility.HIDDEN);
    });

    it('multiple toggles cycle correctly', () => {
        hud.toggle(); // hidden
        hud.toggle(); // visible
        hud.toggle(); // hidden
        expect(hud.visibility).toBe(HudVisibility.HIDDEN);
        hud.toggle(); // visible
        expect(hud.visibility).toBe(HudVisibility.VISIBLE);
    });
});

describe('MainHud multiplayer flag', () => {
    let hud;

    beforeEach(() => {
        cleanup();
        hud = createHud();
    });

    it('multiplayer disabled by default', () => {
        expect(hud.multiplayerEnabled).toBe(false);
    });

    it('setting multiplayer to true', () => {
        hud.multiplayerEnabled = true;
        expect(hud.multiplayerEnabled).toBe(true);
    });

    it('coerces truthy to boolean', () => {
        hud.multiplayerEnabled = 1;
        expect(hud.multiplayerEnabled).toBe(true);
        hud.multiplayerEnabled = 0;
        expect(hud.multiplayerEnabled).toBe(false);
    });
});

describe('MainHud shadow DOM structure', () => {
    let hud;

    beforeEach(() => {
        cleanup();
        hud = createHud();
    });

    it('has shadow root', () => {
        expect(hud.shadowRoot).toBeTruthy();
    });

    it('contains hud-grid', () => {
        const grid = hud.shadowRoot.querySelector('[data-ref="grid"]');
        expect(grid).toBeTruthy();
    });

    it('contains all slot regions', () => {
        expect(hud.shadowRoot.querySelector('[data-ref="top-left"]')).toBeTruthy();
        expect(hud.shadowRoot.querySelector('[data-ref="top-right"]')).toBeTruthy();
        expect(hud.shadowRoot.querySelector('[data-ref="bottom-left"]')).toBeTruthy();
        expect(hud.shadowRoot.querySelector('[data-ref="bottom-center"]')).toBeTruthy();
    });

    it('has named slots for child components', () => {
        const slots = hud.shadowRoot.querySelectorAll('slot');
        const names = Array.from(slots).map(s => s.getAttribute('name'));
        expect(names).toContain('resource-bar');
        expect(names).toContain('unit-info');
        expect(names).toContain('command-queue');
        expect(names).toContain('player-list');
        expect(names).toContain('network-stats');
    });

    it('grid gets hidden class when toggled off', () => {
        hud.hide();
        const grid = hud.shadowRoot.querySelector('[data-ref="grid"]');
        expect(grid.classList.contains('hidden')).toBe(true);
    });

    it('grid loses hidden class when toggled on', () => {
        hud.hide();
        hud.show();
        const grid = hud.shadowRoot.querySelector('[data-ref="grid"]');
        expect(grid.classList.contains('hidden')).toBe(false);
    });

    it('top-right hidden when multiplayer disabled', () => {
        hud.multiplayerEnabled = false;
        const topRight = hud.shadowRoot.querySelector('[data-ref="top-right"]');
        expect(topRight.classList.contains('hidden')).toBe(true);
    });

    it('top-right visible when multiplayer enabled', () => {
        hud.multiplayerEnabled = true;
        const topRight = hud.shadowRoot.querySelector('[data-ref="top-right"]');
        expect(topRight.classList.contains('hidden')).toBe(false);
    });
});

describe('MainHud keyboard handling', () => {
    let hud;

    beforeEach(() => {
        cleanup();
        hud = createHud();
    });

    it('H key toggles visibility', () => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'h' }));
        expect(hud.visibility).toBe(HudVisibility.HIDDEN);

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'H' }));
        expect(hud.visibility).toBe(HudVisibility.VISIBLE);
    });

    it('other keys do not toggle', () => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(hud.visibility).toBe(HudVisibility.VISIBLE);
    });

    it('cleanup removes keydown listener on disconnect', () => {
        hud.remove();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'h' }));
        // Should still be VISIBLE since listener was removed
        expect(hud.visibility).toBe(HudVisibility.VISIBLE);
    });
});
