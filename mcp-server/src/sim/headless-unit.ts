/**
 * HeadlessUnit — Minimal unit for MCP server simulation.
 * No Three.js, no rendering — pure authoritative state.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface WaypointData {
  id: number;
  position: Vec3;
  logicalState: string;
}

export interface UnitState {
  id: number;
  name: string;
  position: Vec3;
  quaternion: Quat;
  velocity: Vec3;
  velocityDirection: Vec3;
  speed: number;
  currentSpeed: number;
  turnSpeed: number;
  groundOffset: number;
  pathIndex: number;
  isFollowingPath: boolean;
  loopingEnabled: boolean;
  isPathClosed: boolean;
  waypoints: WaypointData[];
  targetWaypointId: number | null;
  lastWaypointId: number | null;
  commands: unknown[];
  currentCommandIndex: number;
  health: number;
  maxHealth: number;
  shieldLevel: number;
  disabled: boolean;
  pausedByCommand: boolean;
  waterState: string;
  isStuck: boolean;
}

export class HeadlessUnit {
  id: number;
  name: string;
  position: Vec3;
  quaternion: Quat;
  velocity: Vec3;
  velocityDirection: Vec3;
  speed: number;
  currentSpeed: number;
  turnSpeed: number;
  groundOffset: number;
  pathIndex: number;
  isFollowingPath: boolean;
  loopingEnabled: boolean;
  isPathClosed: boolean;
  waypoints: WaypointData[];
  targetWaypointId: number | null;
  lastWaypointId: number | null;
  commands: unknown[];
  currentCommandIndex: number;
  health: number;
  maxHealth: number;
  shieldLevel: number;
  disabled: boolean;
  pausedByCommand: boolean;
  waterState: string;
  isStuck: boolean;

  constructor(id: number) {
    this.id = id;
    this.name = `Unit_${id}`;
    this.position = { x: 0, y: 10, z: 0 };
    this.quaternion = { x: 0, y: 0, z: 0, w: 1 };
    this.velocity = { x: 0, y: 0, z: 0 };
    this.velocityDirection = { x: 0, y: 0, z: 0 };
    this.speed = 5.0;
    this.currentSpeed = 0;
    this.turnSpeed = 2.0;
    this.groundOffset = 0.22;
    this.pathIndex = 0;
    this.isFollowingPath = false;
    this.loopingEnabled = false;
    this.isPathClosed = false;
    this.waypoints = [];
    this.targetWaypointId = null;
    this.lastWaypointId = null;
    this.commands = [];
    this.currentCommandIndex = 0;
    this.health = 100;
    this.maxHealth = 100;
    this.shieldLevel = 0;
    this.disabled = false;
    this.pausedByCommand = false;
    this.waterState = 'normal';
    this.isStuck = false;
  }

  update(dt: number): void {
    this.position.x += this.velocity.x * this.speed * dt;
    this.position.y += this.velocity.y * this.speed * dt;
    this.position.z += this.velocity.z * this.speed * dt;
    this.currentSpeed = Math.sqrt(
      this.velocity.x ** 2 + this.velocity.y ** 2 + this.velocity.z ** 2
    ) * this.speed;
  }

  setDirection(dx: number, dy: number, dz: number): void {
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len > 0) {
      this.velocity.x = dx / len;
      this.velocity.y = dy / len;
      this.velocity.z = dz / len;
      this.velocityDirection = { ...this.velocity };
    }
  }

  stop(): void {
    this.velocity = { x: 0, y: 0, z: 0 };
    this.currentSpeed = 0;
  }

  moveToPosition(target: Vec3): void {
    const dx = target.x - this.position.x;
    const dy = target.y - this.position.y;
    const dz = target.z - this.position.z;
    this.setDirection(dx, dy, dz);
  }

  serialize(): UnitState {
    return {
      id: this.id,
      name: this.name,
      position: { ...this.position },
      quaternion: { ...this.quaternion },
      velocity: { ...this.velocity },
      velocityDirection: { ...this.velocityDirection },
      speed: this.speed,
      currentSpeed: this.currentSpeed,
      turnSpeed: this.turnSpeed,
      groundOffset: this.groundOffset,
      pathIndex: this.pathIndex,
      isFollowingPath: this.isFollowingPath,
      loopingEnabled: this.loopingEnabled,
      isPathClosed: this.isPathClosed,
      waypoints: this.waypoints.map(wp => ({
        id: wp.id,
        position: { ...wp.position },
        logicalState: wp.logicalState,
      })),
      targetWaypointId: this.targetWaypointId,
      lastWaypointId: this.lastWaypointId,
      commands: this.commands,
      currentCommandIndex: this.currentCommandIndex,
      health: this.health,
      maxHealth: this.maxHealth,
      shieldLevel: this.shieldLevel,
      disabled: this.disabled,
      pausedByCommand: this.pausedByCommand,
      waterState: this.waterState,
      isStuck: this.isStuck,
    };
  }
}
