/**
 * <ast-lobby-browser> - Game session browser panel.
 *
 * Displays a list of available game lobbies with host/join/refresh actions.
 *
 * Usage:
 *   const browser = document.querySelector('ast-lobby-browser');
 *   browser.setLobbies([{ id: '1', hostName: 'Player1', playerCount: 2, maxPlayers: 4, status: 'waiting' }]);
 *   browser.onHostGame(() => { ... });
 *   browser.onJoinGame((lobbyId) => { ... });
 *   browser.onRefresh(() => { ... });
 */
import { BaseComponent } from '../base/base-component.js';

export class LobbyBrowser extends BaseComponent {
    constructor() {
        super();
        /** @type {Array<{id: string, hostName: string, playerCount: number, maxPlayers: number, status: 'waiting'|'playing'}>} */
        this._lobbies = [];
        this._onHost = null;
        this._onJoin = null;
        this._onRefresh = null;
    }

    /**
     * Set the lobby list.
     * @param {Array<{id: string, hostName: string, playerCount: number, maxPlayers: number, status: 'waiting'|'playing'}>} lobbies
     */
    setLobbies(lobbies) {
        this._lobbies = lobbies || [];
        this.render();
    }

    /** @param {Function} cb */
    onHostGame(cb) { this._onHost = cb; }
    /** @param {Function} cb - receives lobby id */
    onJoinGame(cb) { this._onJoin = cb; }
    /** @param {Function} cb */
    onRefresh(cb) { this._onRefresh = cb; }

    styles() {
        return `
            :host { display: block; pointer-events: auto; width: 360px; }
            .panel { min-height: 120px; }
            .header {
                display: flex; justify-content: space-between; align-items: center;
                margin-bottom: var(--ast-space-md);
            }
            .title {
                font-size: var(--ast-font-size-lg); color: var(--ast-text-bright);
            }
            .actions { display: flex; gap: var(--ast-space-sm); }
            .btn {
                background: rgba(74, 158, 255, 0.15); color: var(--ast-primary);
                border: 1px solid var(--ast-border-glass); border-radius: var(--ast-radius-sm);
                padding: var(--ast-space-xs) var(--ast-space-md);
                font-family: var(--ast-font); font-size: var(--ast-font-size-sm);
                cursor: pointer; transition: background var(--ast-transition);
            }
            .btn:hover { background: rgba(74, 158, 255, 0.3); }
            .btn-host {
                background: rgba(0, 255, 136, 0.15); color: var(--ast-accent);
                border-color: rgba(0, 255, 136, 0.3);
            }
            .btn-host:hover { background: rgba(0, 255, 136, 0.3); }
            .lobby-list {
                display: flex; flex-direction: column; gap: var(--ast-space-sm);
                max-height: 300px; overflow-y: auto;
            }
            .lobby-card {
                display: flex; justify-content: space-between; align-items: center;
                background: rgba(255, 255, 255, 0.04);
                border: 1px solid var(--ast-border-glass); border-radius: var(--ast-radius-sm);
                padding: var(--ast-space-sm) var(--ast-space-md);
                transition: border-color var(--ast-transition);
            }
            .lobby-card:hover { border-color: var(--ast-border-glass-active); }
            .lobby-info { display: flex; flex-direction: column; gap: 2px; }
            .lobby-host { font-size: var(--ast-font-size-md); color: var(--ast-text); }
            .lobby-meta {
                font-size: var(--ast-font-size-xs); color: var(--ast-text-dim);
                font-family: var(--ast-font-mono);
            }
            .status-waiting { color: var(--ast-accent); }
            .status-playing { color: var(--ast-warning); }
            .btn-join { min-width: 50px; text-align: center; }
            .btn-join[disabled] {
                opacity: 0.4; cursor: default; pointer-events: none;
            }
            .empty-msg {
                color: var(--ast-text-dim); font-size: var(--ast-font-size-sm);
                text-align: center; padding: var(--ast-space-xl) 0;
            }
        `;
    }

    template() {
        return `<div class="glass-panel panel">
            <div class="header">
                <span class="title">Lobbies</span>
                <div class="actions">
                    <button class="btn" data-ref="refresh-btn">Refresh</button>
                    <button class="btn btn-host" data-ref="host-btn">Host Game</button>
                </div>
            </div>
            <div class="lobby-list" data-ref="list"></div>
        </div>`;
    }

    afterRender() {
        // Button callbacks
        const hostBtn = this.shadowRoot.querySelector('[data-ref="host-btn"]');
        const refreshBtn = this.shadowRoot.querySelector('[data-ref="refresh-btn"]');
        hostBtn.addEventListener('click', () => { if (this._onHost) this._onHost(); });
        refreshBtn.addEventListener('click', () => { if (this._onRefresh) this._onRefresh(); });

        // Lobby cards
        const listEl = this.shadowRoot.querySelector('[data-ref="list"]');
        if (this._lobbies.length === 0) {
            const empty = document.createElement('div');
            empty.classList.add('empty-msg');
            empty.textContent = 'No games found';
            listEl.appendChild(empty);
            return;
        }

        for (const lobby of this._lobbies) {
            const card = document.createElement('div');
            card.classList.add('lobby-card');

            const info = document.createElement('div');
            info.classList.add('lobby-info');

            const host = document.createElement('span');
            host.classList.add('lobby-host');
            host.textContent = lobby.hostName || 'Unknown Host';

            const meta = document.createElement('span');
            meta.classList.add('lobby-meta');
            const statusCls = lobby.status === 'waiting' ? 'status-waiting' : 'status-playing';
            meta.textContent = lobby.playerCount + '/' + lobby.maxPlayers + ' players';

            const statusSpan = document.createElement('span');
            statusSpan.classList.add(statusCls);
            statusSpan.textContent = ' [' + (lobby.status || 'waiting') + ']';
            meta.appendChild(statusSpan);

            info.appendChild(host);
            info.appendChild(meta);

            const joinBtn = document.createElement('button');
            joinBtn.classList.add('btn', 'btn-join');
            joinBtn.textContent = 'Join';
            if (lobby.status === 'playing') {
                joinBtn.setAttribute('disabled', '');
            }
            joinBtn.addEventListener('click', () => {
                if (this._onJoin) this._onJoin(lobby.id);
            });

            card.appendChild(info);
            card.appendChild(joinBtn);
            listEl.appendChild(card);
        }
    }
}

customElements.define('ast-lobby-browser', LobbyBrowser);
