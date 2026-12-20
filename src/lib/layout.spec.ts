import { describe, expect, it } from 'vitest'
import { clampCrop, innerRect, minZoom, placement, slotRects } from './layout'
import { createProject, defaultCrop, defaultStyle, sanitizeProject } from './project'

const style = { ...defaultStyle(), padding: 30, gap: 15, borderWidth: 10 }

describe('slotRects', () => {
	it('returns one 2x2 tile and five equal square tiles', () => {
		const rects = slotRects('top-left', style, 1080)
		expect(rects).toHaveLength(6)
		const cell = (1080 - 60 - 30) / 3
		expect(rects[0]).toEqual({ x: 30, y: 30, w: 2 * cell + 15, h: 2 * cell + 15 })
		for (const rect of rects.slice(1)) {
			expect(rect.w).toBeCloseTo(cell)
			expect(rect.h).toBeCloseTo(cell)
		}
	})

	it('places the small tiles in reading order around the big tile', () => {
		const rects = slotRects('bottom-right', style, 1080)
		const cell = (1080 - 60 - 30) / 3
		const at = (i: number) => 30 + i * (cell + 15)
		expect(rects[0].x).toBeCloseTo(at(1))
		expect(rects[0].y).toBeCloseTo(at(1))
		expect(rects.slice(1).map((r) => [r.x, r.y])).toEqual([
			[at(0), at(0)],
			[at(1), at(0)],
			[at(2), at(0)],
			[at(0), at(1)],
			[at(0), at(2)]
		])
	})

	it('scales with the output size', () => {
		const small = slotRects('top-right', style, 1080)
		const big = slotRects('top-right', style, 2160)
		big.forEach((rect, index) => {
			expect(rect.x).toBeCloseTo(small[index].x * 2)
			expect(rect.w).toBeCloseTo(small[index].w * 2)
		})
	})

	it('keeps the tiles inside the canvas without overlap', () => {
		const rects = slotRects('bottom-left', style, 1080)
		for (const rect of rects) {
			expect(rect.x + rect.w).toBeLessThanOrEqual(1080 - 30 + 1e-9)
			expect(rect.y + rect.h).toBeLessThanOrEqual(1080 - 30 + 1e-9)
		}
		const area = rects.reduce((sum, r) => sum + r.w * r.h, 0)
		const cell = (1080 - 60 - 30) / 3
		expect(area).toBeCloseTo((2 * cell + 15) ** 2 + 5 * cell * cell)
	})
})

describe('crop', () => {
	const frame = { x: 0, y: 0, w: 100, h: 100 }
	const landscape = { width: 3000, height: 2000 }

	it('covers the frame at zoom 1', () => {
		const place = placement(landscape, defaultCrop(), frame)
		expect(place.height).toBeCloseTo(100)
		expect(place.width).toBeCloseTo(150)
	})

	it('swaps the image size when rotated by 90 degrees', () => {
		const place = placement(landscape, { ...defaultCrop(), rotation: 90 }, frame)
		expect(place.width).toBeCloseTo(100)
		expect(place.height).toBeCloseTo(150)
	})

	it('limits the pan to the image edges', () => {
		const crop = clampCrop(landscape, { ...defaultCrop(), x: 1, y: 1 }, frame)
		expect(crop.x).toBeCloseTo(0.25)
		expect(crop.y).toBeCloseTo(0)
	})

	it('allows zoom down to "contain" and up to the maximum', () => {
		expect(minZoom(landscape, defaultCrop(), frame)).toBeCloseTo(2 / 3)
		expect(clampCrop(landscape, { ...defaultCrop(), zoom: 0.1 }, frame).zoom).toBeCloseTo(2 / 3)
		expect(clampCrop(landscape, { ...defaultCrop(), zoom: 100 }, frame).zoom).toBe(8)
	})

	it('removes the border from the image area', () => {
		const rect = slotRects('top-left', style, 1080)[1]
		const inner = innerRect(rect, style, 1080)
		expect(inner.w).toBeCloseTo(rect.w - 20)
		expect(inner.x).toBeCloseTo(rect.x + 10)
	})
})

describe('sanitizeProject', () => {
	const id = '11111111-1111-4111-8111-111111111111'
	const imageId = '22222222-2222-4222-8222-222222222222'
	const image = {
		id: imageId,
		key: `projects/${id}/images/${imageId}.jpg`,
		name: 'a.jpg',
		width: 10,
		height: 10
	}

	it('keeps valid data', () => {
		const project = createProject(id, 'Test')
		project.images.push(image)
		project.slots[2] = { imageId, crop: { zoom: 2, x: 0.1, y: -0.1, rotation: 90, flip: true } }
		expect(sanitizeProject(JSON.parse(JSON.stringify(project)), id)).toEqual(project)
	})

	it('rejects foreign keys, unknown images, duplicates and bad values', () => {
		const project = sanitizeProject(
			{
				name: '  ',
				big: 'middle',
				style: { gap: 999, background: 'red' },
				images: [image, { ...image, id: '33333333-3333-4333-8333-333333333333', key: '../x.jpg' }],
				slots: [
					{ imageId, crop: { zoom: 'x', rotation: 45 } },
					{ imageId },
					{ imageId: '44444444-4444-4444-8444-444444444444' }
				]
			},
			id
		)
		expect(project.name).toBe('Sans titre')
		expect(project.big).toBe('top-left')
		expect(project.style.gap).toBe(80)
		expect(project.style.background).toBe('#ffffff')
		expect(project.images).toHaveLength(1)
		expect(project.slots.map((slot) => slot.imageId)).toEqual([
			imageId,
			null,
			null,
			null,
			null,
			null
		])
		expect(project.slots[0].crop).toEqual(defaultCrop())
	})
})
