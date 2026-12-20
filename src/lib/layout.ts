import {
	BASE_SIZE,
	type BigPosition,
	type Crop,
	normalizeAngle,
	type Style,
	ZOOM_MAX
} from './project'

export interface Rect {
	x: number
	y: number
	w: number
	h: number
}

const BIG_ORIGIN: Record<BigPosition, [number, number]> = {
	'top-left': [0, 0],
	'top-right': [1, 0],
	'bottom-left': [0, 1],
	'bottom-right': [1, 1]
}

/**
 * Returns the outer rectangle of the 6 slots for a square composition of `size` pixels.
 * Index 0 is the 2x2 tile. Indexes 1 to 5 are the small tiles in reading order.
 */
export function slotRects(big: BigPosition, style: Style, size = BASE_SIZE): Rect[] {
	const unit = size / BASE_SIZE
	const padding = style.padding * unit
	const gap = style.gap * unit
	const cell = (size - 2 * padding - 2 * gap) / 3
	const at = (index: number) => padding + index * (cell + gap)
	const [bigCol, bigRow] = BIG_ORIGIN[big]
	const rects: Rect[] = [{ x: at(bigCol), y: at(bigRow), w: 2 * cell + gap, h: 2 * cell + gap }]
	for (let row = 0; row < 3; row++) {
		for (let col = 0; col < 3; col++) {
			const insideBig = col >= bigCol && col <= bigCol + 1 && row >= bigRow && row <= bigRow + 1
			if (!insideBig) rects.push({ x: at(col), y: at(row), w: cell, h: cell })
		}
	}
	return rects
}

/** The image area of a slot: the slot rectangle without the border. */
export function innerRect(rect: Rect, style: Style, size = BASE_SIZE): Rect {
	const border = Math.min(style.borderWidth * (size / BASE_SIZE), rect.w / 2 - 1, rect.h / 2 - 1)
	return { x: rect.x + border, y: rect.y + border, w: rect.w - 2 * border, h: rect.h - 2 * border }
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

/** Smallest zoom: the whole image is visible in the frame ("contain"). */
export function minZoom(image: Size, crop: Crop, frame: Rect = UNIT) {
	const box = rotatedBox(image, crop)
	const contain = Math.min(frame.w / box.width, frame.h / box.height)
	return contain / coverScale(image, crop, frame)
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
	// The image is smaller than the frame: it can move, but it stays inside the frame.
	const box = rotatedBox(image, crop)
	const maxX = Math.abs(box.width * scale - frame.w) / 2 / frame.w
	const maxY = Math.abs(box.height * scale - frame.h) / 2 / frame.h
	return { ...crop, zoom, x: clamp(crop.x, maxX), y: clamp(crop.y, maxY) }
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

/** Mirrors the image along its own horizontal axis, and keeps the same visible area (mirrored). */
export function mirrorCrop(image: Size, crop: Crop, frame: Rect = UNIT): Crop {
	const { u, v } = frameCenterInImage(crop, frame)
	return clampCrop(image, { ...crop, flip: !crop.flip, ...offsetFor(-u, v, crop, frame) }, frame)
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
