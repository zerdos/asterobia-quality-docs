/**
 * HeadlessUnit — Minimal unit state for headless testing.
 * No Three.js, no rendering — pure authoritative state.
 *
 * Extracted from r010-full-determinism.test.js for reuse by
 * MCP server and other test suites.
 */
export class HeadlessUnit {
    constructor(id) {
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

    update(dt) {
        this.position.x += this.velocity.x * this.speed * dt;
        this.position.y += this.velocity.y * this.speed * dt;
        this.position.z += this.velocity.z * this.speed * dt;
        this.currentSpeed = Math.sqrt(
            this.velocity.x ** 2 + this.velocity.y ** 2 + this.velocity.z ** 2
        ) * this.speed;
    }

    setDirection(dx, dy, dz) {
        const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (len > 0) {
            this.velocity.x = dx / len;
            this.velocity.y = dy / len;
            this.velocity.z = dz / len;
            this.velocityDirection = { ...this.velocity };
        }
    }

    stop() {
        this.velocity = { x: 0, y: 0, z: 0 };
        this.currentSpeed = 0;
    }

    moveToPosition(target) {
        const dx = target.x - this.position.x;
        const dy = target.y - this.position.y;
        const dz = target.z - this.position.z;
        this.setDirection(dx, dy, dz);
    }

    getState() {
        return {
            id: this.id,
            position: { ...this.position },
            velocity: { ...this.velocity }
        };
    }
}
