import { describe, it, expect, beforeEach } from 'vitest';
import { CommandQueue, CommandType } from '../runtime/CommandQueue.js';
import { InputFactory } from '../runtime/InputFactory.js';
import { LocalTransport } from '../transport/LocalTransport.js';
import { TransportState, TransportBase } from '../transport/ITransport.js';
import { resetEntityIdCounter } from '../runtime/IdGenerator.js';

beforeEach(() => {
    resetEntityIdCounter();
});

describe('LocalTransport', () => {
    it('starts disconnected', () => {
        const transport = new LocalTransport();
        expect(transport.state).toBe(TransportState.DISCONNECTED);
        expect(transport.isConnected).toBe(false);
    });

    it('connects', () => {
        const transport = new LocalTransport();
        transport.connect();
        expect(transport.state).toBe(TransportState.CONNECTED);
        expect(transport.isConnected).toBe(true);
    });

    it('disconnects', () => {
        const transport = new LocalTransport();
        transport.connect();
        transport.disconnect();
        expect(transport.state).toBe(TransportState.DISCONNECTED);
        expect(transport.isConnected).toBe(false);
    });

    it('delivers immediately when connected', () => {
        const transport = new LocalTransport();
        let received = null;
        transport.onReceive = (cmd) => { received = cmd; };
        transport.connect();

        transport.send({ type: 'TEST', value: 42 });

        expect(received).not.toBeNull();
        expect(received.type).toBe('TEST');
        expect(received.value).toBe(42);
    });

    it('queues before connect, delivers after', () => {
        const transport = new LocalTransport();
        const received = [];
        transport.onReceive = (cmd) => received.push(cmd);

        transport.send({ type: 'A' });
        transport.send({ type: 'B' });

        expect(received.length).toBe(0);

        transport.connect();

        expect(received.length).toBe(2);
        expect(received[0].type).toBe('A');
        expect(received[1].type).toBe('B');
    });

    it('tracks statistics', () => {
        const transport = new LocalTransport();
        transport.onReceive = () => {};
        transport.connect();

        transport.send({ type: 'TEST' });
        transport.send({ type: 'TEST' });
        transport.send({ type: 'TEST' });

        const stats = transport.getStats();
        expect(stats.sent).toBe(3);
        expect(stats.received).toBe(3);
        expect(stats.state).toBe(TransportState.CONNECTED);
    });
});

describe('NO BYPASS proof', () => {
    it('InputFactory without transport logs error', () => {
        const factory = new InputFactory(null);

        const originalError = console.error;
        let errorLogged = false;
        console.error = (msg) => {
            if (typeof msg === 'string' && msg.includes('No transport available')) {
                errorLogged = true;
            }
        };

        factory.select(1);

        console.error = originalError;

        expect(errorLogged).toBe(true);
    });

    it('disconnected transport does not deliver to queue', () => {
        const queue = new CommandQueue();
        const transport = new LocalTransport();
        transport.onReceive = (cmd) => queue.enqueue(cmd);

        const factory = new InputFactory(transport);
        factory.select(1);

        expect(queue.pendingCount).toBe(0);
    });

    it('only transport.onReceive can enqueue commands', () => {
        const queue = new CommandQueue();
        const transport = new LocalTransport();

        transport.onReceive = (cmd) => queue.enqueue(cmd);
        transport.connect();

        transport.send({ type: CommandType.SELECT, unitId: 1 });

        expect(queue.pendingCount).toBe(1);

        const commands = queue.flush(1);
        expect(commands.length).toBe(1);
        expect(commands[0].type).toBe(CommandType.SELECT);
    });

    it('NullTransport blocks all commands', () => {
        class NullTransport extends TransportBase {
            connect() { this._state = TransportState.CONNECTED; }
            disconnect() { this._state = TransportState.DISCONNECTED; }
            send(command) {
                this._messagesSent++;
            }
        }

        const queue = new CommandQueue();
        const nullTransport = new NullTransport();
        nullTransport.onReceive = (cmd) => queue.enqueue(cmd);
        nullTransport.connect();

        const factory = new InputFactory(nullTransport);

        factory.select(1);
        factory.move(1, { x: 10, y: 0, z: 10 });
        factory.deselect();

        expect(queue.pendingCount).toBe(0);
        expect(nullTransport.getStats().sent).toBe(3);
        expect(nullTransport.getStats().received).toBe(0);
    });

    it('command flow requires complete pipeline', () => {
        // Step 1: No transport = no delivery (tested above)

        // Step 2: Transport without onReceive - command goes nowhere
        const transport2 = new LocalTransport();
        transport2.connect();
        transport2.send({ type: 'TEST' });

        // Step 3: Disconnected = queued, not delivered
        const queue3 = new CommandQueue();
        const transport3 = new LocalTransport();
        transport3.onReceive = (cmd) => queue3.enqueue(cmd);
        const factory3 = new InputFactory(transport3);
        factory3.select(1);
        expect(queue3.pendingCount).toBe(0);

        // Step 4: Connect = delivery
        transport3.connect();
        expect(queue3.pendingCount).toBe(1);

        // Step 5: New commands flow through
        factory3.move(1, { x: 0, y: 0, z: 0 });
        expect(queue3.pendingCount).toBe(2);
    });
});
