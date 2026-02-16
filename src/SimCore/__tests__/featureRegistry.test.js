import { describe, it, expect } from 'vitest';
import {
    FeatureRegistry,
    FEATURE_CATEGORIES,
    FEATURE_LANES,
    ID_MAP,
    resolveId
} from '../domain/FeatureRegistry.js';

describe('FeatureRegistry', () => {
    describe('Canonical IDs', () => {
        const expectedCanonicalIds = [
            'MOVE_ROLL',
            'OPTICAL_VISION',
            'WPN_SHOOT',
            'SHIELD_PASSIVE',
            'RESEARCH',
            'DESIGN',
            'PRODUCE_REPAIR',
            'RADAR',
            'SUBSURFACE_SCAN',
            'MATERA_MINING',
            'MATERA_TRANSPORT',
            'TERRAIN_SHAPING',
            'UNIT_CARRIER'
        ];

        it('has all 13 canonical feature IDs registered', () => {
            const allIds = FeatureRegistry.getAllIds();
            expect(allIds.length).toBe(13);
            for (const id of expectedCanonicalIds) {
                expect(FeatureRegistry.has(id)).toBe(true);
            }
        });

        it('each feature has required fields', () => {
            for (const id of expectedCanonicalIds) {
                const def = FeatureRegistry.get(id);
                expect(def).toBeDefined();
                expect(def.id).toBe(id);
                expect(typeof def.displayName).toBe('string');
                expect(typeof def.category).toBe('string');
                expect(typeof def.isPassive).toBe('boolean');
                expect(typeof def.version).toBe('number');
                expect(typeof def.status).toBe('string');
                expect(typeof def.maxLevel).toBe('number');
                expect(typeof def.lane).toBe('string');
            }
        });
    });

    describe('ID_MAP backward compatibility', () => {
        it('maps all old IDs to canonical IDs', () => {
            expect(ID_MAP['move']).toBe('MOVE_ROLL');
            expect(ID_MAP['vision']).toBe('OPTICAL_VISION');
            expect(ID_MAP['shot']).toBe('WPN_SHOOT');
            expect(ID_MAP['shield']).toBe('SHIELD_PASSIVE');
            expect(ID_MAP['research']).toBe('RESEARCH');
            expect(ID_MAP['design']).toBe('DESIGN');
            expect(ID_MAP['produce_repair']).toBe('PRODUCE_REPAIR');
            expect(ID_MAP['radar']).toBe('RADAR');
        });

        it('FeatureRegistry.get() resolves old IDs', () => {
            expect(FeatureRegistry.get('move').id).toBe('MOVE_ROLL');
            expect(FeatureRegistry.get('vision').id).toBe('OPTICAL_VISION');
            expect(FeatureRegistry.get('shot').id).toBe('WPN_SHOOT');
            expect(FeatureRegistry.get('shield').id).toBe('SHIELD_PASSIVE');
        });

        it('FeatureRegistry.has() resolves old IDs', () => {
            expect(FeatureRegistry.has('move')).toBe(true);
            expect(FeatureRegistry.has('vision')).toBe(true);
            expect(FeatureRegistry.has('shot')).toBe(true);
            expect(FeatureRegistry.has('radar')).toBe(true);
        });

        it('FeatureRegistry.isBuiltIn() resolves old IDs', () => {
            expect(FeatureRegistry.isBuiltIn('move')).toBe(true);
            expect(FeatureRegistry.isBuiltIn('shot')).toBe(true);
        });
    });

    describe('resolveId()', () => {
        it('resolves old IDs to canonical', () => {
            expect(resolveId('move')).toBe('MOVE_ROLL');
            expect(resolveId('vision')).toBe('OPTICAL_VISION');
            expect(resolveId('shot')).toBe('WPN_SHOOT');
        });

        it('returns canonical IDs unchanged', () => {
            expect(resolveId('MOVE_ROLL')).toBe('MOVE_ROLL');
            expect(resolveId('WPN_SHOOT')).toBe('WPN_SHOOT');
            expect(resolveId('SUBSURFACE_SCAN')).toBe('SUBSURFACE_SCAN');
        });

        it('returns unknown IDs unchanged', () => {
            expect(resolveId('unknown_feature')).toBe('unknown_feature');
            expect(resolveId('CUSTOM_MOD')).toBe('CUSTOM_MOD');
        });
    });

    describe('New features', () => {
        const newFeatureIds = [
            'SUBSURFACE_SCAN',
            'MATERA_MINING',
            'MATERA_TRANSPORT',
            'TERRAIN_SHAPING',
            'UNIT_CARRIER'
        ];

        it('all new features are registered', () => {
            for (const id of newFeatureIds) {
                expect(FeatureRegistry.has(id)).toBe(true);
            }
        });

        it('new features have LOCKED status', () => {
            for (const id of newFeatureIds) {
                const def = FeatureRegistry.get(id);
                expect(def.status).toBe('LOCKED');
            }
        });

        it('existing features have UNLOCKED status', () => {
            const existingIds = ['MOVE_ROLL', 'OPTICAL_VISION', 'WPN_SHOOT', 'SHIELD_PASSIVE',
                'RESEARCH', 'DESIGN', 'PRODUCE_REPAIR', 'RADAR'];
            for (const id of existingIds) {
                const def = FeatureRegistry.get(id);
                expect(def.status).toBe('UNLOCKED');
            }
        });
    });

    describe('Lane assignments', () => {
        it('MOVE_ROLL is LOCOMOTION lane', () => {
            expect(FeatureRegistry.get('MOVE_ROLL').lane).toBe(FEATURE_LANES.LOCOMOTION);
        });

        it('UNIT_CARRIER is LOCOMOTION lane', () => {
            expect(FeatureRegistry.get('UNIT_CARRIER').lane).toBe(FEATURE_LANES.LOCOMOTION);
        });

        it('WPN_SHOOT and SHIELD_PASSIVE are WEAPON lane', () => {
            expect(FeatureRegistry.get('WPN_SHOOT').lane).toBe(FEATURE_LANES.WEAPON);
            expect(FeatureRegistry.get('SHIELD_PASSIVE').lane).toBe(FEATURE_LANES.WEAPON);
        });

        it('OPTICAL_VISION, RADAR, SUBSURFACE_SCAN are PERCEPTION lane', () => {
            expect(FeatureRegistry.get('OPTICAL_VISION').lane).toBe(FEATURE_LANES.PERCEPTION);
            expect(FeatureRegistry.get('RADAR').lane).toBe(FEATURE_LANES.PERCEPTION);
            expect(FeatureRegistry.get('SUBSURFACE_SCAN').lane).toBe(FEATURE_LANES.PERCEPTION);
        });

        it('RDP and logistics features are TOOL lane', () => {
            expect(FeatureRegistry.get('RESEARCH').lane).toBe(FEATURE_LANES.TOOL);
            expect(FeatureRegistry.get('DESIGN').lane).toBe(FEATURE_LANES.TOOL);
            expect(FeatureRegistry.get('PRODUCE_REPAIR').lane).toBe(FEATURE_LANES.TOOL);
            expect(FeatureRegistry.get('MATERA_MINING').lane).toBe(FEATURE_LANES.TOOL);
            expect(FeatureRegistry.get('MATERA_TRANSPORT').lane).toBe(FEATURE_LANES.TOOL);
            expect(FeatureRegistry.get('TERRAIN_SHAPING').lane).toBe(FEATURE_LANES.TOOL);
        });

        it('getByLane returns correct features', () => {
            const locomotion = FeatureRegistry.getByLane('LOCOMOTION');
            expect(locomotion.map(f => f.id)).toContain('MOVE_ROLL');
            expect(locomotion.map(f => f.id)).toContain('UNIT_CARRIER');
            expect(locomotion.length).toBe(2);
        });
    });

    describe('Categories', () => {
        it('getByCategory returns correct features', () => {
            const combat = FeatureRegistry.getByCategory(FEATURE_CATEGORIES.COMBAT);
            expect(combat.map(f => f.id)).toContain('WPN_SHOOT');
            expect(combat.map(f => f.id)).toContain('SHIELD_PASSIVE');

            const logistics = FeatureRegistry.getByCategory(FEATURE_CATEGORIES.LOGISTICS);
            expect(logistics.length).toBe(4);
        });
    });

    describe('WPN_SHOOT sub-allocation keys', () => {
        it('has 4-axis subAllocKeys', () => {
            const wpn = FeatureRegistry.get('WPN_SHOOT');
            expect(wpn.subAllocKeys).toEqual(['power', 'rate', 'range', 'accuracy']);
        });

        it('getFeaturesWithSubAlloc returns only WPN_SHOOT', () => {
            const withSubAlloc = FeatureRegistry.getFeaturesWithSubAlloc();
            expect(withSubAlloc.length).toBe(1);
            expect(withSubAlloc[0].id).toBe('WPN_SHOOT');
        });
    });
});
