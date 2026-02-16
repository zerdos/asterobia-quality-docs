/**
 * <ast-unit-info> - Displays selected unit information.
 *
 * Shows unit name, HP bar, shield bar, and effective stats
 * in a compact glassmorphic panel.
 *
 * Usage:
 *   const panel = document.querySelector('ast-unit-info');
 *   panel.setUnit({ name: 'Scout', health: 75, maxHealth: 100, ... });
 *   panel.clear();
 */
import { BaseComponent } from '../base/base-component.js';

/** @param {number} pct - 0..100 */
function hpColor(pct) {
    if (pct > 60) return 'var(--ast-success)';
    if (pct > 30) return 'var(--ast-warning)';
    return 'var(--ast-danger)';
}

/** Stat display labels */
const STAT_LABELS = {
    MOVE_ROLL: 'Speed',
    OPTICAL_VISION: 'Vision',
    WPN_SHOOT: 'Attack'
};

export class UnitInfoPanel extends BaseComponent {
    constructor() {
        super();
        /** @type {Object|null} */
        this._unit = null;
    }

    /**
     * Set the displayed unit data.
     * @param {Object} unitData - Matches UnitModel.serialize() output
     * @param {string} unitData.name
     * @param {number} unitData.health
     * @param {number} unitData.maxHealth
     * @param {number} [unitData.shieldLevel]
     * @param {Object<string, number>} [unitData.effectiveStats]
     * @param {boolean} [unitData.disabled]
     */
    setUnit(unitData) {
        this._unit = unitData;
        this.render();
    }

    /** Clear the panel (no unit selected). */
    clear() {
        this._unit = null;
        this.render();
    }

    styles() {
        return `
            :host {
                display: block;
                pointer-events: auto;
                width: 220px;
            }
            .panel {
                min-height: 60px;
            }
            .unit-name {
                font-size: var(--ast-font-size-lg);
                color: var(--ast-text-bright);
                margin-bottom: var(--ast-space-sm);
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .disabled-tag {
                font-size: var(--ast-font-size-xs);
                color: var(--ast-danger);
                margin-left: var(--ast-space-sm);
            }
            .bar-row {
                display: flex;
                align-items: center;
                gap: var(--ast-space-sm);
                margin-bottom: var(--ast-space-xs);
            }
            .bar-label {
                width: 20px;
                font-size: var(--ast-font-size-xs);
                color: var(--ast-text-dim);
            }
            .bar-track {
                flex: 1;
            }
            .bar-value {
                font-size: var(--ast-font-size-xs);
                color: var(--ast-text-dim);
                font-family: var(--ast-font-mono);
                min-width: 48px;
                text-align: right;
            }
            .stats-grid {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: var(--ast-space-xs) var(--ast-space-md);
                margin-top: var(--ast-space-sm);
                padding-top: var(--ast-space-sm);
                border-top: 1px solid var(--ast-border-glass);
            }
            .stat-item {
                display: flex;
                justify-content: space-between;
            }
            .stat-val {
                font-family: var(--ast-font-mono);
                font-size: var(--ast-font-size-sm);
                color: var(--ast-primary);
            }
            .empty-msg {
                color: var(--ast-text-dim);
                font-size: var(--ast-font-size-sm);
                text-align: center;
                padding: var(--ast-space-sm);
            }
        `;
    }

    template() {
        if (!this._unit) {
            return `<div class="glass-panel panel">
                <div class="empty-msg">No unit selected</div>
            </div>`;
        }
        // Static structure; dynamic values injected in afterRender()
        return `<div class="glass-panel panel">
            <div class="unit-name">
                <span data-ref="name"></span>
                <span class="disabled-tag" data-ref="disabled" hidden>DISABLED</span>
            </div>
            <div class="bar-row">
                <span class="bar-label label">HP</span>
                <div class="bar-track">
                    <div class="bar-fill" data-ref="hp-fill"></div>
                </div>
                <span class="bar-value" data-ref="hp-text"></span>
            </div>
            <div class="bar-row" data-ref="shield-row" hidden>
                <span class="bar-label label">SH</span>
                <div class="bar-track">
                    <div class="bar-fill" data-ref="shield-fill" style="background:var(--ast-primary)"></div>
                </div>
                <span class="bar-value" data-ref="shield-text"></span>
            </div>
            <div class="stats-grid" data-ref="stats"></div>
        </div>`;
    }

    /** @param {string} ref */
    _ref(ref) {
        return this.shadowRoot.querySelector(`[data-ref="${ref}"]`);
    }

    afterRender() {
        if (!this._unit) return;
        const u = this._unit;

        // Name
        this._ref('name').textContent = u.name || 'Unknown';

        // Disabled tag
        const disTag = this._ref('disabled');
        if (u.disabled) disTag.removeAttribute('hidden');

        // HP bar
        const hpPct = u.maxHealth > 0 ? Math.round((u.health / u.maxHealth) * 100) : 0;
        const hpFill = this._ref('hp-fill');
        hpFill.style.width = hpPct + '%';
        hpFill.style.background = hpColor(hpPct);
        this._ref('hp-text').textContent = u.health + ' / ' + u.maxHealth;

        // Shield bar
        const shield = u.shieldLevel || 0;
        if (shield > 0) {
            const shieldRow = this._ref('shield-row');
            shieldRow.removeAttribute('hidden');
            this._ref('shield-fill').style.width = shield + '%';
            this._ref('shield-text').textContent = shield + '%';
        }

        // Stats
        const statsEl = this._ref('stats');
        const stats = u.effectiveStats || {};
        for (const [key, val] of Object.entries(stats)) {
            if (val === 0) continue;
            const item = document.createElement('div');
            item.classList.add('stat-item');

            const label = document.createElement('span');
            label.classList.add('label');
            label.textContent = STAT_LABELS[key] || key;

            const value = document.createElement('span');
            value.classList.add('stat-val');
            value.textContent = typeof val === 'number' ? val.toFixed(1) : String(val);

            item.appendChild(label);
            item.appendChild(value);
            statsEl.appendChild(item);
        }
    }
}

customElements.define('ast-unit-info', UnitInfoPanel);
