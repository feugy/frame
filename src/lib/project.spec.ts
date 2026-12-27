import { describe, expect, it } from 'vitest'
import {
	createProject,
	defaultCrop,
	defaultText,
	hasContent,
	imageKey,
	imageType,
	isImageKey,
	defaultLayout,
	isId,
	sameLayout,
	sanitizeProject,
	sanitizeTemplate,
	STARTER_TEMPLATES
} from './project'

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

	it('keeps the same image in several slots, each with its own crop', () => {
		const imageId = '0c6a3a1e-6b0d-4c55-9a43-6f1c2d3e4f50'
		const project = createProject(ID)
		project.images = [
			{ id: imageId, key: imageKey(ID, imageId), name: 'a.jpg', width: 800, height: 600 }
		]
		project.layers[0].slots[0] = { imageId, crop: { ...defaultCrop(), zoom: 2 } }
		project.layers[0].slots[1] = { imageId, crop: defaultCrop() }
		const [saved] = sanitizeProject(structuredClone(project), ID).layers
		expect(saved.slots[0]).toEqual({ imageId, crop: { ...defaultCrop(), zoom: 2 } })
		expect(saved.slots[1]).toEqual({ imageId, crop: defaultCrop() })
	})

	it('ignores the template link of an old project file', () => {
		const old = { ...createProject(ID), templateId: 'classic' }
		const project = sanitizeProject(old, ID)
		expect(project).not.toHaveProperty('templateId')
		expect(sameLayout(project.layers[0].layout, old.layers[0].layout)).toBe(true)
	})
})

describe('image keys', () => {
	const project = '11111111-1111-4111-8111-111111111111'
	const image = '22222222-2222-4222-8222-222222222222'

	it('keeps the transparency formats (WebP, PNG) beside JPEG', () => {
		for (const extension of ['jpg', 'webp', 'png'] as const) {
			const key = imageKey(project, image, extension)
			expect(isImageKey(key, project)).toBe(true)
		}
		expect(imageKey(project, image)).toMatch(/\.jpg$/)
		expect(isImageKey(`projects/${project}/images/${image}.gif`)).toBe(false)
		expect(isImageKey(imageKey(project, image, 'webp'), image)).toBe(false)
	})

	it('gives the content type of a key', () => {
		expect(imageType(imageKey(project, image))).toBe('image/jpeg')
		expect(imageType(imageKey(project, image, 'webp'))).toBe('image/webp')
		expect(imageType(imageKey(project, image, 'png'))).toBe('image/png')
		expect(imageType('a.gif')).toBeUndefined()
	})
})

describe('starter templates', () => {
	it('drops the format of an old template: the format is the one of the project', () => {
		const old = { name: 'Ancien', layout: { ...defaultLayout(), format: 'portrait', gap: 5 } }
		const template = sanitizeTemplate(old, STARTER_TEMPLATES[0].id)
		expect(template.layout).not.toHaveProperty('format')
		expect(template.layout.gap).toBe(5)
	})

	it('have valid and different ids', () => {
		const ids = STARTER_TEMPLATES.map((template) => template.id)
		expect(ids.every((id) => isId(id))).toBe(true)
		expect(new Set(ids).size).toBe(ids.length)
	})

	it('stay the same after validation, and cover each cell of the grid once', () => {
		for (const template of STARTER_TEMPLATES) {
			const saved = sanitizeTemplate(structuredClone(template), template.id)
			expect(saved.name).toBe(template.name)
			expect(sameLayout(saved.layout, template.layout)).toBe(true)
			const { columns, rows, areas } = template.layout
			const cells = areas.flatMap((area) =>
				Array.from({ length: area.cols * area.rows }, (_, i) => [
					area.col + (i % area.cols),
					area.row + Math.floor(i / area.cols)
				])
			)
			expect(cells).toHaveLength(columns * rows)
			expect(new Set(cells.map(([col, row]) => `${col},${row}`)).size).toBe(columns * rows)
		}
	})

	it('start with the layout of a new project', () => {
		expect(sameLayout(STARTER_TEMPLATES[0].layout, defaultLayout())).toBe(true)
	})
})

describe('slot color and text', () => {
	const withSlot = (slot: Record<string, unknown>) => {
		const project = createProject(ID) as unknown as {
			layers: { slots: Record<string, unknown>[] }[]
		}
		project.layers[0].slots[0] = { imageId: null, crop: defaultCrop(), ...slot }
		return sanitizeProject(project, ID).layers[0].slots[0]
	}

	it('keeps a valid color and a valid text', () => {
		const text = {
			...defaultText(),
			content: 'Été 2026',
			font: 'script' as const,
			size: 90,
			underline: true,
			strike: true,
			uppercase: true
		}
		const slot = withSlot({ fill: '#ff8800', text })
		expect(slot.fill).toBe('#ff8800')
		expect(slot.text).toEqual(text)
		expect(hasContent(slot)).toBe(true)
	})

	it('corrects the bad values, and drops an empty text or a bad color', () => {
		const slot = withSlot({
			fill: 'orange',
			text: {
				content: 'Titre',
				font: 'comic',
				size: 9999,
				color: 'red',
				align: 'justify',
				lineHeight: -1
			}
		})
		expect(slot).not.toHaveProperty('fill')
		expect(slot.text).toMatchObject({
			anchor: 'center',
			content: 'Titre',
			font: 'sans',
			size: 240,
			color: defaultText().color,
			align: 'center',
			lineHeight: 0.8
		})
		expect(withSlot({ text: { ...defaultText(), content: '   ' } })).not.toHaveProperty('text')
	})

	it('gives the default styles to an old text: no underline, no line through, no capitals', () => {
		const slot = withSlot({ text: { content: 'Titre', bold: true } })
		expect(slot.text).toMatchObject({
			bold: true,
			underline: false,
			strike: false,
			uppercase: false
		})
		expect(withSlot({ text: { content: 'Titre' } }).text?.bold).toBe(false)
	})

	it('keeps the colors with an alpha channel, and drops a transparent area color', () => {
		const slot = withSlot({ fill: '#FF880080', text: { content: 'Titre', color: '#11223344' } })
		expect(slot.fill).toBe('#ff880080')
		expect(slot.text?.color).toBe('#11223344')
		expect(withSlot({ fill: '#ff880000' })).not.toHaveProperty('fill')
		const project = createProject(ID)
		const [layer] = project.layers
		layer.layout = { ...layer.layout, background: '#ffffff00', borderColor: '#00000080' }
		const { layout } = sanitizeProject(JSON.parse(JSON.stringify(project)), ID).layers[0]
		expect([layout.background, layout.borderColor]).toEqual(['#ffffff00', '#00000080'])
	})

	it('keeps the old slot format when there is no color and no text', () => {
		expect(withSlot({})).toEqual({ imageId: null, crop: defaultCrop() })
		expect(hasContent(withSlot({}))).toBe(false)
	})
})
