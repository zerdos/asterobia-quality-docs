/**
 * <ast-resource-bar> - Compact resource display for top of screen.
 *
 * Shows matera count and energy level bar.
 *
 * Usage:
 *   const bar = document.querySelector('ast-resource-bar');
 *   bar.setResources({ matera: 150, energy: 80, maxEnergy: 100 });
 */
import { BaseComponent } from '../base/base-component.js';

export class ResourceBar extends BaseComponent {
    constructor() {
        super();
        this._resources = { matera: 0, energy: 0, maxEnergy: 100 };
    }

    /**
     * Update the displayed resource values.
     * @param {{matera: number, energy: number, maxEnergy: number}} data
     */
    setResources(data) {
        this._resources = { ...this._resources, ...data };
        this.render();
    }

    styles() {
        return `
            :host { display: block; pointer-events: auto; }
            .bar {
                display: flex; align-items: center; gap: var(--ast-space-lg);
                padding: var(--ast-space-sm) var(--ast-space-lg);
                min-width: 280px;
            }
            .resource-group {
                display: flex; align-items: center; gap: var(--ast-space-sm);
            }
            .resource-icon {
                font-size: var(--ast-font-size-sm); color: var(--ast-text-dim);
                font-family: var(--ast-font-mono); font-weight: bold;
                width: 18px; text-align: center;
            }
            .resource-val {
                font-family: var(--ast-font-mono); font-size: var(--ast-font-size-md);
                color: var(--ast-text-bright); min-width: 48px;
            }
            .energy-group {
                display: flex; align-items: center; gap: var(--ast-space-sm);
                flex: 1;
            }
            .energy-track {
                flex: 1; min-width: 80px;
            }
            .energy-fill {
                background: var(--ast-accent);
            }
            .energy-text {
                font-family: var(--ast-font-mono); font-size: var(--ast-font-size-xs);
                color: var(--ast-text-dim); min-width: 56px; text-align: right;
            }
        `;
    }

    template() {
        return `<div class="glass-panel bar">
            <div class="resource-group">
                <span class="resource-icon">M</span>
                <span class="label">Matera</span>
                <span class="resource-val" data-ref="matera">0</span>
            </div>
            <div class="energy-group">
                <span class="resource-icon">E</span>
                <span class="label">Energy</span>
                <div class="bar-track energy-track">
                    <div class="bar-fill energy-fill" data-ref="energy-fill"></div>
                </div>
                <span class="energy-text" data-ref="energy-text">0 / 0</span>
            </div>
        </div>`;
    }

    afterRender() {
        const r = this._resources;

        this.shadowRoot.querySelector('[data-ref="matera"]').textContent = String(r.matera);

        const pct = r.maxEnergy > 0 ? Math.round((r.energy / r.maxEnergy) * 100) : 0;
        const fill = this.shadowRoot.querySelector('[data-ref="energy-fill"]');
        fill.style.width = pct + '%';
        // Shift color if energy is low
        if (pct < 20) {
            fill.style.background = 'var(--ast-danger)';
        } else if (pct < 50) {
            fill.style.background = 'var(--ast-warning)';
        }

        this.shadowRoot.querySelector('[data-ref="energy-text"]').textContent =
            r.energy + ' / ' + r.maxEnergy;
    }
}

customElements.define('ast-resource-bar', ResourceBar);
