/**
 * MCP Server — SimCore debugging tools.
 * 10 tools for inspecting and controlling the headless simulation.
 */
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { HeadlessSim } from './sim/headless-sim.js';
import { getSimState } from './tools/get-sim-state.js';
import { getUnits } from './tools/get-units.js';
import { getUnit } from './tools/get-unit.js';
import { injectCommand } from './tools/inject-command.js';
import { stepSimulation } from './tools/step-simulation.js';
import { verifyDeterminism } from './tools/verify-determinism.js';
import { getCommandQueue } from './tools/get-command-queue.js';
import { hashSimState } from './tools/hash-state.js';
import { saveState } from './tools/save-state.js';
import { loadState } from './tools/load-state.js';

const DEFAULT_SEED = 42;

export function createServer(): { server: Server; sim: HeadlessSim } {
  const sim = new HeadlessSim(DEFAULT_SEED);

  const server = new Server(
    { name: 'asterobia-simcore', version: '1.0.0' },
    { capabilities: { tools: {} } }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: 'get_sim_state',
        description: 'Get current simulation state: tick, unit count, RNG state, hash',
        inputSchema: { type: 'object', properties: {} },
      },
      {
        name: 'get_units',
        description: 'Get serialized state of all units',
        inputSchema: { type: 'object', properties: {} },
      },
      {
        name: 'get_unit',
        description: 'Get a single unit by ID',
        inputSchema: {
          type: 'object',
          properties: { unitId: { type: 'number', description: 'Unit ID' } },
          required: ['unitId'],
        },
      },
      {
        name: 'inject_command',
        description: 'Send a command through the pipeline (SPAWN, MOVE, STOP, etc.)',
        inputSchema: {
          type: 'object',
          properties: {
            command: {
              type: 'object',
              description: 'Command object with type and payload',
              properties: { type: { type: 'string' } },
              required: ['type'],
            },
            scheduledTick: { type: 'number', description: 'Tick to execute (optional)' },
          },
          required: ['command'],
        },
      },
      {
        name: 'step_simulation',
        description: 'Advance the simulation by N ticks',
        inputSchema: {
          type: 'object',
          properties: { ticks: { type: 'number', description: 'Number of ticks to advance' } },
          required: ['ticks'],
        },
      },
      {
        name: 'verify_determinism',
        description: 'Run dual-sim comparison to verify deterministic behavior',
        inputSchema: {
          type: 'object',
          properties: {
            seed: { type: 'number', description: 'RNG seed' },
            ticks: { type: 'number', description: 'Number of ticks' },
            commands: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  tick: { type: 'number' },
                  command: { type: 'object' },
                },
              },
              description: 'Command script: [{tick, command}]',
            },
          },
          required: ['seed', 'ticks', 'commands'],
        },
      },
      {
        name: 'get_command_queue',
        description: 'Get pending and recent history from command queue',
        inputSchema: { type: 'object', properties: {} },
      },
      {
        name: 'hash_state',
        description: 'Get deterministic hash of current simulation state',
        inputSchema: { type: 'object', properties: {} },
      },
      {
        name: 'save_state',
        description: 'Save current simulation state to an in-memory slot',
        inputSchema: {
          type: 'object',
          properties: { slotName: { type: 'string', description: 'Save slot name' } },
          required: ['slotName'],
        },
      },
      {
        name: 'load_state',
        description: 'Restore simulation state from a saved slot',
        inputSchema: {
          type: 'object',
          properties: { slotName: { type: 'string', description: 'Save slot name' } },
          required: ['slotName'],
        },
      },
    ],
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    const a = (args ?? {}) as Record<string, unknown>;

    switch (name) {
      case 'get_sim_state':
        return { content: [{ type: 'text', text: JSON.stringify(getSimState(sim), null, 2) }] };

      case 'get_units':
        return { content: [{ type: 'text', text: JSON.stringify(getUnits(sim), null, 2) }] };

      case 'get_unit': {
        if (typeof a.unitId !== 'number') {
          return { content: [{ type: 'text', text: 'Error: unitId must be a number' }], isError: true };
        }
        return { content: [{ type: 'text', text: JSON.stringify(getUnit(sim, a.unitId), null, 2) }] };
      }

      case 'inject_command': {
        if (!a.command || typeof a.command !== 'object') {
          return { content: [{ type: 'text', text: 'Error: command must be an object with a type field' }], isError: true };
        }
        return {
          content: [{
            type: 'text',
            text: JSON.stringify(
              injectCommand(sim, a.command as { type: string; [key: string]: unknown }, a.scheduledTick as number | undefined),
              null, 2
            ),
          }],
        };
      }

      case 'step_simulation': {
        if (typeof a.ticks !== 'number') {
          return { content: [{ type: 'text', text: 'Error: ticks must be a number' }], isError: true };
        }
        return { content: [{ type: 'text', text: JSON.stringify(stepSimulation(sim, a.ticks), null, 2) }] };
      }

      case 'verify_determinism': {
        if (typeof a.seed !== 'number' || typeof a.ticks !== 'number' || !Array.isArray(a.commands)) {
          return { content: [{ type: 'text', text: 'Error: seed (number), ticks (number), and commands (array) are required' }], isError: true };
        }
        return {
          content: [{
            type: 'text',
            text: JSON.stringify(
              verifyDeterminism(a.seed, a.ticks, a.commands as Array<{tick: number; command: Record<string, unknown>}>),
              null, 2
            ),
          }],
        };
      }

      case 'get_command_queue':
        return { content: [{ type: 'text', text: JSON.stringify(getCommandQueue(sim), null, 2) }] };

      case 'hash_state':
        return { content: [{ type: 'text', text: JSON.stringify(hashSimState(sim), null, 2) }] };

      case 'save_state': {
        if (typeof a.slotName !== 'string') {
          return { content: [{ type: 'text', text: 'Error: slotName must be a string' }], isError: true };
        }
        return { content: [{ type: 'text', text: JSON.stringify(saveState(sim, a.slotName), null, 2) }] };
      }

      case 'load_state': {
        if (typeof a.slotName !== 'string') {
          return { content: [{ type: 'text', text: 'Error: slotName must be a string' }], isError: true };
        }
        return { content: [{ type: 'text', text: JSON.stringify(loadState(sim, a.slotName), null, 2) }] };
      }

      default:
        return { content: [{ type: 'text', text: `Unknown tool: ${name}` }], isError: true };
    }
  });

  return { server, sim };
}
