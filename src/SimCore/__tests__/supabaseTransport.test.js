import { describe, it, expect, vi } from 'vitest';
import { SupabaseTransport } from '../transport/SupabaseTransport.js';
import { SupabaseStorageAdapter } from '../persistence/SupabaseStorageAdapter.js';
import { TransportState } from '../transport/ITransport.js';
import { CommandQueue, CommandType } from '../runtime/CommandQueue.js';

function createMockSupabase(options = {}) {
    const channels = new Map();
    let currentUser = options.user || null;
    const storage = new Map();

    return {
        auth: {
            getUser: async () => {
                if (currentUser) return { data: { user: currentUser }, error: null };
                return { data: { user: null }, error: { message: 'Not authenticated' } };
            },
            signInAnonymously: async () => {
                currentUser = { id: `anon-${Date.now()}` };
                return { data: { user: currentUser }, error: null };
            },
            signOut: async () => { currentUser = null; return { error: null }; },
            _setUser: (user) => { currentUser = user; }
        },
        channel: (name, config = {}) => {
            const listeners = new Map();
            let subscribed = false;
            const channel = {
                name, config,
                on: (type, filter, callback) => {
                    listeners.set(`${type}:${filter.event}`, callback);
                    return channel;
                },
                subscribe: (callback) => {
                    subscribed = true;
                    setTimeout(() => callback('SUBSCRIBED'), 10);
                    return channel;
                },
                send: async (message) => {
                    if (!subscribed) throw new Error('Channel not subscribed');
                    const key = `broadcast:${message.event}`;
                    const listener = listeners.get(key);
                    if (listener && config?.config?.broadcast?.self !== false) {
                        listener({ payload: message.payload });
                    }
                    return { error: null };
                },
                _simulateReceive: (event, payload) => {
                    const key = `broadcast:${event}`;
                    const listener = listeners.get(key);
                    if (listener) listener({ payload });
                }
            };
            channels.set(name, channel);
            return channel;
        },
        removeChannel: async (channel) => { channels.delete(channel.name); },
        from: (table) => ({
            upsert: async (data) => { storage.set(data.owner_id, { ...data }); return { error: null }; },
            select: (columns) => ({
                eq: (column, value) => ({
                    single: async () => {
                        const data = storage.get(value);
                        if (!data) return { data: null, error: { code: 'PGRST116', message: 'No rows' } };
                        return { data, error: null };
                    }
                })
            }),
            delete: () => ({
                eq: async (column, value) => { storage.delete(value); return { error: null }; }
            })
        }),
        _getChannels: () => channels,
        _getStorage: () => storage
    };
}

describe('SupabaseTransport', () => {
    it('requires supabaseClient', () => {
        expect(() => new SupabaseTransport({})).toThrow('supabaseClient');
    });

    it('starts disconnected', () => {
        const supabase = createMockSupabase();
        const transport = new SupabaseTransport({ supabaseClient: supabase });
        expect(transport.state).toBe(TransportState.DISCONNECTED);
        expect(transport.isConnected).toBe(false);
    });

    it('connects to channel', async () => {
        const supabase = createMockSupabase();
        const transport = new SupabaseTransport({ supabaseClient: supabase });
        await transport.connect();
        expect(transport.state).toBe(TransportState.CONNECTED);
        expect(transport.isConnected).toBe(true);
        expect(transport.clientId).not.toBeNull();
    });

    it('disconnects', async () => {
        const supabase = createMockSupabase();
        const transport = new SupabaseTransport({ supabaseClient: supabase });
        await transport.connect();
        await transport.disconnect();
        expect(transport.state).toBe(TransportState.DISCONNECTED);
        expect(transport.isConnected).toBe(false);
    });

    it('queues commands before connect', async () => {
        const supabase = createMockSupabase();
        const transport = new SupabaseTransport({ supabaseClient: supabase, throttleMs: 1 });
        const received = [];
        transport.onReceive = (cmd) => received.push(cmd);

        transport.send({ type: 'A' });
        transport.send({ type: 'B' });

        expect(received.length).toBe(0);

        await transport.connect();
        await transport.flush();
        await new Promise(r => setTimeout(r, 50));

        expect(received.length).toBe(2);
        expect(received[0].type).toBe('A');
        expect(received[1].type).toBe('B');
    });

    it('batches commands for throttling', async () => {
        const supabase = createMockSupabase();
        const transport = new SupabaseTransport({ supabaseClient: supabase, throttleMs: 50 });
        await transport.connect();

        const received = [];
        transport.onReceive = (cmd) => received.push(cmd);

        transport.send({ type: 'A' });
        transport.send({ type: 'B' });
        transport.send({ type: 'C' });

        expect(received.length).toBe(0);

        await new Promise(r => setTimeout(r, 100));

        expect(received.length).toBe(3);
    });

    it('delivers commands from remote clients', async () => {
        const supabase = createMockSupabase();
        const transport = new SupabaseTransport({ supabaseClient: supabase, echoLocal: false });
        await transport.connect();

        const received = [];
        transport.onReceive = (cmd) => received.push(cmd);

        const channel = supabase._getChannels().get('asterobia-main');
        channel._simulateReceive('command', {
            clientId: 'other-client-123',
            commands: [{ type: 'MOVE', unitId: 1, target: { x: 10, y: 0, z: 10 } }]
        });

        expect(received.length).toBe(1);
        expect(received[0].type).toBe('MOVE');
    });

    it('tracks statistics', async () => {
        const supabase = createMockSupabase();
        const transport = new SupabaseTransport({ supabaseClient: supabase, throttleMs: 1 });
        transport.onReceive = () => {};
        await transport.connect();

        transport.send({ type: 'TEST' });
        transport.send({ type: 'TEST' });
        transport.send({ type: 'TEST' });

        await transport.flush();
        await new Promise(r => setTimeout(r, 20));

        const stats = transport.getStats();
        expect(stats.sent).toBe(3);
        expect(stats.received).toBe(3);
        expect(stats.state).toBe(TransportState.CONNECTED);
    });
});

describe('SupabaseTransport NO BYPASS', () => {
    it('delivers to CommandQueue', async () => {
        const supabase = createMockSupabase();
        const queue = new CommandQueue();
        const transport = new SupabaseTransport({ supabaseClient: supabase, throttleMs: 1 });
        transport.onReceive = (cmd) => queue.enqueue(cmd);
        await transport.connect();

        transport.send({ type: CommandType.SELECT, unitId: 1 });
        await transport.flush();
        await new Promise(r => setTimeout(r, 20));

        expect(queue.pendingCount).toBe(1);
        const commands = queue.flush(1);
        expect(commands[0].type).toBe(CommandType.SELECT);
    });

    it('disconnected transport queues commands', () => {
        const supabase = createMockSupabase();
        const queue = new CommandQueue();
        const transport = new SupabaseTransport({ supabaseClient: supabase });
        transport.onReceive = (cmd) => queue.enqueue(cmd);

        transport.send({ type: CommandType.SELECT, unitId: 1 });
        transport.send({ type: CommandType.MOVE, unitId: 1, target: { x: 0, y: 0, z: 0 } });

        expect(queue.pendingCount).toBe(0);
    });
});

describe('SupabaseStorageAdapter', () => {
    it('requires supabaseClient', () => {
        expect(() => new SupabaseStorageAdapter(null)).toThrow('supabaseClient');
    });

    it('save requires auth', async () => {
        const supabase = createMockSupabase({ user: null });
        const adapter = new SupabaseStorageAdapter(supabase);
        const result = await adapter.save('slot1', { test: 'data' });
        expect(result.success).toBe(false);
        expect(result.error).toContain('authenticated');
    });

    it('save/load with auth', async () => {
        const supabase = createMockSupabase({ user: { id: 'user-123' } });
        const adapter = new SupabaseStorageAdapter(supabase);

        const saveData = {
            schemaVersion: 1,
            format: 'asterobia-save',
            state: {
                game: { units: [] },
                simLoop: { tickCount: 100 },
                rng: { seed: 12345 },
                entityIdCounter: 50
            }
        };

        const saveResult = await adapter.save('slot1', saveData);
        expect(saveResult.success).toBe(true);

        const loadResult = await adapter.load('slot1');
        expect(loadResult.success).toBe(true);
        expect(loadResult.data.state.simLoop.tickCount).toBe(100);
    });

    it('load returns error for missing save', async () => {
        const supabase = createMockSupabase({ user: { id: 'user-456' } });
        const adapter = new SupabaseStorageAdapter(supabase);
        const result = await adapter.load('nonexistent');
        expect(result.success).toBe(false);
        expect(result.error).toContain('not found');
    });

    it('anonymous sign-in', async () => {
        const supabase = createMockSupabase({ user: null });
        const adapter = new SupabaseStorageAdapter(supabase);
        const result = await adapter.signInAnonymously();
        expect(result.success).toBe(true);
        expect(result.userId).not.toBeNull();
    });
});

describe('Integration: Transport + Queue + Storage', () => {
    it('full command flow with Supabase transport', async () => {
        const supabase = createMockSupabase({ user: { id: 'test-user' } });
        const queue = new CommandQueue();
        const transport = new SupabaseTransport({ supabaseClient: supabase, throttleMs: 1 });
        const storage = new SupabaseStorageAdapter(supabase);

        transport.onReceive = (cmd) => queue.enqueue(cmd);
        await transport.connect();

        transport.send({ type: CommandType.MOVE, unitId: 1, target: { x: 10, y: 0, z: 10 }, tick: 1 });
        await transport.flush();
        await new Promise(r => setTimeout(r, 20));

        const commands = queue.flush(1);
        expect(commands.length).toBeGreaterThan(0);

        const saveResult = await storage.save('test-slot', {
            schemaVersion: 1,
            format: 'asterobia-save',
            state: {
                game: { units: [{ id: 1, position: { x: 10, y: 0, z: 10 } }] },
                simLoop: { tickCount: 1 },
                rng: { seed: 42, state: 100, callCount: 5 },
                entityIdCounter: 2
            }
        });
        expect(saveResult.success).toBe(true);

        const loadResult = await storage.load('test-slot');
        expect(loadResult.success).toBe(true);
        expect(loadResult.data.state.simLoop.tickCount).toBe(1);
    });
});
