/**
 * <ast-player-list> - Displays connected players with roles and status.
 *
 * Usage:
 *   const list = document.querySelector('ast-player-list');
 *   list.setPlayers([
 *     { id: 1, name: 'Host', role: 'HOST', ping: 0 },
 *     { id: 2, name: 'Guest', role: 'GUEST', ping: 42 }
 *   ]);
 */
import { BaseComponent } from '../base/base-component.js';

export class PlayerList extends BaseComponent {
    constructor() {
        super();
        /** @type {Array<{id: number, name: string, role: string, ping: number}>} */
        this._players = [];
    }

    /**
     * Update the player list.
     * @param {Array<{id: number, name: string, role: string, ping: number}>} players
     */
    setPlayers(players) {
        this._players = players || [];
        this.render();
    }

    styles() {
        return `
            :host { display: block; pointer-events: auto; min-width: 160px; }
            .panel {
                background: var(--ast-glass-bg, rgba(10, 20, 40, 0.75));
                backdrop-filter: blur(12px);
                border: 1px solid var(--ast-glass-border, rgba(80, 160, 255, 0.2));
                border-radius: var(--ast-radius-md, 8px);
                padding: var(--ast-space-sm, 8px);
                font-size: var(--ast-font-size-sm, 12px);
                color: var(--ast-text-dim, rgba(180, 200, 220, 0.6));
            }
            .title {
                text-transform: uppercase;
                letter-spacing: 0.08em;
                margin-bottom: 4px;
                font-size: 10px;
                color: var(--ast-text-dim, rgba(180, 200, 220, 0.4));
            }
            .player {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 2px 0;
            }
            .name { color: var(--ast-text-bright, #e0f0ff); }
            .role { font-size: 10px; text-transform: uppercase; }
            .host { color: #4f8; }
            .guest { color: #8cf; }
            .ping { font-family: var(--ast-font-mono, monospace); font-size: 10px; }
            .empty { font-style: italic; }
        `;
    }

    template() {
        return `<div class="panel">
            <div class="title" data-ref="title">Players</div>
            <div data-ref="list"></div>
        </div>`;
    }

    afterRender() {
        const list = this.shadowRoot.querySelector('[data-ref="list"]');
        if (!list) return;

        while (list.firstChild) list.removeChild(list.firstChild);

        if (this._players.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'empty';
            empty.textContent = 'No players';
            list.appendChild(empty);
            return;
        }

        for (const player of this._players) {
            const row = document.createElement('div');
            row.className = 'player';

            const name = document.createElement('span');
            name.className = 'name';
            name.textContent = player.name;

            const role = document.createElement('span');
            role.className = 'role ' + (player.role === 'HOST' ? 'host' : 'guest');
            role.textContent = player.role;

            const ping = document.createElement('span');
            ping.className = 'ping';
            ping.textContent = player.ping + 'ms';

            row.appendChild(name);
            row.appendChild(role);
            row.appendChild(ping);
            list.appendChild(row);
        }
    }
}

if (typeof customElements !== 'undefined') {
    customElements.define('ast-player-list', PlayerList);
}
