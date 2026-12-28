import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { FeatureDefinition } from './core/feature';
import { resolveSettings } from './settings';

function feature(overrides: Partial<FeatureDefinition> & { id: string }): FeatureDefinition {
	return {
		name: overrides.id,
		description: '',
		create: () => {
			throw new Error('not used');
		},
		...overrides,
	};
}

describe('resolveSettings', () => {
	it('switches features on by default', () => {
		const result = resolveSettings(null, [feature({ id: 'a' })]);
		assert.equal(result.features.a?.enabled, true);
	});

	it('switches a feature off by default only when it asks to', () => {
		const result = resolveSettings(null, [feature({ id: 'a', defaultEnabled: false })]);
		assert.equal(result.features.a?.enabled, false);
	});

	it('fills in the default settings', () => {
		const result = resolveSettings(null, [
			feature({ id: 'a', defaultSettings: { size: 3, label: 'x' } }),
		]);
		assert.deepEqual(result.features.a?.settings, { size: 3, label: 'x' });
	});

	it('keeps what the user saved, and adds settings that are new', () => {
		const result = resolveSettings(
			{ features: { a: { enabled: false, settings: { size: 9 } } } },
			[feature({ id: 'a', defaultSettings: { size: 3, label: 'x' } })],
		);
		assert.equal(result.features.a?.enabled, false);
		assert.deepEqual(result.features.a?.settings, { size: 9, label: 'x' });
	});

	it('keeps the state of a feature that no longer exists', () => {
		const saved = { features: { gone: { enabled: true, settings: { k: 1 } } } };
		const result = resolveSettings(saved, [feature({ id: 'a' })]);
		assert.deepEqual(result.features.gone, { enabled: true, settings: { k: 1 } });
	});

	it('does not change the data it was given', () => {
		const saved = { features: { a: { enabled: true, settings: { size: 9 } } } };
		resolveSettings(saved, [feature({ id: 'a', defaultSettings: { label: 'x' } })]);
		assert.deepEqual(saved.features.a.settings, { size: 9 });
	});
});
