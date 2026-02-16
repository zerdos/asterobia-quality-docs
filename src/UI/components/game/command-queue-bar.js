/** <ast-command-queue-bar> - Horizontal timeline visualization of the command queue. */
import { BaseComponent } from '../base/base-component.js';

export class CommandQueueBar extends BaseComponent {
    constructor() {
        super();
        /** @type {Array<{type: string, label?: string}>} */
        this._commands = [];
        this._currentIndex = 0;
        this._isPlaying = false;
        this._onPlayPause = null;
    }

    /**
     * @param {{commands: Array<{type: string, label?: string}>, currentIndex: number, isPlaying: boolean}} data
     */
    setTimeline(data) {
        this._commands = data.commands || [];
        this._currentIndex = data.currentIndex ?? 0;
        this._isPlaying = data.isPlaying ?? false;
        this.render();
    }

    /** @param {Function} cb - receives current isPlaying state */
    onPlayPause(cb) { this._onPlayPause = cb; }

    /** @param {string} ref */
    _ref(ref) { return this.shadowRoot.querySelector('[data-ref="' + ref + '"]'); }

    styles() {
        return `
            :host { display: block; pointer-events: auto; }
            .bar { display: flex; align-items: center; gap: var(--ast-space-sm); padding: var(--ast-space-sm) var(--ast-space-md); min-width: 320px; }
            .play-btn {
                width: 28px; height: 28px; display: flex; align-items: center; justify-content: center;
                background: rgba(74,158,255,0.15); color: var(--ast-primary); border: 1px solid var(--ast-border-glass);
                border-radius: var(--ast-radius-sm); cursor: pointer; font-size: var(--ast-font-size-sm);
                font-family: var(--ast-font-mono); transition: background var(--ast-transition);
            }
            .play-btn:hover { background: rgba(74,158,255,0.3); }
            .timeline { display: flex; align-items: center; flex: 1; gap: 2px; position: relative; }
            .cmd-block {
                flex: 1; height: 24px; min-width: 24px;
                display: flex; align-items: center; justify-content: center;
                background: rgba(255,255,255,0.06); border: 1px solid var(--ast-border-glass);
                border-radius: var(--ast-radius-sm); font-size: var(--ast-font-size-xs);
                font-family: var(--ast-font-mono); color: var(--ast-text-dim);
                transition: all var(--ast-transition); position: relative;
            }
            .cmd-block.active {
                background: rgba(74,158,255,0.2); border-color: var(--ast-border-glass-active);
                color: var(--ast-primary);
            }
            .cmd-block.done { opacity: 0.4; }
            .now-marker {
                position: absolute; top: -4px; bottom: -4px; width: 2px;
                background: var(--ast-accent); border-radius: 1px; z-index: 1;
                pointer-events: none;
            }
            .status-text {
                font-size: var(--ast-font-size-xs); font-family: var(--ast-font-mono);
                color: var(--ast-text-dim); min-width: 40px; text-align: right;
            }
            .empty-msg { color: var(--ast-text-dim); font-size: var(--ast-font-size-sm); flex: 1; text-align: center; }
        `;
    }

    template() {
        return `<div class="glass-panel bar">
            <button class="play-btn" data-ref="play-btn"></button>
            <div class="timeline" data-ref="timeline"></div>
            <span class="status-text" data-ref="status"></span>
        </div>`;
    }

    afterRender() {
        // Play/pause button
        const playBtn = this._ref('play-btn');
        playBtn.textContent = this._isPlaying ? '||' : '>';
        playBtn.addEventListener('click', () => {
            if (this._onPlayPause) this._onPlayPause(this._isPlaying);
        });

        // Status text
        const statusEl = this._ref('status');
        const timelineEl = this._ref('timeline');

        if (this._commands.length === 0) {
            const empty = document.createElement('span');
            empty.classList.add('empty-msg');
            empty.textContent = 'No commands';
            timelineEl.appendChild(empty);
            statusEl.textContent = '0/0';
            return;
        }

        statusEl.textContent = (this._currentIndex + 1) + '/' + this._commands.length;

        // Build command blocks
        for (let i = 0; i < this._commands.length; i++) {
            const cmd = this._commands[i];
            const block = document.createElement('div');
            block.classList.add('cmd-block');
            if (i === this._currentIndex) block.classList.add('active');
            if (i < this._currentIndex) block.classList.add('done');

            block.textContent = cmd.label || cmd.type.substring(0, 4);

            // Now marker on the active block (left edge)
            if (i === this._currentIndex) {
                const marker = document.createElement('div');
                marker.classList.add('now-marker');
                marker.style.left = '-1px';
                block.appendChild(marker);
            }

            timelineEl.appendChild(block);
        }
    }
}

customElements.define('ast-command-queue-bar', CommandQueueBar);
