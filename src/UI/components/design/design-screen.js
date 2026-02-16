/** <ast-design-screen> - Blueprint feature allocation editor with sum=100% constraint. */
import { BaseComponent } from '../base/base-component.js';

const MIN_PCT = 25, TOTAL = 100;

export class DesignScreen extends BaseComponent {
    constructor() {
        super();
        this._name = '';
        /** @type {Object<string, number>} */
        this._features = {};
        this._onSave = null;
        this._onCancel = null;
    }

    /** @param {{name: string, features: Object<string, number>}} data */
    setBlueprint(data) {
        this._name = data.name || '';
        this._features = { ...data.features };
        this.render();
    }

    /** @param {Function} cb - receives { name, features } */
    onSave(cb) { this._onSave = cb; }
    /** @param {Function} cb */
    onCancel(cb) { this._onCancel = cb; }

    _sum() { return Object.values(this._features).reduce((a, b) => a + b, 0); }

    styles() {
        return `
            :host { display: block; pointer-events: auto; width: 340px; }
            .panel { min-height: 180px; }
            .title { font-size: var(--ast-font-size-lg); color: var(--ast-text-bright); margin-bottom: var(--ast-space-md); }
            .name-row { display: flex; gap: var(--ast-space-sm); align-items: center; margin-bottom: var(--ast-space-md); }
            .name-input {
                flex: 1; background: rgba(255,255,255,0.06); border: 1px solid var(--ast-border-glass);
                border-radius: var(--ast-radius-sm); padding: var(--ast-space-xs) var(--ast-space-sm);
                color: var(--ast-text-bright); font-family: var(--ast-font); font-size: var(--ast-font-size-md); outline: none;
            }
            .name-input:focus { border-color: var(--ast-border-glass-active); }
            .feature-list { display: flex; flex-direction: column; gap: var(--ast-space-sm); margin-bottom: var(--ast-space-md); }
            .feature-row { display: flex; align-items: center; gap: var(--ast-space-sm); }
            .feature-label { width: 70px; font-size: var(--ast-font-size-sm); color: var(--ast-text); text-transform: capitalize; }
            .feature-slider {
                flex: 1; -webkit-appearance: none; appearance: none; height: 6px;
                background: rgba(255,255,255,0.1); border-radius: var(--ast-radius-sm); outline: none;
            }
            .feature-slider::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 14px; background: var(--ast-primary); border-radius: 50%; cursor: pointer; }
            .feature-slider::-moz-range-thumb { width: 14px; height: 14px; background: var(--ast-primary); border-radius: 50%; border: none; cursor: pointer; }
            .feature-pct { font-family: var(--ast-font-mono); font-size: var(--ast-font-size-sm); color: var(--ast-primary); min-width: 36px; text-align: right; }
            .sum-row { display: flex; justify-content: space-between; align-items: center; padding: var(--ast-space-sm) 0; border-top: 1px solid var(--ast-border-glass); margin-bottom: var(--ast-space-sm); }
            .sum-text { font-family: var(--ast-font-mono); font-size: var(--ast-font-size-md); }
            .sum-ok { color: var(--ast-success); }
            .sum-bad { color: var(--ast-danger); }
            .warning { font-size: var(--ast-font-size-xs); color: var(--ast-warning); margin-bottom: var(--ast-space-sm); }
            .footer { display: flex; gap: var(--ast-space-sm); justify-content: flex-end; }
            .btn {
                background: rgba(74,158,255,0.15); color: var(--ast-primary); border: 1px solid var(--ast-border-glass);
                border-radius: var(--ast-radius-sm); padding: var(--ast-space-xs) var(--ast-space-lg);
                font-family: var(--ast-font); font-size: var(--ast-font-size-sm); cursor: pointer; transition: background var(--ast-transition);
            }
            .btn:hover { background: rgba(74,158,255,0.3); }
            .btn-save { background: rgba(0,255,136,0.15); color: var(--ast-accent); border-color: rgba(0,255,136,0.3); }
            .btn-save:hover { background: rgba(0,255,136,0.3); }
            .btn-save[disabled] { opacity: 0.4; cursor: default; pointer-events: none; }
        `;
    }

    template() {
        return `<div class="glass-panel panel">
            <div class="title">Blueprint Designer</div>
            <div class="name-row">
                <span class="label">Name</span>
                <input class="name-input" data-ref="name-input" type="text" maxlength="24" />
            </div>
            <div class="feature-list" data-ref="features"></div>
            <div class="sum-row">
                <span class="label">Total</span>
                <span class="sum-text" data-ref="sum-text"></span>
            </div>
            <div class="warning" data-ref="warning" hidden></div>
            <div class="footer">
                <button class="btn" data-ref="cancel-btn">Cancel</button>
                <button class="btn btn-save" data-ref="save-btn">Save</button>
            </div>
        </div>`;
    }

    /** @param {string} ref */
    _ref(ref) { return this.shadowRoot.querySelector('[data-ref="' + ref + '"]'); }

    afterRender() {
        const nameInput = this._ref('name-input');
        nameInput.value = this._name;
        nameInput.addEventListener('input', () => { this._name = nameInput.value; });

        const listEl = this._ref('features');
        for (const key of Object.keys(this._features)) {
            const row = document.createElement('div');
            row.classList.add('feature-row');

            const label = document.createElement('span');
            label.classList.add('feature-label');
            label.textContent = key;

            const slider = document.createElement('input');
            slider.classList.add('feature-slider');
            slider.type = 'range';
            slider.min = String(MIN_PCT);
            slider.max = String(TOTAL);
            slider.value = String(this._features[key]);

            const pct = document.createElement('span');
            pct.classList.add('feature-pct');
            pct.textContent = this._features[key] + '%';

            slider.addEventListener('input', () => {
                this._features[key] = parseInt(slider.value, 10);
                pct.textContent = this._features[key] + '%';
                this._updateValidation();
            });

            row.appendChild(label);
            row.appendChild(slider);
            row.appendChild(pct);
            listEl.appendChild(row);
        }

        this._ref('cancel-btn').addEventListener('click', () => { if (this._onCancel) this._onCancel(); });
        this._ref('save-btn').addEventListener('click', () => {
            if (this._sum() === TOTAL && this._onSave)
                this._onSave({ name: this._name, features: { ...this._features } });
        });
        this._updateValidation();
    }

    _updateValidation() {
        const sum = this._sum();
        const sumEl = this._ref('sum-text');
        const warnEl = this._ref('warning');
        const saveBtn = this._ref('save-btn');

        sumEl.textContent = sum + '%';
        sumEl.classList.toggle('sum-ok', sum === TOTAL);
        sumEl.classList.toggle('sum-bad', sum !== TOTAL);

        const belowMin = Object.entries(this._features).filter(([, v]) => v < MIN_PCT).map(([k]) => k);

        if (sum !== TOTAL) {
            warnEl.textContent = 'Total must equal ' + TOTAL + '% (currently ' + sum + '%)';
            warnEl.removeAttribute('hidden');
            saveBtn.setAttribute('disabled', '');
        } else if (belowMin.length > 0) {
            warnEl.textContent = 'Minimum ' + MIN_PCT + '% per feature: ' + belowMin.join(', ');
            warnEl.removeAttribute('hidden');
            saveBtn.setAttribute('disabled', '');
        } else {
            warnEl.setAttribute('hidden', '');
            saveBtn.removeAttribute('disabled');
        }
    }
}

customElements.define('ast-design-screen', DesignScreen);
