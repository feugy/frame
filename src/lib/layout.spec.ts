import { describe, expect, it } from 'vitest'
import {
	areaRects,
	canvasSize,
	clampCrop,
	coverZoom,
	fitZoom,
	innerRect,
	minZoom,
	containZoom,
	mirrorCrop,
	placement,
	type Rect,
	rotateCrop
} from './layout'
import {
	areasWithBig,
	type Crop,
	createProject,
	defaultCrop,
	defaultLayout,
	type Layout,
	normalizeAngle,
	sanitizeProject,
	singleAreas
} from './project'

const layout = (change: Partial<Layout> = {}): Layout => ({
	...defaultLayout(),
	padding: 30,
	gap: 15,
	borderWidth: 10,
	...change
})

describe('areaRects', () => {
	it('returns one 2x2 area and five equal square areas for the classic layout', () => {
		const rects = areaRects(layout(), 1080)
		expect(rects).toHaveLength(6)
		const cell = (1080 - 60 - 30) / 3
		expect(rects[0]).toEqual({ x: 30, y: 30, w: 2 * cell + 15, h: 2 * cell + 15 })
		for (const rect of rects.slice(1)) {
			expect(rect.w).toBeCloseTo(cell)
			expect(rect.h).toBeCloseTo(cell)
		}
	})

	it('uses the format for the height and the grid size for the cells', () => {
		const portrait = layout({ format: 'portrait', columns: 4, rows: 2, areas: singleAreas(4, 2) })
		expect(canvasSize(portrait, 1080)).toEqual({ width: 1080, height: 1350 })
		const rects = areaRects(portrait, 1080)
		expect(rects).toHaveLength(8)
		expect(rects[0].w).toBeCloseTo((1080 - 60 - 45) / 4)
		expect(rects[0].h).toBeCloseTo((1350 - 60 - 15) / 2)
		const last = rects.at(-1)!
		expect(last.x + last.w).toBeCloseTo(1080 - 30)
		expect(last.y + last.h).toBeCloseTo(1350 - 30)
	})

	it('scales with the output width', () => {
		const small = areaRects(layout(), 1080)
		const big = areaRects(layout(), 2160)
		big.forEach((rect, index) => {
			expect(rect.x).toBeCloseTo(small[index].x * 2)
			expect(rect.w).toBeCloseTo(small[index].w * 2)
		})
	})

	it('keeps the areas inside the image, with the same total surface as the cells', () => {
		const value = layout({ areas: areasWithBig(3, 3, { col: 1, row: 1, cols: 2, rows: 2 }) })
		const rects = areaRects(value, 1080)
		for (const rect of rects) {
			expect(rect.x + rect.w).toBeLessThanOrEqual(1080 - 30 + 1e-9)
			expect(rect.y + rect.h).toBeLessThanOrEqual(1080 - 30 + 1e-9)
		}
		const area = rects.reduce((sum: number, rect: Rect) => sum + rect.w * rect.h, 0)
		const cell = (1080 - 60 - 30) / 3
		expect(area).toBeCloseTo((2 * cell + 15) ** 2 + 5 * cell * cell)
	})

	it('removes the border from the image area', () => {
		const rect = areaRects(layout(), 1080)[1]
		const inner = innerRect(rect, layout(), 1080)
		expect(inner.w).toBeCloseTo(rect.w - 20)
		expect(inner.x).toBeCloseTo(rect.x + 10)
	})
})

describe('coverZoom', () => {
	it('is 1 without rotation', () => {
		expect(coverZoom(layout())).toBeCloseTo(1)
	})

	it('grows the grid enough to fill the image at any angle', () => {
		expect(coverZoom(layout({ rotation: 45 }))).toBeCloseTo(Math.SQRT2)
		const portrait = layout({ format: 'portrait', rotation: 90 })
		// A 1080 x 1350 grid turned by 90° must grow to 1350 / 1080 in both directions.
		expect(coverZoom(portrait)).toBeCloseTo(1350 / 1080)
	})
})

describe('fitZoom', () => {
	it('is 1 without rotation, and keeps the turned grid inside the image', () => {
		expect(fitZoom(layout())).toBeCloseTo(1)
		expect(fitZoom(layout({ rotation: 45 }))).toBeCloseTo(1 / Math.SQRT2)
		expect(fitZoom(layout({ format: 'portrait', rotation: 90 }))).toBeCloseTo(1080 / 1350)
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

	it('allows zoom down to 10 % (under "contain") and up to the maximum', () => {
		expect(containZoom(landscape, defaultCrop(), frame)).toBeCloseTo(2 / 3)
		expect(minZoom(landscape, defaultCrop(), frame)).toBeCloseTo(0.1)
		expect(clampCrop(landscape, { ...defaultCrop(), zoom: 0.01 }, frame).zoom).toBeCloseTo(0.1)
		expect(clampCrop(landscape, { ...defaultCrop(), zoom: 100 }, frame).zoom).toBe(8)
	})

	it('keeps "contain" as the minimum for an image that needs less than 10 %', () => {
		const strip = { width: 4000, height: 100 }
		const contain = containZoom(strip, defaultCrop(), frame)
		expect(contain).toBeLessThan(0.1)
		expect(minZoom(strip, defaultCrop(), frame)).toBeCloseTo(contain)
	})

	it('keeps a small image inside its frame', () => {
		const crop = clampCrop(landscape, { ...defaultCrop(), zoom: 0.2, x: 5, y: -5 }, frame)
		// The center of the image, relative to the frame.
		const place = placement(landscape, crop, frame)
		expect(place.width).toBeCloseTo(30)
		expect(place.cx - place.width / 2).toBeGreaterThanOrEqual(-1e-9)
		expect(place.cy - place.height / 2).toBeGreaterThanOrEqual(-1e-9)
		expect(place.cx + place.width / 2).toBeLessThanOrEqual(frame.w + 1e-9)
		expect(place.cy + place.height / 2).toBeLessThanOrEqual(frame.h + 1e-9)
		expect(place.cx + place.width / 2).toBeCloseTo(frame.w)
	})

	it('covers a wide frame with a landscape image', () => {
		const wide = { x: 0, y: 0, w: 300, h: 100 }
		const place = placement(landscape, defaultCrop(), wide)
		expect(place.width).toBeCloseTo(300)
		expect(place.height).toBeCloseTo(200)
	})
})

describe('sanitizeProject', () => {
	const id = '11111111-1111-4111-8111-111111111111'
	const image = (n: number) => {
		const value = `${n}${n}${n}${n}${n}${n}${n}${n}-${n}${n}${n}${n}-4${n}${n}${n}-8${n}${n}${n}-${n}${n}${n}${n}${n}${n}${n}${n}${n}${n}${n}${n}`
		return {
			id: value,
			key: `projects/${id}/images/${value}.jpg`,
			name: `${n}.jpg`,
			width: 10,
			height: 10
		}
	}

	it('keeps valid data', () => {
		const project = createProject(id, 'Test')
		project.images.push(image(2))
		project.slots[2] = {
			imageId: image(2).id,
			crop: { zoom: 2, x: 0.1, y: -0.1, rotation: 90, flip: true, flipY: true }
		}
		project.layout = {
			...project.layout,
			rotation: 12,
			zoom: 1.4,
			x: 0.1,
			y: -0.2,
			format: 'portrait'
		}
		expect(sanitizeProject(JSON.parse(JSON.stringify(project)), id)).toEqual(project)
	})

	it('rejects foreign keys, unknown images, bad values and broken areas', () => {
		const project = sanitizeProject(
			{
				version: 2,
				name: '  ',
				layout: {
					columns: 9,
					rows: 2,
					gap: 999,
					background: 'red',
					zoom: 50,
					areas: [
						{ col: 0, row: 0, cols: 2, rows: 2 },
						{ col: 1, row: 1, cols: 1, rows: 1 },
						{ col: 5, row: 0, cols: 4, rows: 1 }
					]
				},
				images: [image(2), { ...image(3), key: '../x.jpg' }],
				slots: [
					{ imageId: image(2).id, crop: { zoom: 'x', rotation: 45 } },
					{ imageId: image(2).id },
					{ imageId: image(4).id }
				]
			},
			id
		)
		expect(project.name).toBe('Sans titre')
		expect(project.layout.columns).toBe(6)
		expect(project.layout.gap).toBe(80)
		expect(project.layout.background).toBe('#ffffff')
		expect(project.layout.zoom).toBe(4)
		// The overlapping and the out-of-grid areas become 1x1 areas.
		expect(project.layout.areas).toHaveLength(1 + 8)
		expect(project.layout.areas[0]).toEqual({ col: 0, row: 0, cols: 2, rows: 2 })
		expect(project.images).toHaveLength(1)
		expect(project.slots).toHaveLength(9)
		// The same image can be in two slots. The unknown image goes away.
		expect(project.slots.slice(0, 3).map((slot) => slot.imageId)).toEqual([
			image(2).id,
			image(2).id,
			null
		])
		expect(project.slots[0].crop).toEqual({ ...defaultCrop(), rotation: 45 })
	})

	it('converts a version 1 project and keeps each image in its area', () => {
		const images = [1, 2, 3, 4, 5, 6].map(image)
		const project = sanitizeProject(
			{
				version: 1,
				name: 'Ancien',
				big: 'bottom-right',
				style: { gap: 7, padding: 9, borderWidth: 3, radius: 5, background: '#000000' },
				images,
				// slots[0] was the big area, then the small areas in reading order.
				slots: images.map((item) => ({ imageId: item.id, crop: defaultCrop() }))
			},
			id
		)
		expect(project.version).toBe(2)
		expect(project.layout).toMatchObject({
			format: 'square',
			columns: 3,
			rows: 3,
			gap: 7,
			padding: 9
		})
		expect(project.layout.background).toBe('#000000')
		const big = project.layout.areas.findIndex((area) => area.cols === 2)
		expect(project.layout.areas[big]).toEqual({ col: 1, row: 1, cols: 2, rows: 2 })
		expect(project.slots[big].imageId).toBe(images[0].id)
		expect(project.slots.filter((_, index) => index !== big).map((slot) => slot.imageId)).toEqual(
			images.slice(1).map((item) => item.id)
		)
	})
})

describe('free rotation', () => {
	const frame = { x: 0, y: 0, w: 1, h: 1 }
	const images = [
		{ width: 3000, height: 2000 },
		{ width: 2000, height: 3000 },
		{ width: 1000, height: 1000 }
	]

	/** Position of a frame point in the image, in source pixels, relative to the image center. */
	function toImage(
		image: { width: number; height: number },
		crop: Crop,
		px: number,
		py: number,
		box = frame
	) {
		const place = placement(image, crop, box)
		const dx = px - place.cx
		const dy = py - place.cy
		const angle = (crop.rotation * Math.PI) / 180
		const u = (dx * Math.cos(angle) + dy * Math.sin(angle)) / place.scale
		const v = (-dx * Math.sin(angle) + dy * Math.cos(angle)) / place.scale
		return { u: crop.flip ? -u : u, v: crop.flipY ? -v : v }
	}

	it('normalizes angles to [-180, 180)', () => {
		expect(normalizeAngle(270)).toBe(-90)
		expect(normalizeAngle(180)).toBe(-180)
		expect(normalizeAngle(-190)).toBe(170)
		expect(normalizeAngle(360.04)).toBeCloseTo(0.04)
		expect(normalizeAngle(-0.001)).toBe(0)
	})

	it('never shows an empty corner when the image covers the frame', () => {
		let seed = 1
		const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
		const frames = [frame, { x: 0, y: 0, w: 1, h: 1.6 }, { x: 0, y: 0, w: 2.3, h: 1 }]
		for (let run = 0; run < 3000; run++) {
			const image = images[run % images.length]
			const box = frames[Math.floor(run / images.length) % frames.length]
			const crop = clampCrop(
				image,
				{
					zoom: 1 + random() * 3,
					x: (random() - 0.5) * 4,
					y: (random() - 0.5) * 4,
					rotation: normalizeAngle(random() * 360),
					flip: random() > 0.5,
					flipY: random() > 0.5
				},
				box
			)
			for (const [px, py] of [
				[0, 0],
				[box.w, 0],
				[0, box.h],
				[box.w, box.h]
			]) {
				const { u, v } = toImage(image, crop, px, py, box)
				expect(Math.abs(u)).toBeLessThanOrEqual(image.width / 2 + 1e-6)
				expect(Math.abs(v)).toBeLessThanOrEqual(image.height / 2 + 1e-6)
			}
		}
	})

	it('zooms a square image by sqrt(2) at 45 degrees, without free pan', () => {
		const image = images[2]
		const crop = clampCrop(image, { ...defaultCrop(), rotation: 45, x: 0.3, y: -0.2 })
		expect(placement(image, crop, frame).scale * image.width).toBeCloseTo(Math.SQRT2)
		expect(crop.x).toBeCloseTo(0)
		expect(crop.y).toBeCloseTo(0)
	})

	it('keeps the same image point at the frame center when it rotates', () => {
		const image = images[0]
		const start = clampCrop(image, { ...defaultCrop(), zoom: 3, x: 0.4, y: -0.3, rotation: 10 })
		const before = toImage(image, start, 0.5, 0.5)
		const turned = rotateCrop(image, start, 37)
		expect(turned.rotation).toBe(37)
		const after = toImage(image, turned, 0.5, 0.5)
		expect(after.u).toBeCloseTo(before.u)
		expect(after.v).toBeCloseTo(before.v)
	})

	it('mirrors the visible area and restores it with a second mirror', () => {
		const image = images[0]
		const start = clampCrop(image, { ...defaultCrop(), zoom: 2, x: 0.2, y: 0.1, rotation: 25 })
		const mirrored = mirrorCrop(image, start)
		expect(mirrored.flip).toBe(true)
		const before = toImage(image, start, 0.5, 0.5)
		const after = toImage(image, mirrored, 0.5, 0.5)
		// The same image point stays at the center: the visible area is mirrored, not moved.
		expect(after.u).toBeCloseTo(before.u)
		expect(after.v).toBeCloseTo(before.v)
		const back = mirrorCrop(image, mirrored)
		expect(back.x).toBeCloseTo(start.x)
		expect(back.y).toBeCloseTo(start.y)
		expect(back.flip).toBe(false)
	})

	it('mirrors vertically and keeps the same image point at the frame center', () => {
		const image = images[1]
		const start = clampCrop(image, { ...defaultCrop(), zoom: 2, x: -0.1, y: 0.2, rotation: -15 })
		const mirrored = mirrorCrop(image, start, frame, 'vertical')
		expect(mirrored.flipY).toBe(true)
		expect(mirrored.flip).toBe(false)
		expect(mirrored.rotation).toBe(-15)
		const before = toImage(image, start, 0.5, 0.5)
		const after = toImage(image, mirrored, 0.5, 0.5)
		expect(after.u).toBeCloseTo(before.u)
		expect(after.v).toBeCloseTo(before.v)
		const back = mirrorCrop(image, mirrored, frame, 'vertical')
		expect(back.x).toBeCloseTo(start.x)
		expect(back.y).toBeCloseTo(start.y)
		expect(back.flipY).toBe(false)
	})

	it('keeps 90 degree rotations equal to the previous behavior', () => {
		const image = images[0]
		const crop = clampCrop(image, { ...defaultCrop(), rotation: 90, y: 1 })
		const place = placement(image, crop, frame)
		expect(place.width).toBeCloseTo(1)
		expect(place.height).toBeCloseTo(1.5)
		expect(crop.y).toBeCloseTo(0.25)
	})
})
