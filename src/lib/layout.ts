import {
	BASE_SIZE,
	type Crop,
	type Format,
	FORMATS,
	type Layout,
	normalizeAngle,
	ZOOM_MAX,
	ZOOM_MIN
} from './project'

export interface Rect {
	x: number
	y: number
	w: number
	h: number
}

/** Size of the output image for a given width. */
export function canvasSize(format: Format, width = BASE_SIZE) {
	return { width, height: Math.round(width * FORMATS[format].ratio) }
}

/**
 * Outer rectangles of the areas, in the grid space (before the global rotation and zoom).
 * The grid has the size of the image.
 */
export function areaRects(layout: Layout, format: Format, width = BASE_SIZE): Rect[] {
	const { height } = canvasSize(format, width)
	const unit = width / BASE_SIZE
	const padding = layout.padding * unit
	const gap = layout.gap * unit
	const cellW = (width - 2 * padding - (layout.columns - 1) * gap) / layout.columns
	const cellH = (height - 2 * padding - (layout.rows - 1) * gap) / layout.rows
	return layout.areas.map((area) => ({
		x: padding + area.col * (cellW + gap),
		y: padding + area.row * (cellH + gap),
		w: area.cols * cellW + (area.cols - 1) * gap,
		h: area.rows * cellH + (area.rows - 1) * gap
	}))
}

/** The image area of a slot: the slot rectangle without the border. */
export function innerRect(
	rect: Rect,
	layout: Pick<Layout, 'borderWidth'>,
	width = BASE_SIZE
): Rect {
	const border = Math.max(
		0,
		Math.min(layout.borderWidth * (width / BASE_SIZE), rect.w / 2 - 1, rect.h / 2 - 1)
	)
	return { x: rect.x + border, y: rect.y + border, w: rect.w - 2 * border, h: rect.h - 2 * border }
}

/** The image frame of each slot, in base units. Crops are relative to these frames. */
export function slotFrames(layout: Layout, format: Format): Rect[] {
	return areaRects(layout, format).map((rect) => innerRect(rect, layout))
}

/** Smallest global zoom at which the rotated grid covers the whole image. */
export function coverZoom(layout: Layout, format: Format) {
	const { width, height } = canvasSize(format)
	const angle = (layout.rotation * Math.PI) / 180
	const c = Math.abs(Math.cos(angle))
	const s = Math.abs(Math.sin(angle))
	return Math.max((width * c + height * s) / width, (width * s + height * c) / height)
}

/** Largest global zoom at which the whole rotated grid stays inside the image. */
export function fitZoom(layout: Layout, format: Format) {
	const { width, height } = canvasSize(format)
	const angle = (layout.rotation * Math.PI) / 180
	const c = Math.abs(Math.cos(angle))
	const s = Math.abs(Math.sin(angle))
	return Math.min(width / (width * c + height * s), height / (width * s + height * c))
}

/**
 * Global transform of the grid: the grid turns and scales around its center, and its center
 * moves by (x, y) image sizes from the image center.
 */
export function gridTransform(layout: Layout, format: Format, width = BASE_SIZE) {
	const size = canvasSize(format, width)
	return {
		...size,
		centerX: size.width / 2 + layout.x * size.width,
		centerY: size.height / 2 + layout.y * size.height,
		angle: (layout.rotation * Math.PI) / 180,
		zoom: layout.zoom
	}
}

export type Point = { x: number; y: number }

/**
 * Outline of the visible part of a grid: the grid after its global transform, cut by the image
 * edges, moved in by `inset`. Points of the image, in base units (an empty list when the grid is
 * out of the image).
 */
export function gridOutline(layout: Layout, format: Format, inset = 0): Point[] {
	const grid = gridTransform(layout, format)
	const { width, height } = grid
	const cos = Math.cos(grid.angle) * grid.zoom
	const sin = Math.sin(grid.angle) * grid.zoom
	let points = [
		[-width / 2, -height / 2],
		[width / 2, -height / 2],
		[width / 2, height / 2],
		[-width / 2, height / 2]
	].map(([x, y]) => ({ x: grid.centerX + x * cos - y * sin, y: grid.centerY + x * sin + y * cos }))
	// Cuts the polygon by each image edge (Sutherland-Hodgman): keeps the side where inside() holds.
	const edges: [(p: Point) => number, 'x' | 'y', number][] = [
		[(p) => p.x - inset, 'x', inset],
		[(p) => width - inset - p.x, 'x', width - inset],
		[(p) => p.y - inset, 'y', inset],
		[(p) => height - inset - p.y, 'y', height - inset]
	]
	for (const [inside, axis, value] of edges) {
		const result: Point[] = []
		points.forEach((point, index) => {
			const previous = points[(index + points.length - 1) % points.length]
			const [a, b] = [inside(previous), inside(point)]
			if (a >= 0 !== b >= 0) {
				// The edge crosses the line: the crossing point.
				const t = a / (a - b)
				const cross = {
					x: previous.x + (point.x - previous.x) * t,
					y: previous.y + (point.y - previous.y) * t
				}
				cross[axis] = value
				result.push(cross)
			}
			if (b >= 0) result.push(point)
		})
		points = result
		if (points.length === 0) break
	}
	return points
}

/**
 * A convex polygon moved out by `distance` (each side moves out, parallel to itself).
 * The points that are too close and the sides in line go first: they have no clear direction.
 */
export function growPolygon(points: Point[], distance: number): Point[] {
	const EPSILON = 1e-6
	let clean = points.filter(
		(point, index) =>
			Math.hypot(
				point.x - points[(index + 1) % points.length].x,
				point.y - points[(index + 1) % points.length].y
			) > EPSILON
	)
	clean = clean.filter((point, index) => {
		const previous = clean[(index + clean.length - 1) % clean.length]
		const next = clean[(index + 1) % clean.length]
		const cross =
			(point.x - previous.x) * (next.y - point.y) - (point.y - previous.y) * (next.x - point.x)
		return Math.abs(cross) > EPSILON
	})
	if (clean.length < 3) return clean
	// Signed area: the sign gives the turn direction, so the out side of each side.
	const area = clean.reduce((sum, point, index) => {
		const next = clean[(index + 1) % clean.length]
		return sum + point.x * next.y - next.x * point.y
	}, 0)
	const turn = area > 0 ? 1 : -1
	// Each side, moved out: a point and a direction.
	const sides = clean.map((point, index) => {
		const next = clean[(index + 1) % clean.length]
		const length = Math.hypot(next.x - point.x, next.y - point.y)
		const dx = (next.x - point.x) / length
		const dy = (next.y - point.y) / length
		return { x: point.x + dy * distance * turn, y: point.y - dx * distance * turn, dx, dy }
	})
	// Each corner: the crossing of the two moved sides.
	return sides.map((side, index) => {
		const previous = sides[(index + sides.length - 1) % sides.length]
		const cross = previous.dx * side.dy - previous.dy * side.dx
		const t = ((side.x - previous.x) * side.dy - (side.y - previous.y) * side.dx) / cross
		return { x: previous.x + previous.dx * t, y: previous.y + previous.dy * t }
	})
}

/**
 * Index of the area under a point of the image (base units, before the export scale), or -1.
 * The point goes back through the global transform of the grid.
 */
export function areaAtPoint(layout: Layout, format: Format, x: number, y: number): number {
	const grid = gridTransform(layout, format)
	const dx = x - grid.centerX
	const dy = y - grid.centerY
	const cos = Math.cos(grid.angle)
	const sin = Math.sin(grid.angle)
	const gx = (dx * cos + dy * sin) / grid.zoom + grid.width / 2
	const gy = (-dx * sin + dy * cos) / grid.zoom + grid.height / 2
	return areaRects(layout, format).findIndex(
		(rect) => gx >= rect.x && gx <= rect.x + rect.w && gy >= rect.y && gy <= rect.y + rect.h
	)
}

export interface Placement {
	/** Center of the image, relative to the frame origin. */
	cx: number
	cy: number
	/** Pixels per source pixel. */
	scale: number
	/** Bounding box of the transformed image. */
	width: number
	height: number
}

type Size = { width: number; height: number }

const UNIT: Rect = { x: 0, y: 0, w: 1, h: 1 }

/** Absolute cosine and sine of the rotation. */
function trig(crop: Crop) {
	const angle = (crop.rotation * Math.PI) / 180
	return {
		cos: Math.cos(angle),
		sin: Math.sin(angle),
		c: Math.abs(Math.cos(angle)),
		s: Math.abs(Math.sin(angle))
	}
}

/** Size of the axis-aligned bounding box of the rotated image (at scale 1). */
function rotatedBox(image: Size, crop: Crop): Size {
	const { c, s } = trig(crop)
	return { width: image.width * c + image.height * s, height: image.width * s + image.height * c }
}

/** Size of the frame, measured along the image axes (bounding box of the frame in image space). */
function frameInImage(crop: Crop, frame: Rect): Size {
	const { c, s } = trig(crop)
	return { width: frame.w * c + frame.h * s, height: frame.w * s + frame.h * c }
}

/** Smallest scale at which the rotated image covers the whole frame. */
function coverScale(image: Size, crop: Crop, frame: Rect) {
	const needed = frameInImage(crop, frame)
	return Math.max(needed.width / image.width, needed.height / image.height)
}

/** Zoom where the whole image is visible in the frame ("contain", the "Ajuster" action). */
export function containZoom(image: Size, crop: Crop, frame: Rect = UNIT) {
	const box = rotatedBox(image, crop)
	const contain = Math.min(frame.w / box.width, frame.h / box.height)
	return contain / coverScale(image, crop, frame)
}

/** Smallest zoom: ZOOM_MIN, or "contain" when the whole image needs less (a very long image). */
export function minZoom(image: Size, crop: Crop, frame: Rect = UNIT) {
	return Math.min(ZOOM_MIN, containZoom(image, crop, frame))
}

/** Position of the frame center, relative to the image center, along the image axes (frame pixels). */
function frameCenterInImage(crop: Crop, frame: Rect) {
	const { cos, sin } = trig(crop)
	const dx = -crop.x * frame.w
	const dy = -crop.y * frame.h
	return { u: dx * cos + dy * sin, v: -dx * sin + dy * cos }
}

/** Inverse of frameCenterInImage: the crop offset that puts the frame center at (u, v). */
function offsetFor(u: number, v: number, crop: Crop, frame: Rect) {
	const { cos, sin } = trig(crop)
	return { x: -(u * cos - v * sin) / frame.w, y: -(u * sin + v * cos) / frame.h }
}

const clamp = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value))

/** Limits the zoom and the offset so that the image never leaves a part of the frame empty. */
export function clampCrop(image: Size, crop: Crop, frame: Rect = UNIT): Crop {
	const zoom = Math.min(ZOOM_MAX, Math.max(minZoom(image, crop, frame), crop.zoom))
	const scale = coverScale(image, crop, frame) * zoom
	if (zoom >= 1 - 1e-9) {
		// The image covers the frame. The rotated frame must stay inside the image rectangle.
		// A rectangle is inside an other one when its bounding box is inside, so this check is exact.
		const needed = frameInImage(crop, frame)
		const { u, v } = frameCenterInImage(crop, frame)
		const maxU = Math.max(0, (image.width * scale - needed.width) / 2)
		const maxV = Math.max(0, (image.height * scale - needed.height) / 2)
		return { ...crop, zoom, ...offsetFor(clamp(u, maxU), clamp(v, maxV), crop, frame) }
	}
	// The image does not cover the frame: it can go out of the frame, but its center stays in the
	// frame, so that a part of it stays visible.
	return { ...crop, zoom, x: clamp(crop.x, 0.5), y: clamp(crop.y, 0.5) }
}

/** Sets the rotation. The image turns around the frame center, so the visible area stays centered. */
export function rotateCrop(image: Size, crop: Crop, rotation: number, frame: Rect = UNIT): Crop {
	const { u, v } = frameCenterInImage(crop, frame)
	const rotated = { ...crop, rotation: normalizeAngle(rotation) }
	// The zoom is relative to the cover scale, which changes with the angle.
	// Keep the same source pixel at the frame center.
	const ratio = coverScale(image, rotated, frame) / coverScale(image, crop, frame)
	return clampCrop(image, { ...rotated, ...offsetFor(u * ratio, v * ratio, rotated, frame) }, frame)
}

/**
 * Mirrors the image in its own axes: "horizontal" changes left and right, "vertical" changes top
 * and bottom. The same image point stays at the frame center, so the visible area is mirrored.
 */
export function mirrorCrop(
	image: Size,
	crop: Crop,
	frame: Rect = UNIT,
	axis: 'horizontal' | 'vertical' = 'horizontal'
): Crop {
	const { u, v } = frameCenterInImage(crop, frame)
	const mirrored =
		axis === 'horizontal'
			? { ...crop, flip: !crop.flip, ...offsetFor(-u, v, crop, frame) }
			: { ...crop, flipY: !crop.flipY, ...offsetFor(u, -v, crop, frame) }
	return clampCrop(image, mirrored, frame)
}

export function placement(image: Size, crop: Crop, frame: Rect): Placement {
	const box = rotatedBox(image, crop)
	const scale = coverScale(image, crop, frame) * crop.zoom
	return {
		cx: frame.w / 2 + crop.x * frame.w,
		cy: frame.h / 2 + crop.y * frame.h,
		scale,
		width: box.width * scale,
		height: box.height * scale
	}
}
