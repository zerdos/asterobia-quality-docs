/**
 * EventBus - Pub/Sub Event System for SimCore
 *
 * Engine-agnostic event system for decoupling components.
 * No Three.js or rendering dependencies allowed here.
 */

export type EventHandler = (payload: unknown) => void;

export class EventBus {
    private _listeners: Map<string, Set<EventHandler>>;
    private _onceListeners: Map<string, Set<EventHandler>>;

    constructor() {
        this._listeners = new Map();
        this._onceListeners = new Map();
    }

    on(event: string, handler: EventHandler): () => void {
        if (!this._listeners.has(event)) {
            this._listeners.set(event, new Set());
        }
        this._listeners.get(event)!.add(handler);
        return () => this.off(event, handler);
    }

    once(event: string, handler: EventHandler): () => void {
        if (!this._onceListeners.has(event)) {
            this._onceListeners.set(event, new Set());
        }
        this._onceListeners.get(event)!.add(handler);
        return () => {
            const listeners = this._onceListeners.get(event);
            if (listeners) {
                listeners.delete(handler);
            }
        };
    }

    off(event: string, handler: EventHandler): void {
        const listeners = this._listeners.get(event);
        if (listeners) {
            listeners.delete(handler);
        }
        const onceListeners = this._onceListeners.get(event);
        if (onceListeners) {
            onceListeners.delete(handler);
        }
    }

    emit(event: string, payload: unknown = null): void {
        const listeners = this._listeners.get(event);
        if (listeners) {
            listeners.forEach(handler => {
                try {
                    handler(payload);
                } catch (error) {
                    console.error(`[EventBus] Error in handler for "${event}":`, error);
                }
            });
        }

        const onceListeners = this._onceListeners.get(event);
        if (onceListeners) {
            onceListeners.forEach(handler => {
                try {
                    handler(payload);
                } catch (error) {
                    console.error(`[EventBus] Error in once-handler for "${event}":`, error);
                }
            });
            this._onceListeners.delete(event);
        }
    }

    clear(event: string | null = null): void {
        if (event) {
            this._listeners.delete(event);
            this._onceListeners.delete(event);
        } else {
            this._listeners.clear();
            this._onceListeners.clear();
        }
    }

    listenerCount(event: string): number {
        const regular = this._listeners.get(event)?.size || 0;
        const once = this._onceListeners.get(event)?.size || 0;
        return regular + once;
    }
}

export const globalEventBus = new EventBus();
