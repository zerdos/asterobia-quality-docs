/**
 * Loads the shared CSS theme and sets it on BaseComponent.
 * Call once at app startup before any components are used.
 */
import { BaseComponent } from './base-component.js';

let loaded = false;

export async function loadTheme() {
    if (loaded) return;
    try {
        const resp = await fetch(new URL('./styles.css', import.meta.url));
        BaseComponent.sharedStyles = await resp.text();
        loaded = true;
    } catch (e) {
        console.warn('[Theme] Failed to load styles.css, using defaults');
        BaseComponent.sharedStyles = `:host { font-family: system-ui; color: white; }`;
        loaded = true;
    }
}
