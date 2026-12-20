import { describe, expect, it } from 'vitest'
import { createProject, defaultLayout, sameLayout, sanitizeProject } from './project'

const ID = '94710724-aed9-4c67-8009-eb944bed5557'

describe('sameLayout', () => {
	it('is true for a copy, also with the keys in an other order', () => {
		const layout = defaultLayout()
		const copy = Object.fromEntries(Object.entries(structuredClone(layout)).reverse())
		expect(sameLayout(layout, copy as typeof layout)).toBe(true)
	})

	it('is false when the style, an area or the global transform changes', () => {
		const layout = defaultLayout()
		expect(sameLayout(layout, { ...layout, gap: layout.gap + 1 })).toBe(false)
		expect(sameLayout(layout, { ...layout, background: '#000000' })).toBe(false)
		expect(sameLayout(layout, { ...layout, zoom: 1.5 })).toBe(false)
		const areas = structuredClone(layout.areas)
		areas[0] = { ...areas[0], cols: 1 }
		expect(sameLayout(layout, { ...layout, areas })).toBe(false)
		expect(sameLayout(layout, { ...layout, areas: layout.areas.slice(1) })).toBe(false)
	})
})

describe('project', () => {
	it('has no link to a template', () => {
		expect(createProject(ID)).not.toHaveProperty('templateId')
	})

	it('ignores the template link of an old project file', () => {
		const old = { ...createProject(ID), templateId: 'classic' }
		const project = sanitizeProject(old, ID)
		expect(project).not.toHaveProperty('templateId')
		expect(sameLayout(project.layout, old.layout)).toBe(true)
	})
})
