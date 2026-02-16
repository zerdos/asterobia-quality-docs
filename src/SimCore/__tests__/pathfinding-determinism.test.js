import { describe, it, expect } from 'vitest';

// Self-contained test — MinHeap + TestNavMesh (no Three.js deps)

class MinHeap {
    constructor() { this.heap = []; this.nodeIndex = new Map(); }
    isEmpty() { return this.heap.length === 0; }
    contains(node) { return this.nodeIndex.has(node); }
    push(node, priority) {
        const entry = { node, priority };
        this.heap.push(entry);
        this.nodeIndex.set(node, this.heap.length - 1);
        this._bubbleUp(this.heap.length - 1);
    }
    pop() {
        if (this.isEmpty()) return null;
        const min = this.heap[0];
        const last = this.heap.pop();
        this.nodeIndex.delete(min.node);
        if (!this.isEmpty()) {
            this.heap[0] = last;
            this.nodeIndex.set(last.node, 0);
            this._bubbleDown(0);
        }
        return min.node;
    }
    updatePriority(node, newPriority) {
        if (!this.nodeIndex.has(node)) return;
        const idx = this.nodeIndex.get(node);
        const oldPriority = this.heap[idx].priority;
        this.heap[idx].priority = newPriority;
        if (newPriority < oldPriority) this._bubbleUp(idx);
        else this._bubbleDown(idx);
    }
    _bubbleUp(idx) {
        while (idx > 0) {
            const parentIdx = Math.floor((idx - 1) / 2);
            if (this.heap[parentIdx].priority <= this.heap[idx].priority) break;
            this._swap(idx, parentIdx);
            idx = parentIdx;
        }
    }
    _bubbleDown(idx) {
        const length = this.heap.length;
        while (true) {
            const leftIdx = 2 * idx + 1;
            const rightIdx = 2 * idx + 2;
            let smallest = idx;
            if (leftIdx < length && this.heap[leftIdx].priority < this.heap[smallest].priority) smallest = leftIdx;
            if (rightIdx < length && this.heap[rightIdx].priority < this.heap[smallest].priority) smallest = rightIdx;
            if (smallest === idx) break;
            this._swap(idx, smallest);
            idx = smallest;
        }
    }
    _swap(i, j) {
        [this.heap[i], this.heap[j]] = [this.heap[j], this.heap[i]];
        this.nodeIndex.set(this.heap[i].node, i);
        this.nodeIndex.set(this.heap[j].node, j);
    }
}

class TestNavMesh {
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this.nodes = [];
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                this.nodes.push({ index: y * width + x, x, y, walkable: true, neighbors: [] });
            }
        }
        const dirs = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const idx = y * width + x;
                for (const [dy, dx] of dirs) {
                    const ny = y + dy, nx = x + dx;
                    if (ny >= 0 && ny < height && nx >= 0 && nx < width) {
                        this.nodes[idx].neighbors.push(ny * width + nx);
                    }
                }
            }
        }
    }
    addObstacle(x1, y1, x2, y2) {
        for (let y = y1; y <= y2; y++)
            for (let x = x1; x <= x2; x++)
                if (x >= 0 && x < this.width && y >= 0 && y < this.height)
                    this.nodes[y * this.width + x].walkable = false;
    }
    heuristic(a, b) {
        const nodeA = this.nodes[a], nodeB = this.nodes[b];
        return Math.sqrt((nodeA.x - nodeB.x) ** 2 + (nodeA.y - nodeB.y) ** 2);
    }
    findPath(startIdx, goalIdx) {
        if (startIdx === goalIdx) return { success: true, path: [startIdx] };
        if (!this.nodes[startIdx].walkable || !this.nodes[goalIdx].walkable)
            return { success: false, path: [], reason: 'Start or goal not walkable' };

        const openSet = new MinHeap();
        const cameFrom = new Map();
        const gScore = new Map();
        const fScore = new Map();
        const closedSet = new Set();

        gScore.set(startIdx, 0);
        fScore.set(startIdx, this.heuristic(startIdx, goalIdx));
        openSet.push(startIdx, fScore.get(startIdx));

        const maxIterations = this.nodes.length * 2;
        let iterations = 0;

        while (!openSet.isEmpty() && iterations < maxIterations) {
            iterations++;
            const current = openSet.pop();
            if (current === goalIdx) {
                const path = [current];
                let node = current;
                while (cameFrom.has(node)) { node = cameFrom.get(node); path.unshift(node); }
                return { success: true, path, iterations };
            }
            closedSet.add(current);
            for (const neighbor of this.nodes[current].neighbors) {
                if (closedSet.has(neighbor) || !this.nodes[neighbor].walkable) continue;
                const edgeCost = this.heuristic(current, neighbor);
                const tentativeG = gScore.get(current) + edgeCost;
                if (gScore.has(neighbor) && tentativeG >= gScore.get(neighbor)) continue;
                cameFrom.set(neighbor, current);
                gScore.set(neighbor, tentativeG);
                fScore.set(neighbor, tentativeG + this.heuristic(neighbor, goalIdx));
                if (!openSet.contains(neighbor)) openSet.push(neighbor, fScore.get(neighbor));
                else openSet.updatePriority(neighbor, fScore.get(neighbor));
            }
        }
        return { success: false, path: [], reason: 'No path found', iterations };
    }
}

describe('Pathfinding Determinism', () => {
    it('A* finds path on simple grid', () => {
        const mesh = new TestNavMesh(10, 10);
        const result = mesh.findPath(0, 99);
        expect(result.success).toBe(true);
        expect(result.path[0]).toBe(0);
        expect(result.path[result.path.length - 1]).toBe(99);
    });

    it('A* handles obstacles', () => {
        const mesh = new TestNavMesh(10, 10);
        mesh.addObstacle(4, 0, 4, 8);
        const result = mesh.findPath(0, 9);
        expect(result.success).toBe(true);
        for (const idx of result.path) {
            const x = idx % 10;
            const y = Math.floor(idx / 10);
            if (x === 4 && y <= 8) throw new Error(`Path contains obstacle (${x},${y})`);
        }
    });

    it('A* returns failure for blocked goal', () => {
        const mesh = new TestNavMesh(10, 10);
        mesh.nodes[99].walkable = false;
        const result = mesh.findPath(0, 99);
        expect(result.success).toBe(false);
    });

    it('100 identical runs produce identical paths', () => {
        const createMesh = () => {
            const mesh = new TestNavMesh(20, 20);
            mesh.addObstacle(5, 0, 5, 15);
            mesh.addObstacle(10, 5, 10, 19);
            mesh.addObstacle(15, 0, 15, 10);
            return mesh;
        };
        const baseline = createMesh().findPath(0, 399);
        expect(baseline.success).toBe(true);

        for (let i = 0; i < 100; i++) {
            const result = createMesh().findPath(0, 399);
            expect(result.success).toBe(baseline.success);
            expect(result.iterations).toBe(baseline.iterations);
            expect(result.path).toEqual(baseline.path);
        }
    });

    it('same obstacle pattern, same result regardless of call order', () => {
        const createMesh = () => {
            const mesh = new TestNavMesh(15, 15);
            mesh.addObstacle(3, 3, 3, 12);
            mesh.addObstacle(7, 0, 7, 9);
            mesh.addObstacle(11, 5, 11, 14);
            return mesh;
        };

        const mesh1 = createMesh();
        const paths1 = {
            a: mesh1.findPath(0, 224),
            b: mesh1.findPath(14, 210),
            c: mesh1.findPath(112, 0)
        };

        const mesh2 = createMesh();
        const paths2 = {
            a: mesh2.findPath(0, 224),
            b: mesh2.findPath(14, 210),
            c: mesh2.findPath(112, 0)
        };

        for (const key of Object.keys(paths1)) {
            expect(paths1[key].success).toBe(paths2[key].success);
            expect(paths1[key].path).toEqual(paths2[key].path);
        }
    });

    it('A* is synchronous (no Promise return)', () => {
        const mesh = new TestNavMesh(10, 10);
        const result = mesh.findPath(0, 99);
        expect(result && typeof result.then === 'function').toBe(false);
        expect(typeof result.success).toBe('boolean');
        expect(Array.isArray(result.path)).toBe(true);
    });

    it('same inputs = same iteration count', () => {
        const mesh = new TestNavMesh(20, 20);
        mesh.addObstacle(8, 0, 8, 18);
        const results = [];
        for (let i = 0; i < 50; i++) results.push(mesh.findPath(0, 399));
        const baseIterations = results[0].iterations;
        for (let i = 1; i < results.length; i++) {
            expect(results[i].iterations).toBe(baseIterations);
        }
    });
});
