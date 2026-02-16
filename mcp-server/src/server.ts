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
import { listFeatures } from './tools/list-features.js';
import { getFeature } from './tools/get-feature.js';
import { validateBlueprint } from './tools/validate-blueprint.js';
import { computeStats } from './tools/compute-stats.js';
import { createBlueprint } from './tools/create-blueprint.js';
import { compareStates } from './tools/compare-states.js';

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
      {
        name: 'list_features',
        description: 'List all feature definitions from the FeatureRegistry, optionally filtered by category',
        inputSchema: {
          type: 'object',
          properties: { category: { type: 'string', description: 'Filter by category (e.g. Combat, Movement, RDP, Sensors, Logistics)' } },
        },
      },
      {
        name: 'get_feature',
        description: 'Get full details of a single feature definition by ID',
        inputSchema: {
          type: 'object',
          properties: { featureId: { type: 'string', description: 'Feature ID (e.g. move, vision, shot, shield)' } },
          required: ['featureId'],
        },
      },
      {
        name: 'validate_blueprint',
        description: 'Validate a TypeBlueprint against game rules (allocations, design%, feature limits)',
        inputSchema: {
          type: 'object',
          properties: {
            blueprint: {
              type: 'object',
              description: 'Blueprint to validate',
              properties: {
                id: { type: 'string' },
                ownerId: { type: 'string' },
                name: { type: 'string' },
                designPct: { type: 'number' },
                allocations: { type: 'object' },
                subAllocations: { type: 'object' },
              },
              required: ['id', 'ownerId', 'name', 'designPct', 'allocations'],
            },
          },
          required: ['blueprint'],
        },
      },
      {
        name: 'compute_stats',
        description: 'Compute effective stats (move, vision, shot, shield) for a unit given type allocations and modifiers',
        inputSchema: {
          type: 'object',
          properties: {
            unitData: {
              type: 'object',
              description: 'Unit data with typeAllocation, featureCount, and optional modifiers',
              properties: {
                typeAllocation: { type: 'object', description: 'Feature allocations (e.g. { move: 0.5, vision: 0.5 })' },
                featureCount: { type: 'number', description: 'Number of features in the type' },
                featureTraining: { type: 'object' },
                unitTraining: { type: 'number' },
                tunedFeature: { type: 'string' },
                amortization: { type: 'number' },
                damage: { type: 'object' },
              },
              required: ['typeAllocation', 'featureCount'],
            },
          },
          required: ['unitData'],
        },
      },
      {
        name: 'create_blueprint',
        description: 'Create a new TypeBlueprint from allocations or a template (base_station, scout), returns serialized blueprint with validation',
        inputSchema: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Blueprint name' },
            designPct: { type: 'number', description: 'Design percentage (20, 40, ... 200)' },
            allocations: { type: 'object', description: 'Feature allocations (sum to 1.0)' },
            subAllocations: { type: 'object', description: 'Sub-allocations per feature' },
            template: { type: 'string', description: 'Use a preset template: base_station or scout' },
          },
          required: ['name'],
        },
      },
      {
        name: 'compare_states',
        description: 'Compare two saved state slots, or a saved slot vs current state',
        inputSchema: {
          type: 'object',
          properties: {
            slotA: { type: 'string', description: 'First save slot name' },
            slotB: { type: 'string', description: 'Second save slot name (omit to compare vs current state)' },
            positionEpsilon: { type: 'number', description: 'Position comparison tolerance (0 = exact match)' },
          },
          required: ['slotA'],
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

      case 'list_features': {
        return { content: [{ type: 'text', text: JSON.stringify(listFeatures(a.category as string | undefined), null, 2) }] };
      }

      case 'get_feature': {
        if (typeof a.featureId !== 'string') {
          return { content: [{ type: 'text', text: 'Error: featureId must be a string' }], isError: true };
        }
        return { content: [{ type: 'text', text: JSON.stringify(getFeature(a.featureId), null, 2) }] };
      }

      case 'validate_blueprint': {
        if (!a.blueprint || typeof a.blueprint !== 'object') {
          return { content: [{ type: 'text', text: 'Error: blueprint must be an object' }], isError: true };
        }
        return { content: [{ type: 'text', text: JSON.stringify(validateBlueprint(a.blueprint as any), null, 2) }] };
      }

      case 'compute_stats': {
        if (!a.unitData || typeof a.unitData !== 'object') {
          return { content: [{ type: 'text', text: 'Error: unitData must be an object' }], isError: true };
        }
        return { content: [{ type: 'text', text: JSON.stringify(computeStats(a.unitData as any), null, 2) }] };
      }

      case 'create_blueprint': {
        return { content: [{ type: 'text', text: JSON.stringify(createBlueprint(a as any), null, 2) }] };
      }

      case 'compare_states': {
        if (typeof a.slotA !== 'string') {
          return { content: [{ type: 'text', text: 'Error: slotA must be a string' }], isError: true };
        }
        return { content: [{ type: 'text', text: JSON.stringify(compareStates(sim, a.slotA, a.slotB as string | undefined, a.positionEpsilon as number | undefined), null, 2) }] };
      }

      default:
        return { content: [{ type: 'text', text: `Unknown tool: ${name}` }], isError: true };
    }
  });

  return { server, sim };
}
