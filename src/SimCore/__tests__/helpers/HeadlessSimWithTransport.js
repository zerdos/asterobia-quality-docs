/**
 * HeadlessSimWithTransport — Full pipeline headless sim for testing.
 *
 * Uses REAL: SimLoop, CommandQueue, LocalTransport, InputFactory, StateSurface.hashState
 * No Three.js dependencies.
 *
 * Extracted from r010-full-determinism.test.js for reuse by
 * MCP server and other test suites.
 */
import { SimLoop } from '../../runtime/SimLoop.js';
import { resetGlobalRNG, rngNext } from '../../runtime/SeededRNG.js';
import { resetEntityIdCounter, nextEntityId } from '../../runtime/IdGenerator.js';
import { CommandQueue, CommandType } from '../../runtime/CommandQueue.js';
import { LocalTransport } from '../../transport/LocalTransport.js';
import { InputFactory } from '../../runtime/InputFactory.js';
import { hashState } from '../../runtime/StateSurface.js';
import { HeadlessUnit } from './HeadlessUnit.js';

export class HeadlessSimWithTransport {
    constructor(seed) {
        this.seed = seed;
        this.units = [];
        this.selectedUnit = null;

        // REAL pipeline components
        this.commandQueue = new CommandQueue();
        this.transport = new LocalTransport();
        this.inputFactory = new InputFactory(this.transport);

        // Wire transport → commandQueue
        this.transport.onReceive = (cmd) => this.commandQueue.enqueue(cmd);
        this.transport.connect();

        // SimLoop
        this.simLoop = new SimLoop({ fixedDtMs: 50 });
        this.simLoop.onSimTick = (dt, tick) => this.simTick(dt, tick);

        // Hash tracking
        this.tickHashes = [];

        // Reset global state
        resetGlobalRNG(seed);
        resetEntityIdCounter();
    }

    serializeState() {
        return {
            tickCount: this.simLoop.tickCount,
            units: this.units.map(u => ({
                id: u.id,
                name: u.name,
                position: { ...u.position },
                quaternion: { ...u.quaternion },
                velocity: { ...u.velocity },
                velocityDirection: { ...u.velocityDirection },
                speed: u.speed,
                currentSpeed: u.currentSpeed,
                turnSpeed: u.turnSpeed,
                groundOffset: u.groundOffset,
                pathIndex: u.pathIndex,
                isFollowingPath: u.isFollowingPath,
                loopingEnabled: u.loopingEnabled,
                isPathClosed: u.isPathClosed,
                waypoints: u.waypoints.map(wp => ({
                    id: wp.id,
                    position: { ...wp.position },
                    logicalState: wp.logicalState
                })),
                targetWaypointId: u.targetWaypointId,
                lastWaypointId: u.lastWaypointId,
                commands: u.commands,
                currentCommandIndex: u.currentCommandIndex,
                health: u.health,
                maxHealth: u.maxHealth,
                shieldLevel: u.shieldLevel,
                disabled: u.disabled,
                pausedByCommand: u.pausedByCommand,
                waterState: u.waterState,
                isStuck: u.isStuck
            })),
            selectedUnitId: this.selectedUnit?.id ?? null
        };
    }

    simTick(dt, tickCount) {
        const commands = this.commandQueue.flush(tickCount);
        for (const cmd of commands) {
            this.executeCommand(cmd);
        }
        for (const unit of this.units) {
            unit.update(dt);
        }
        const state = this.serializeState();
        const hash = hashState(state);
        this.tickHashes.push({ tick: tickCount, hash });
    }

    executeCommand(cmd) {
        switch (cmd.type) {
            case 'SPAWN': {
                const id = nextEntityId();
                const unit = new HeadlessUnit(id);
                unit.position.x = cmd.x + rngNext() * 0.001;
                unit.position.y = cmd.y + rngNext() * 0.001;
                unit.position.z = cmd.z + rngNext() * 0.001;
                this.units.push(unit);
                break;
            }
            case CommandType.SELECT: {
                this.selectedUnit = this.units.find(u => u.id === cmd.unitId) || null;
                break;
            }
            case CommandType.DESELECT: {
                this.selectedUnit = null;
                break;
            }
            case CommandType.MOVE: {
                const unit = this.units.find(u => u.id === cmd.unitId);
                if (unit && cmd.position) {
                    unit.moveToPosition(cmd.position);
                }
                break;
            }
            case 'MOVE_DIR': {
                const unit = this.units.find(u => u.id === cmd.unitId);
                if (unit) {
                    unit.setDirection(cmd.dx, cmd.dy, cmd.dz);
                }
                break;
            }
            case 'STOP': {
                const unit = this.units.find(u => u.id === cmd.unitId);
                if (unit) {
                    unit.stop();
                }
                break;
            }
        }
    }

    sendCommand(command) {
        this.transport.send(command);
    }

    runTicks(numTicks) {
        const fixedDtMs = this.simLoop.fixedDtMs;
        let syntheticTime = fixedDtMs;
        for (let i = 0; i < numTicks; i++) {
            syntheticTime += fixedDtMs;
            this.simLoop.step(syntheticTime);
        }
    }

    getStateSnapshot() {
        return this.serializeState();
    }

    getFinalHash() {
        return hashState(this.serializeState());
    }

    reset() {
        this.units = [];
        this.selectedUnit = null;
        this.commandQueue.reset();
        this.tickHashes = [];
        this.simLoop.reset();
        resetGlobalRNG(this.seed);
        resetEntityIdCounter();
    }
}
