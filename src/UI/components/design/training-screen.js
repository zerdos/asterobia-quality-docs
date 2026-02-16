/** <ast-training-screen> - Feature training interface with outcome prediction. */
import { BaseComponent } from '../base/base-component.js';

export class TrainingScreen extends BaseComponent {
    constructor() {
        super();
        this._featureId = '';
        this._currentLevel = 0;
        this._maxLevel = 10;
        /** @type {Array<{level: number, label: string}>} */
        this._outcomes = [];
        this._selectedLevel = 0;
        this._onTrain = null;
        this._onCancel = null;
    }

    /**
     * @param {{featureId: string, currentLevel: number, maxLevel: number, outcomes: Array<{level: number, label: string}>}} data
     */
    setTrainingData(data) {
        this._featureId = data.featureId || '';
        this._currentLevel = data.currentLevel || 0;
        this._maxLevel = data.maxLevel || 10;
        this._outcomes = data.outcomes || [];
        this._selectedLevel = this._currentLevel + 1;
        this.render();
    }

    /** @param {Function} cb - receives { featureId, targetLevel } */
    onTrain(cb) { this._onTrain = cb; }
    /** @param {Function} cb */
    onCancel(cb) { this._onCancel = cb; }

    /** @param {string} ref */
    _ref(ref) { return this.shadowRoot.querySelector('[data-ref="' + ref + '"]'); }

    styles() {
        return `
            :host { display: block; pointer-events: auto; width: 300px; }
            .panel { min-height: 160px; }
            .title { font-size: var(--ast-font-size-lg); color: var(--ast-text-bright); margin-bottom: var(--ast-space-md); }
            .feature-id { color: var(--ast-primary); font-family: var(--ast-font-mono); }
            .level-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--ast-space-sm); }
            .level-val { font-family: var(--ast-font-mono); font-size: var(--ast-font-size-md); color: var(--ast-text-bright); }
            .level-bar { margin-bottom: var(--ast-space-md); }
            .bar-fill-current { background: var(--ast-primary); }
            .slider-row { display: flex; align-items: center; gap: var(--ast-space-sm); margin-bottom: var(--ast-space-md); }
            .outcome-slider {
                flex: 1; -webkit-appearance: none; appearance: none; height: 6px;
                background: rgba(255,255,255,0.1); border-radius: var(--ast-radius-sm); outline: none;
            }
            .outcome-slider::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 14px; background: var(--ast-accent); border-radius: 50%; cursor: pointer; }
            .outcome-slider::-moz-range-thumb { width: 14px; height: 14px; background: var(--ast-accent); border-radius: 50%; border: none; cursor: pointer; }
            .target-val { font-family: var(--ast-font-mono); font-size: var(--ast-font-size-sm); color: var(--ast-accent); min-width: 24px; text-align: right; }
            .outcome-box {
                background: rgba(255,255,255,0.04); border: 1px solid var(--ast-border-glass);
                border-radius: var(--ast-radius-sm); padding: var(--ast-space-sm) var(--ast-space-md);
                margin-bottom: var(--ast-space-md); min-height: 32px;
            }
            .outcome-label { font-size: var(--ast-font-size-sm); color: var(--ast-text); }
            .outcome-none { font-size: var(--ast-font-size-sm); color: var(--ast-text-dim); }
            .footer { display: flex; gap: var(--ast-space-sm); justify-content: flex-end; }
            .btn {
                background: rgba(74,158,255,0.15); color: var(--ast-primary); border: 1px solid var(--ast-border-glass);
                border-radius: var(--ast-radius-sm); padding: var(--ast-space-xs) var(--ast-space-lg);
                font-family: var(--ast-font); font-size: var(--ast-font-size-sm); cursor: pointer; transition: background var(--ast-transition);
            }
            .btn:hover { background: rgba(74,158,255,0.3); }
            .btn-train { background: rgba(0,255,136,0.15); color: var(--ast-accent); border-color: rgba(0,255,136,0.3); }
            .btn-train:hover { background: rgba(0,255,136,0.3); }
            .btn-train[disabled] { opacity: 0.4; cursor: default; pointer-events: none; }
        `;
    }

    template() {
        return `<div class="glass-panel panel">
            <div class="title">Train Feature</div>
            <div class="level-row">
                <span class="label">Feature</span>
                <span class="feature-id" data-ref="feature-id"></span>
            </div>
            <div class="level-row">
                <span class="label">Current Level</span>
                <span class="level-val" data-ref="current-level"></span>
            </div>
            <div class="level-bar bar-track">
                <div class="bar-fill bar-fill-current" data-ref="level-fill"></div>
            </div>
            <div class="slider-row">
                <span class="label">Target</span>
                <input class="outcome-slider" data-ref="target-slider" type="range" />
                <span class="target-val" data-ref="target-val"></span>
            </div>
            <div class="outcome-box" data-ref="outcome-box">
                <span class="outcome-none">Select a target level</span>
            </div>
            <div class="footer">
                <button class="btn" data-ref="cancel-btn">Cancel</button>
                <button class="btn btn-train" data-ref="train-btn">Train</button>
            </div>
        </div>`;
    }

    afterRender() {
        const canTrain = this._currentLevel < this._maxLevel;

        this._ref('feature-id').textContent = this._featureId || '--';
        this._ref('current-level').textContent = this._currentLevel + ' / ' + this._maxLevel;

        // Level progress bar
        const pct = this._maxLevel > 0 ? Math.round((this._currentLevel / this._maxLevel) * 100) : 0;
        this._ref('level-fill').style.width = pct + '%';

        // Target slider
        const slider = this._ref('target-slider');
        const minTarget = Math.min(this._currentLevel + 1, this._maxLevel);
        slider.min = String(minTarget);
        slider.max = String(this._maxLevel);
        slider.value = String(Math.max(this._selectedLevel, minTarget));
        if (!canTrain) slider.setAttribute('disabled', '');

        const targetVal = this._ref('target-val');
        targetVal.textContent = slider.value;

        // Outcome display
        this._updateOutcome(parseInt(slider.value, 10));

        slider.addEventListener('input', () => {
            this._selectedLevel = parseInt(slider.value, 10);
            targetVal.textContent = slider.value;
            this._updateOutcome(this._selectedLevel);
        });

        // Buttons
        this._ref('cancel-btn').addEventListener('click', () => { if (this._onCancel) this._onCancel(); });
        const trainBtn = this._ref('train-btn');
        if (!canTrain) trainBtn.setAttribute('disabled', '');
        trainBtn.addEventListener('click', () => {
            if (this._onTrain && canTrain)
                this._onTrain({ featureId: this._featureId, targetLevel: this._selectedLevel });
        });
    }

    /** @param {number} level */
    _updateOutcome(level) {
        const box = this._ref('outcome-box');
        while (box.firstChild) box.removeChild(box.firstChild);
        const match = this._outcomes.find(o => o.level === level);
        const span = document.createElement('span');
        if (match) {
            span.classList.add('outcome-label');
            span.textContent = 'Lv' + level + ': ' + match.label;
        } else {
            span.classList.add('outcome-none');
            span.textContent = 'No outcome data for level ' + level;
        }
        box.appendChild(span);
    }
}

customElements.define('ast-training-screen', TrainingScreen);
