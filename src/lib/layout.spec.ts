import { describe, expect, it } from 'vitest'
import {
	areaAtPoint,
	areaRects,
	canvasSize,
	clampCrop,
	coverZoom,
	fitZoom,
	gridOutline,
	growPolygon,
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
	createLayer,
	createProject,
	freeLayerColor,
	LAYER_COLORS,
	defaultCrop,
	defaultLayout,
	type Layout,
	MAX_LAYERS,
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
		const rects = areaRects(layout(), 'square', 1080)
		expect(rects).toHaveLength(6)
		const cell = (1080 - 60 - 30) / 3
		expect(rects[0]).toEqual({ x: 30, y: 30, w: 2 * cell + 15, h: 2 * cell + 15 })
		for (const rect of rects.slice(1)) {
			expect(rect.w).toBeCloseTo(cell)
			expect(rect.h).toBeCloseTo(cell)
		}
	})

	it('uses the format for the height and the grid size for the cells', () => {
		const portrait = layout({ columns: 4, rows: 2, areas: singleAreas(4, 2) })
		expect(canvasSize('portrait', 1080)).toEqual({ width: 1080, height: 1350 })
		const rects = areaRects(portrait, 'portrait', 1080)
		expect(rects).toHaveLength(8)
		expect(rects[0].w).toBeCloseTo((1080 - 60 - 45) / 4)
		expect(rects[0].h).toBeCloseTo((1350 - 60 - 15) / 2)
		const last = rects.at(-1)!
		expect(last.x + last.w).toBeCloseTo(1080 - 30)
		expect(last.y + last.h).toBeCloseTo(1350 - 30)
	})

	it('scales with the output width', () => {
		const small = areaRects(layout(), 'square', 1080)
		const big = areaRects(layout(), 'square', 2160)
		big.forEach((rect, index) => {
			expect(rect.x).toBeCloseTo(small[index].x * 2)
			expect(rect.w).toBeCloseTo(small[index].w * 2)
		})
	})

	it('keeps the areas inside the image, with the same total surface as the cells', () => {
		const value = layout({ areas: areasWithBig(3, 3, { col: 1, row: 1, cols: 2, rows: 2 }) })
		const rects = areaRects(value, 'square', 1080)
		for (const rect of rects) {
			expect(rect.x + rect.w).toBeLessThanOrEqual(1080 - 30 + 1e-9)
			expect(rect.y + rect.h).toBeLessThanOrEqual(1080 - 30 + 1e-9)
		}
		const area = rects.reduce((sum: number, rect: Rect) => sum + rect.w * rect.h, 0)
		const cell = (1080 - 60 - 30) / 3
		expect(area).toBeCloseTo((2 * cell + 15) ** 2 + 5 * cell * cell)
	})

	it('removes the border from the image area', () => {
		const rect = areaRects(layout(), 'square', 1080)[1]
		const inner = innerRect(rect, layout(), 1080)
		expect(inner.w).toBeCloseTo(rect.w - 20)
		expect(inner.x).toBeCloseTo(rect.x + 10)
	})
})

describe('areaAtPoint', () => {
	it('finds the area under a point, and -1 out of the areas', () => {
		const rects = areaRects(layout(), 'square')
		const middle = (index: number) => [
			rects[index].x + rects[index].w / 2,
			rects[index].y + rects[index].h / 2
		]
		for (const index of [0, 1, 5]) {
			expect(areaAtPoint(layout(), 'square', ...(middle(index) as [number, number]))).toBe(index)
		}
		// In the outer margin.
		expect(areaAtPoint(layout(), 'square', 5, 5)).toBe(-1)
	})

	it('follows the global rotation, zoom and offset of the grid', () => {
		// Turned by 180°: the top left area is at the bottom right of the image.
		expect(areaAtPoint(layout({ rotation: 180 }), 'square', 1000, 1000)).toBe(0)
		// Zoom 2 around the center: the point at 10 % of the image is at 30 % of the grid.
		const zoomed = layout({
			columns: 2,
			rows: 2,
			areas: singleAreas(2, 2),
			padding: 0,
			gap: 0,
			zoom: 2
		})
		expect(areaAtPoint(zoomed, 'square', 300, 300)).toBe(0)
		expect(areaAtPoint(zoomed, 'square', 600, 300)).toBe(1)
		// Moved by half the image to the right: the left area is at the right.
		const moved = layout({
			columns: 2,
			rows: 1,
			areas: singleAreas(2, 1),
			padding: 0,
			gap: 0,
			x: 0.5
		})
		expect(areaAtPoint(moved, 'square', 700, 540)).toBe(0)
	})
})

describe('gridOutline', () => {
	const round = (points: { x: number; y: number }[]) =>
		points.map(({ x, y }) => [Math.round(x), Math.round(y)])

	it('is the image edge for a grid of the image size, and the grid edge for a smaller grid', () => {
		expect(round(gridOutline(layout(), 'square'))).toEqual([
			[0, 0],
			[1080, 0],
			[1080, 1080],
			[0, 1080]
		])
		expect(round(gridOutline(layout({ zoom: 0.5 }), 'portrait'))).toEqual([
			[270, 338],
			[810, 338],
			[810, 1013],
			[270, 1013]
		])
	})

	it('is the image edge when the turned grid covers the image', () => {
		const outline = gridOutline(layout({ zoom: 1.36, rotation: 7.4 }), 'square')
		const xs = outline.map((point) => point.x)
		const ys = outline.map((point) => point.y)
		expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([
			0, 1080, 0, 1080
		])
		// The cut keeps a point at each image corner, and nothing out of the image.
		expect(outline.every(({ x, y }) => x >= 0 && x <= 1080 && y >= 0 && y <= 1080)).toBe(true)
	})

	it('cuts a turned grid that goes out of one side, and is empty out of the image', () => {
		const outline = gridOutline(layout({ zoom: 0.5, rotation: 45, x: 0.4 }), 'square')
		expect(Math.max(...outline.map((point) => point.x))).toBeCloseTo(1080)
		expect(outline.length).toBeGreaterThan(4)
		expect(gridOutline(layout({ zoom: 0.5, x: 1 }), 'square')).toEqual([])
	})
})

describe('growPolygon', () => {
	const round = (points: { x: number; y: number }[]) =>
		points.map(({ x, y }) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000])

	it('moves each side of a square out, in both turn directions', () => {
		const square = [
			{ x: 0, y: 0 },
			{ x: 10, y: 0 },
			{ x: 10, y: 10 },
			{ x: 0, y: 10 }
		]
		expect(round(growPolygon(square, 2))).toEqual([
			[-2, -2],
			[12, -2],
			[12, 12],
			[-2, 12]
		])
		expect(round(growPolygon([...square].reverse(), 2))).toEqual([
			[-2, 12],
			[12, 12],
			[12, -2],
			[-2, -2]
		])
	})

	it('skips the double points and the points in line, and keeps a turned square a square', () => {
		const points = [
			{ x: 0, y: 0 },
			{ x: 0, y: 0 },
			{ x: 5, y: 0 },
			{ x: 10, y: 0 },
			{ x: 10, y: 10 },
			{ x: 0, y: 10 }
		]
		expect(growPolygon(points, 1)).toHaveLength(4)
		const turned = gridOutline(layout({ zoom: 0.5, rotation: 30 }), 'square')
		const grown = growPolygon(turned, 10)
		// The distance between the sides grows by 2 x 10.
		const side = (p: { x: number; y: number }[]) => Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y)
		expect(side(grown)).toBeCloseTo(side(turned) + 20)
	})
})

describe('coverZoom', () => {
	it('is 1 without rotation', () => {
		expect(coverZoom(layout(), 'square')).toBeCloseTo(1)
	})

	it('grows the grid enough to fill the image at any angle', () => {
		expect(coverZoom(layout({ rotation: 45 }), 'square')).toBeCloseTo(Math.SQRT2)
		// A 1080 x 1350 grid turned by 90° must grow to 1350 / 1080 in both directions.
		expect(coverZoom(layout({ rotation: 90 }), 'portrait')).toBeCloseTo(1350 / 1080)
	})
})

describe('fitZoom', () => {
	it('is 1 without rotation, and keeps the turned grid inside the image', () => {
		expect(fitZoom(layout(), 'square')).toBeCloseTo(1)
		expect(fitZoom(layout({ rotation: 45 }), 'square')).toBeCloseTo(1 / Math.SQRT2)
		expect(fitZoom(layout({ rotation: 90 }), 'portrait')).toBeCloseTo(1080 / 1350)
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

	it('lets a small image go out of its frame, with its center in the frame', () => {
		const crop = clampCrop(landscape, { ...defaultCrop(), zoom: 0.2, x: 5, y: -5 }, frame)
		// The center of the image, relative to the frame: on the right and top edges.
		const place = placement(landscape, crop, frame)
		expect([place.cx, place.cy]).toEqual([frame.w, 0])
		expect(clampCrop(landscape, { ...defaultCrop(), zoom: 0.2, x: 0.3 }, frame).x).toBe(0.3)
	})

	it('covers a wide frame with a landscape image', () => {
		const wide = { x: 0, y: 0, w: 300, h: 100 }
		const place = placement(landscape, defaultCrop(), wide)
		expect(place.width).toBeCloseTo(300)
		expect(place.height).toBeCloseTo(200)
	})
})

const ID = '33333333-3333-4333-8333-333333333333'

describe('grid zoom', () => {
	it('goes from 10 % to 400 %', () => {
		const zoom = (value: number) =>
			sanitizeProject({ version: 3, layers: [{ layout: { ...defaultLayout(), zoom: value } }] }, ID)
				.layers[0].layout.zoom
		expect(zoom(0.1)).toBe(0.1)
		expect(zoom(0.05)).toBe(0.1)
		expect(zoom(0.3)).toBe(0.3)
		expect(zoom(9)).toBe(4)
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
		project.format = 'portrait'
		project.images.push(image(2))
		const [layer] = project.layers
		layer.slots[2] = {
			imageId: image(2).id,
			crop: { zoom: 2, x: 0.1, y: -0.1, rotation: 90, flip: true, flipY: true }
		}
		layer.layout = { ...layer.layout, rotation: 12, zoom: 1.4, x: 0.1, y: -0.2 }
		const top = createLayer('Logo', { ...defaultLayout(), background: '#ffffff00' })
		project.layers.push({ ...top, visible: false, locked: true, opacity: 0.5 })
		expect(sanitizeProject(JSON.parse(JSON.stringify(project)), id)).toEqual(project)
	})

	it('converts a version 2 project: one layer, the format of the grid goes to the project', () => {
		const old = {
			version: 2,
			name: 'Ancien',
			layout: { ...defaultLayout(), format: 'portrait', gap: 7 },
			images: [image(2)],
			slots: [{ imageId: image(2).id, crop: defaultCrop() }]
		}
		const project = sanitizeProject(old, id)
		expect(project.version).toBe(3)
		expect(project.format).toBe('portrait')
		expect(project.layers).toHaveLength(1)
		const [layer] = project.layers
		expect(layer).toMatchObject({
			id,
			name: 'Calque 1',
			visible: true,
			locked: false,
			opacity: 1,
			color: LAYER_COLORS[0]
		})
		expect(layer.layout.gap).toBe(7)
		expect(layer.layout).not.toHaveProperty('format')
		expect(layer.slots[0].imageId).toBe(image(2).id)
		// The layer id stays the same at each read, until the next save.
		expect(sanitizeProject(old, id).layers[0].id).toBe(id)
	})

	it('gives the free colors to the layers without color, and keeps the saved colors', () => {
		const project = sanitizeProject(
			{
				version: 3,
				layers: [{}, { color: LAYER_COLORS[0] }, { color: 'blue' }, { color: '#ABCDEF' }]
			},
			id
		)
		expect(project.layers.map((layer) => layer.color)).toEqual([
			LAYER_COLORS[1],
			LAYER_COLORS[0],
			LAYER_COLORS[2],
			'#abcdef'
		])
		// After all the colors of the palette: the colors again, in order.
		const many = LAYER_COLORS.map((color) => ({ color }))
		expect(freeLayerColor(many)).toBe(LAYER_COLORS[0])
		expect(freeLayerColor([...many, { color: LAYER_COLORS[0] }])).toBe(LAYER_COLORS[1])
	})

	it('corrects the layers: limits, names, ids, number', () => {
		const other = '22222222-2222-4222-8222-222222222222'
		const project = sanitizeProject(
			{
				version: 3,
				format: 'wide',
				images: [],
				layers: [
					{ id: other, name: '  ', opacity: 7, visible: 'no', layout: defaultLayout() },
					{ id: other, name: 'Deux', opacity: -1, locked: 1 },
					...Array.from({ length: 30 }, () => ({}))
				]
			},
			id
		)
		expect(project.format).toBe('square')
		expect(project.layers).toHaveLength(MAX_LAYERS)
		const [first, second] = project.layers
		expect(first).toMatchObject({ id: other, name: 'Calque 1', opacity: 1, visible: true })
		expect(second).toMatchObject({ name: 'Deux', opacity: 0, locked: false })
		expect(second.id).not.toBe(other)
		expect(new Set(project.layers.map((layer) => layer.id)).size).toBe(MAX_LAYERS)
		expect(sanitizeProject({ version: 3, layers: [] }, id).layers).toHaveLength(1)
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
		const [{ layout, slots }] = project.layers
		expect(layout.columns).toBe(6)
		expect(layout.gap).toBe(80)
		expect(layout.background).toBe('#ffffff')
		expect(layout.zoom).toBe(4)
		// The overlapping and the out-of-grid areas become 1x1 areas.
		expect(layout.areas).toHaveLength(1 + 8)
		expect(layout.areas[0]).toEqual({ col: 0, row: 0, cols: 2, rows: 2 })
		expect(project.images).toHaveLength(1)
		expect(slots).toHaveLength(9)
		// The same image can be in two slots. The unknown image goes away.
		expect(slots.slice(0, 3).map((slot) => slot.imageId)).toEqual([image(2).id, image(2).id, null])
		expect(slots[0].crop).toEqual({ ...defaultCrop(), rotation: 45 })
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
		expect(project.version).toBe(3)
		expect(project.format).toBe('square')
		expect(project.layers).toHaveLength(1)
		const [{ layout, slots }] = project.layers
		expect(layout).toMatchObject({ columns: 3, rows: 3, gap: 7, padding: 9 })
		expect(layout.background).toBe('#000000')
		const big = layout.areas.findIndex((area) => area.cols === 2)
		expect(layout.areas[big]).toEqual({ col: 1, row: 1, cols: 2, rows: 2 })
		expect(slots[big].imageId).toBe(images[0].id)
		expect(slots.filter((_, index) => index !== big).map((slot) => slot.imageId)).toEqual(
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
