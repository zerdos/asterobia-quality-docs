/**
 * HeadlessSim — Full pipeline headless simulation for MCP server.
 *
 * Uses REAL: SimLoop, CommandQueue, LocalTransport, InputFactory, StateSurface.hashState
 * No Three.js dependencies.
 */
import { SimLoop } from '../../../src/SimCore/runtime/SimLoop.js';
import { resetGlobalRNG, rngNext, getGlobalRNG } from '../../../src/SimCore/runtime/SeededRNG.js';
import { resetEntityIdCounter, nextEntityId, peekEntityId } from '../../../src/SimCore/runtime/IdGenerator.js';
import { CommandQueue, CommandType } from '../../../src/SimCore/runtime/CommandQueue.js';
import { LocalTransport } from '../../../src/SimCore/transport/LocalTransport.js';
import { InputFactory } from '../../../src/SimCore/runtime/InputFactory.js';
import { hashState } from '../../../src/SimCore/runtime/StateSurface.js';
import { HeadlessUnit } from './headless-unit.js';
import type { UnitState, Vec3 } from './headless-unit.js';

export { CommandType };

export interface SimState {
  tickCount: number;
  units: UnitState[];
  selectedUnitId: number | null;
}

export interface TickHash {
  tick: number;
  hash: string;
}

export interface SaveSlot {
  state: SimState;
  rngState: { seed: number; state: number; callCount: number };
  entityIdCounter: number;
  hash: string;
  savedAt: string;
}

export class HeadlessSim {
  seed: number;
  units: HeadlessUnit[];
  selectedUnit: HeadlessUnit | null;
  commandQueue: CommandQueue;
  transport: LocalTransport;
  inputFactory: InputFactory;
  simLoop: SimLoop;
  tickHashes: TickHash[];
  private saves: Map<string, SaveSlot>;
  private syntheticTime: number;

  constructor(seed: number) {
    this.seed = seed;
    this.units = [];
    this.selectedUnit = null;

    this.commandQueue = new CommandQueue();
    this.transport = new LocalTransport();
    this.inputFactory = new InputFactory(this.transport);

    this.transport.onReceive = (cmd: Record<string, unknown>) => this.commandQueue.enqueue(cmd);
    this.transport.connect();

    this.simLoop = new SimLoop({ fixedDtMs: 50 });
    this.simLoop.onSimTick = (dt: number, tick: number) => this.simTick(dt, tick);

    this.tickHashes = [];
    this.saves = new Map();
    this.syntheticTime = 0;

    resetGlobalRNG(seed);
    resetEntityIdCounter();
  }

  serializeState(): SimState {
    return {
      tickCount: this.simLoop.tickCount,
      units: this.units.map(u => u.serialize()),
      selectedUnitId: this.selectedUnit?.id ?? null,
    };
  }

  simTick(dt: number, tickCount: number): void {
    const commands = this.commandQueue.flush(tickCount) as Record<string, unknown>[];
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

  executeCommand(cmd: Record<string, unknown>): void {
    switch (cmd.type) {
      case 'SPAWN': {
        const id = nextEntityId();
        const unit = new HeadlessUnit(id);
        unit.position.x = (cmd.x as number) + rngNext() * 0.001;
        unit.position.y = (cmd.y as number) + rngNext() * 0.001;
        unit.position.z = (cmd.z as number) + rngNext() * 0.001;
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
          unit.moveToPosition(cmd.position as Vec3);
        }
        break;
      }
      case 'MOVE_DIR': {
        const unit = this.units.find(u => u.id === cmd.unitId);
        if (unit) {
          unit.setDirection(cmd.dx as number, cmd.dy as number, cmd.dz as number);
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

  sendCommand(command: Record<string, unknown>): void {
    this.transport.send(command);
  }

  runTicks(numTicks: number): void {
    const fixedDtMs = this.simLoop.fixedDtMs;
    // First-ever call: send an init frame so SimLoop records lastFrameMs
    if (this.syntheticTime === 0) {
      this.syntheticTime = fixedDtMs;
      this.simLoop.step(this.syntheticTime);
    }
    for (let i = 0; i < numTicks; i++) {
      this.syntheticTime += fixedDtMs;
      this.simLoop.step(this.syntheticTime);
    }
  }

  getStateSnapshot(): SimState {
    return this.serializeState();
  }

  getHash(): string {
    return hashState(this.serializeState());
  }

  getRngState(): { seed: number; state: number; callCount: number } {
    return getGlobalRNG().getState();
  }

  getEntityIdCounter(): number {
    return peekEntityId();
  }

  // Save/Load
  saveState(slotName: string): SaveSlot {
    const state = this.serializeState();
    const slot: SaveSlot = {
      state,
      rngState: getGlobalRNG().getState(),
      entityIdCounter: peekEntityId(),
      hash: hashState(state),
      savedAt: new Date().toISOString(),
    };
    this.saves.set(slotName, JSON.parse(JSON.stringify(slot)));
    return slot;
  }

  loadState(slotName: string): SaveSlot | null {
    const slot = this.saves.get(slotName);
    if (!slot) return null;

    const data: SaveSlot = JSON.parse(JSON.stringify(slot));

    // Restore RNG
    getGlobalRNG().setState(data.rngState);

    // Restore entity ID counter
    resetEntityIdCounter();
    // Advance counter to saved value
    while (peekEntityId() < data.entityIdCounter) {
      nextEntityId();
    }

    // Restore units
    this.units = [];
    for (const unitData of data.state.units) {
      const unit = new HeadlessUnit(unitData.id);
      unit.name = unitData.name;
      unit.position = { ...unitData.position };
      unit.quaternion = { ...unitData.quaternion };
      unit.velocity = { ...unitData.velocity };
      unit.velocityDirection = { ...unitData.velocityDirection };
      unit.speed = unitData.speed;
      unit.currentSpeed = unitData.currentSpeed;
      unit.health = unitData.health;
      unit.maxHealth = unitData.maxHealth;
      this.units.push(unit);
    }

    // Restore sim loop tick and reset frame timing
    this.simLoop.setState({ tickCount: data.state.tickCount, accumulatorMs: 0 });
    this.syntheticTime = 0;

    // Restore selection
    if (data.state.selectedUnitId != null) {
      this.selectedUnit = this.units.find(u => u.id === data.state.selectedUnitId) || null;
    } else {
      this.selectedUnit = null;
    }

    return data;
  }

  getSaveSlots(): string[] {
    return Array.from(this.saves.keys());
  }

  reset(): void {
    this.units = [];
    this.selectedUnit = null;
    this.commandQueue.reset();
    this.tickHashes = [];
    this.simLoop.reset();
    this.syntheticTime = 0;
    resetGlobalRNG(this.seed);
    resetEntityIdCounter();
  }
}
