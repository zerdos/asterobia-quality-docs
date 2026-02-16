/**
 * <ast-command-queue> - Displays the command queue for a selected unit.
 *
 * Shows an ordered list of pending commands with the current one highlighted.
 *
 * Usage:
 *   const list = document.querySelector('ast-command-queue');
 *   list.setCommands([
 *       { type: 'MOVE', active: true },
 *       { type: 'SET_PATH', active: false }
 *   ]);
 *   list.clear();
 */
import { BaseComponent } from '../base/base-component.js';

/** Command type icons (text-based, no emoji) */
const CMD_ICONS = {
    MOVE: '>',
    SET_PATH: '~',
    ATTACK: 'x',
    GATHER: 'o',
    BUILD: '+',
    STOP: '.',
    HOLD: '#'
};

export class CommandQueueList extends BaseComponent {
    constructor() {
        super();
        /** @type {Array<{type: string, active?: boolean, target?: string}>} */
        this._commands = [];
    }

    /**
     * Set the displayed command list.
     * @param {Array<{type: string, active?: boolean, target?: string}>} commands
     */
    setCommands(commands) {
        this._commands = commands || [];
        this.render();
    }

    /** Clear the command list. */
    clear() {
        this._commands = [];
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
                min-height: 40px;
            }
            .header {
                font-size: var(--ast-font-size-xs);
                color: var(--ast-text-dim);
                text-transform: uppercase;
                letter-spacing: 0.5px;
                margin-bottom: var(--ast-space-sm);
            }
            .cmd-list {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            .cmd-item {
                display: flex;
                align-items: center;
                gap: var(--ast-space-sm);
                padding: var(--ast-space-xs) var(--ast-space-sm);
                border-radius: var(--ast-radius-sm);
                font-size: var(--ast-font-size-sm);
                font-family: var(--ast-font-mono);
            }
            .cmd-item.active {
                background: rgba(74, 158, 255, 0.15);
                border-left: 2px solid var(--ast-primary);
            }
            .cmd-icon {
                width: 14px;
                text-align: center;
                color: var(--ast-primary-dim);
                font-weight: bold;
            }
            .cmd-item.active .cmd-icon {
                color: var(--ast-primary);
            }
            .cmd-type {
                color: var(--ast-text);
            }
            .cmd-target {
                color: var(--ast-text-dim);
                font-size: var(--ast-font-size-xs);
                margin-left: auto;
            }
            .empty-msg {
                color: var(--ast-text-dim);
                font-size: var(--ast-font-size-sm);
                text-align: center;
                padding: var(--ast-space-xs);
            }
        `;
    }

    template() {
        return `<div class="glass-panel panel">
            <div class="header">Command Queue</div>
            <ul class="cmd-list" data-ref="list"></ul>
        </div>`;
    }

    afterRender() {
        const listEl = this.shadowRoot.querySelector('[data-ref="list"]');
        if (!listEl) return;

        if (this._commands.length === 0) {
            const empty = document.createElement('li');
            empty.classList.add('empty-msg');
            empty.textContent = 'Idle';
            listEl.appendChild(empty);
            return;
        }

        for (const cmd of this._commands) {
            const li = document.createElement('li');
            li.classList.add('cmd-item');
            if (cmd.active) li.classList.add('active');

            const icon = document.createElement('span');
            icon.classList.add('cmd-icon');
            icon.textContent = CMD_ICONS[cmd.type] || '?';

            const type = document.createElement('span');
            type.classList.add('cmd-type');
            type.textContent = cmd.type;

            li.appendChild(icon);
            li.appendChild(type);

            if (cmd.target) {
                const target = document.createElement('span');
                target.classList.add('cmd-target');
                target.textContent = cmd.target;
                li.appendChild(target);
            }

            listEl.appendChild(li);
        }
    }
}

customElements.define('ast-command-queue', CommandQueueList);
