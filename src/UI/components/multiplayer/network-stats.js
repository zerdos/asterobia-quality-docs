/**
 * <ast-network-stats> - Displays network latency and sync status.
 *
 * Usage:
 *   const stats = document.querySelector('ast-network-stats');
 *   stats.setStats({ ping: 42, role: 'HOST', tick: 1200, syncStatus: 'OK' });
 */
import { BaseComponent } from '../base/base-component.js';

export class NetworkStats extends BaseComponent {
    constructor() {
        super();
        this._stats = { ping: 0, role: 'OFFLINE', tick: 0, syncStatus: 'N/A' };
    }

    /**
     * Update network stats display.
     * @param {{ping: number, role: string, tick: number, syncStatus: string}} stats
     */
    setStats(stats) {
        this._stats = { ...this._stats, ...stats };
        this.render();
    }

    styles() {
        return `
            :host { display: block; pointer-events: auto; min-width: 140px; }
            .panel {
                background: var(--ast-glass-bg, rgba(10, 20, 40, 0.75));
                backdrop-filter: blur(12px);
                border: 1px solid var(--ast-glass-border, rgba(80, 160, 255, 0.2));
                border-radius: var(--ast-radius-md, 8px);
                padding: var(--ast-space-sm, 8px);
                font-size: var(--ast-font-size-sm, 12px);
                color: var(--ast-text-dim, rgba(180, 200, 220, 0.6));
            }
            .row { display: flex; justify-content: space-between; padding: 1px 0; }
            .label { text-transform: uppercase; letter-spacing: 0.05em; }
            .value { color: var(--ast-text-bright, #e0f0ff); }
            .ok { color: #4f8; }
            .warn { color: #fa4; }
        `;
    }

    template() {
        return `<div class="panel" data-ref="panel"></div>`;
    }

    afterRender() {
        const panel = this.shadowRoot.querySelector('[data-ref="panel"]');
        if (!panel) return;

        // Safe DOM construction — no innerHTML, all values via textContent
        while (panel.firstChild) panel.removeChild(panel.firstChild);

        const rows = [
            ['Role', this._stats.role],
            ['Ping', `${this._stats.ping}ms`],
            ['Tick', String(this._stats.tick)],
            ['Sync', this._stats.syncStatus]
        ];

        for (const [label, value] of rows) {
            const row = document.createElement('div');
            row.className = 'row';
            const lbl = document.createElement('span');
            lbl.className = 'label';
            lbl.textContent = label;
            const val = document.createElement('span');
            val.className = 'value' + (label === 'Sync' ? (value === 'OK' ? ' ok' : ' warn') : '');
            val.textContent = value;
            row.appendChild(lbl);
            row.appendChild(val);
            panel.appendChild(row);
        }
    }
}

if (typeof customElements !== 'undefined') {
    customElements.define('ast-network-stats', NetworkStats);
}
