/** Composition model shared by the client and the server. */

import { COLOR, isTransparent } from './color'

/** All lengths are in pixels for a 1080 px wide composition. */
export const BASE_SIZE = 1080
export const MAX_IMAGES = 48
/** Maximum number of columns and of rows. */
export const MAX_GRID = 6

export const FORMATS = {
	square: { label: '1:1', ratio: 1 },
	portrait: { label: '4:5', ratio: 5 / 4 }
} as const
export type Format = keyof typeof FORMATS

/** Returns the angle in degrees in [-180, 180), rounded to 0.01°. */
export function normalizeAngle(degrees: number) {
	const angle = ((((degrees + 180) % 360) + 360) % 360) - 180
	return Math.round(angle * 100) / 100 || 0
}

export interface Crop {
	/** Scale relative to the "cover" scale. 1 = the image just fills the frame. */
	zoom: number
	/** Offset of the image center from the frame center, in frame widths. */
	x: number
	/** Offset of the image center from the frame center, in frame heights. */
	y: number
	/** Clockwise rotation of the image around its center, in degrees, in [-180, 180). */
	rotation: number
	/** Horizontal mirror (left and right change places), in the image axes. */
	flip: boolean
	/** Vertical mirror (top and bottom change places), in the image axes. */
	flipY: boolean
}

/** Fonts of the area texts. The CSS loads them (see src/routes/layout.css). */
/**
 * Self-hosted fonts (src/routes/layout.css), in the order of the list: sans-serif, condensed,
 * serif, script, monospace. The keys are saved in the projects: do not change them.
 */
export const FONTS = {
	sans: { label: 'Inter', family: '"Inter Variable", system-ui, sans-serif' },
	geometric: { label: 'Montserrat', family: '"Montserrat Variable", system-ui, sans-serif' },
	condensed: { label: 'Oswald', family: '"Oswald Variable", "Arial Narrow", sans-serif' },
	display: { label: 'Bebas Neue', family: '"Bebas Neue", "Arial Narrow", sans-serif' },
	serif: { label: 'Playfair Display', family: '"Playfair Display Variable", Georgia, serif' },
	elegant: { label: 'Cormorant Garamond', family: '"Cormorant Garamond Variable", Georgia, serif' },
	script: { label: 'Caveat', family: '"Caveat Variable", cursive' },
	calligraphy: { label: 'Dancing Script', family: '"Dancing Script Variable", cursive' },
	retro: { label: 'Pacifico', family: '"Pacifico", cursive' },
	mono: { label: 'Space Mono', family: '"Space Mono", ui-monospace, monospace' }
} as const

export type FontKey = keyof typeof FONTS

/** Text on an area, over its image. Sizes are in base units (an image 1080 px wide). */
export interface SlotText {
	content: string
	font: FontKey
	size: number
	bold: boolean
	italic: boolean
	underline: boolean
	/** A line through the text. */
	strike: boolean
	/** All the letters in capitals (the content keeps its case). */
	uppercase: boolean
	color: string
	/** Alignment of the lines in the paragraph. */
	align: 'left' | 'center' | 'right'
	/** Horizontal position of the text block in the area. */
	anchor: 'left' | 'center' | 'right'
	/** Vertical position of the text block in the area. */
	valign: 'top' | 'middle' | 'bottom'
	/** Line height, as a multiple of the font size. */
	lineHeight: number
	letterSpacing: number
	/** Space between the area edges and the text. */
	padding: number
}

export const TEXT_LIMITS = {
	content: 1000,
	size: { min: 1, max: 240, step: 1 },
	lineHeight: { min: 0.8, max: 3, step: 0.05 },
	letterSpacing: { min: -10, max: 50, step: 0.5 },
	padding: { min: 0, max: 200, step: 1 }
} as const

export const defaultText = (): SlotText => ({
	content: '',
	font: 'sans',
	size: 64,
	bold: false,
	italic: false,
	underline: false,
	strike: false,
	uppercase: false,
	color: '#171717',
	align: 'center',
	anchor: 'center',
	valign: 'middle',
	lineHeight: 1.2,
	letterSpacing: 0,
	padding: 48
})

export interface Slot {
	imageId: string | null
	crop: Crop
	/** Plain color of the area, behind the image. Without it, the border color shows. */
	fill?: string | null
	/** Text over the image. */
	text?: SlotText | null
}

/** True when the slot shows something: an image, a color or a text. */
export const hasContent = (slot: Slot | undefined) =>
	!!slot && (!!slot.imageId || !!slot.fill || !!slot.text)

export interface ImageAsset {
	id: string
	key: string
	name: string
	width: number
	height: number
}

/** A rectangle of grid cells. */
export interface Area {
	col: number
	row: number
	cols: number
	rows: number
}

/** A grid: everything that a template contains. The format is the one of the project. */
export interface Layout {
	columns: number
	rows: number
	/** Rectangles that cover the grid without overlap, in reading order of their first cell. */
	areas: Area[]
	padding: number
	gap: number
	borderWidth: number
	radius: number
	background: string
	borderColor: string
	/** Clockwise rotation of the whole grid around the image center, in degrees. */
	rotation: number
	/** Scale of the whole grid. 1 = the grid has the size of the image. */
	zoom: number
	/** Offset of the grid center from the image center, in image widths. */
	x: number
	/** Offset of the grid center from the image center, in image heights. */
	y: number
}

/** A grid with its content. The layers of a project are drawn from the first one (bottom) up. */
export interface Layer {
	id: string
	name: string
	visible: boolean
	/** A locked layer does not react to the clicks on the canvas. */
	locked: boolean
	/** 0 to 1, for the whole layer. */
	opacity: number
	/** Color of the layer in the editor (selection lines, panel): one of LAYER_COLORS. */
	color: string
	layout: Layout
	/** slots[i] goes in layout.areas[i]. */
	slots: Slot[]
}

export const MAX_LAYERS = 20

/** Colors of the layers in the editor, in the order of use. The first one is the selection blue. */
export const LAYER_COLORS = [
	'#0ea5e9',
	'#f97316',
	'#22c55e',
	'#a855f7',
	'#ef4444',
	'#eab308',
	'#ec4899',
	'#14b8a6'
] as const

/** The first color that no layer has (after all of them: the colors again, in order). */
export function freeLayerColor(layers: readonly Pick<Layer, 'color'>[]): string {
	const used = new Set(layers.map((layer) => layer.color))
	return (
		LAYER_COLORS.find((color) => !used.has(color)) ??
		LAYER_COLORS[layers.length % LAYER_COLORS.length]
	)
}

export interface Project {
	version: 3
	id: string
	name: string
	createdAt: string
	updatedAt: string
	/** Format of the image, for all the layers. */
	format: Format
	/** From the bottom to the top. One layer at least. */
	layers: Layer[]
	images: ImageAsset[]
}

export interface ProjectSummary {
	id: string
	name: string
	updatedAt: string
	hasPreview: boolean
	format: Format
}

export interface Template {
	id: string
	name: string
	updatedAt: string
	layout: Layout
}

export const LAYOUT_LIMITS = {
	padding: { min: 0, max: 120, step: 1 },
	gap: { min: 0, max: 80, step: 1 },
	borderWidth: { min: 0, max: 40, step: 1 },
	radius: { min: 0, max: 80, step: 1 },
	/** Zoom of the whole grid: 10 % to 400 %. */
	zoom: { min: 0.1, max: 4 },
	offset: 1
} as const

export type StyleKey = 'padding' | 'gap' | 'borderWidth' | 'radius'

export const ZOOM_MAX = 8
/** Smallest image zoom (1 = the image covers its area): the image can be much smaller than it. */
export const ZOOM_MIN = 0.1

export const defaultCrop = (): Crop => ({
	zoom: 1,
	x: 0,
	y: 0,
	rotation: 0,
	flip: false,
	flipY: false
})

export const emptySlot = (): Slot => ({ imageId: null, crop: defaultCrop() })

/** One 1x1 area for each cell, in reading order. */
export function singleAreas(columns: number, rows: number): Area[] {
	const areas: Area[] = []
	for (let row = 0; row < rows; row++) {
		for (let col = 0; col < columns; col++) areas.push({ col, row, cols: 1, rows: 1 })
	}
	return areas
}

/** Sorts the areas in reading order of their first cell. */
export function sortAreas(areas: Area[]) {
	return [...areas].sort((a, b) => a.row - b.row || a.col - b.col)
}

/** A grid with one big area of `size` x `size` cells at (col, row), and 1x1 areas elsewhere. */
export function areasWithBig(
	columns: number,
	rows: number,
	big: Area = { col: 0, row: 0, cols: 2, rows: 2 }
): Area[] {
	const inside = (col: number, row: number) =>
		col >= big.col && col < big.col + big.cols && row >= big.row && row < big.row + big.rows
	return sortAreas([
		big,
		...singleAreas(columns, rows).filter((area) => !inside(area.col, area.row))
	])
}

const baseLayout = (): Omit<Layout, 'columns' | 'rows' | 'areas'> => ({
	padding: 24,
	gap: 16,
	borderWidth: 8,
	radius: 0,
	background: '#ffffff',
	borderColor: '#f2efe9',
	rotation: 0,
	zoom: 1,
	x: 0,
	y: 0
})

/** True when two layouts give the same image. */
export function sameLayout(a: Layout, b: Layout): boolean {
	const keys = [
		'columns',
		'rows',
		'padding',
		'gap',
		'borderWidth',
		'radius',
		'background',
		'borderColor',
		'rotation',
		'zoom',
		'x',
		'y'
	] as const
	return (
		keys.every((key) => a[key] === b[key]) &&
		a.areas.length === b.areas.length &&
		a.areas.every(
			(area, index) =>
				area.col === b.areas[index].col &&
				area.row === b.areas[index].row &&
				area.cols === b.areas[index].cols &&
				area.rows === b.areas[index].rows
		)
	)
}

/** Layout of a new project: a 3 x 3 grid with one large area. */
export const defaultLayout = (): Layout => ({
	...baseLayout(),
	columns: 3,
	rows: 3,
	areas: areasWithBig(3, 3)
})

/**
 * Starter templates. The server saves them once in a new storage: after that, they are normal
 * templates (the user can change, rename or delete them). Fixed ids: a second save is the same.
 */
export const STARTER_TEMPLATES: readonly Template[] = [
	{
		id: '5b7c1f0e-2a3d-4e6f-8a9b-0c1d2e3f4a01',
		name: 'Classique 3 × 3',
		updatedAt: '2026-12-20T00:00:00.000Z',
		layout: defaultLayout()
	},
	{
		id: '5b7c1f0e-2a3d-4e6f-8a9b-0c1d2e3f4a02',
		name: 'Portrait 3 × 4',
		updatedAt: '2026-12-20T00:00:00.000Z',
		layout: { ...baseLayout(), columns: 3, rows: 4, areas: areasWithBig(3, 4) }
	},
	{
		id: '5b7c1f0e-2a3d-4e6f-8a9b-0c1d2e3f4a03',
		name: 'Carré 2 × 2',
		updatedAt: '2026-12-20T00:00:00.000Z',
		layout: { ...baseLayout(), columns: 2, rows: 2, areas: singleAreas(2, 2) }
	}
]

/** A new layer: visible, not locked, opaque, with empty areas. */
export function createLayer(
	name: string,
	layout: Layout = defaultLayout(),
	id: string = crypto.randomUUID(),
	color: string = LAYER_COLORS[0]
): Layer {
	return {
		id,
		name,
		visible: true,
		locked: false,
		opacity: 1,
		color,
		layout,
		slots: layout.areas.map(emptySlot)
	}
}

export function createProject(id: string, name = 'Sans titre'): Project {
	const now = new Date().toISOString()
	return {
		version: 3,
		id,
		name,
		createdAt: now,
		updatedAt: now,
		format: 'square',
		layers: [createLayer('Calque 1')],
		images: []
	}
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const isId = (value: unknown): value is string =>
	typeof value === 'string' && UUID.test(value)

/** Formats of the stored images: JPEG, or WebP (PNG as a fallback) for an image with transparency. */
export const IMAGE_TYPES = { jpg: 'image/jpeg', webp: 'image/webp', png: 'image/png' } as const
export type ImageExtension = keyof typeof IMAGE_TYPES

export const imageKey = (projectId: string, imageId: string, extension: ImageExtension = 'jpg') =>
	`projects/${projectId}/images/${imageId}.${extension}`

/** Content type of a stored image, from the extension of its key. */
export const imageType = (key: string) =>
	IMAGE_TYPES[key.slice(key.lastIndexOf('.') + 1) as ImageExtension] as string | undefined

export function isImageKey(value: unknown, projectId?: string): value is string {
	if (typeof value !== 'string') return false
	const match = /^projects\/([^/]+)\/images\/([^/]+)\.(?:jpg|webp|png)$/.exec(value)
	return !!match && isId(match[1]) && isId(match[2]) && (!projectId || match[1] === projectId)
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

function num(value: unknown, fallback: number, min: number, max: number) {
	return typeof value === 'number' && Number.isFinite(value) ? clamp(value, min, max) : fallback
}

function int(value: unknown, fallback: number, min: number, max: number) {
	return Math.round(num(value, fallback, min, max))
}

function str(value: unknown, fallback: string, max: number) {
	return typeof value === 'string' ? value.slice(0, max) : fallback
}

function color(value: unknown, fallback: string) {
	return typeof value === 'string' && COLOR.test(value) ? value.toLowerCase() : fallback
}

function sanitizeText(value: unknown): SlotText | null {
	if (!value || typeof value !== 'object') return null
	const raw = value as Record<string, unknown>
	const base = defaultText()
	const content = str(raw.content, '', TEXT_LIMITS.content)
	if (!content.trim()) return null
	const pick = <T extends string>(item: unknown, values: readonly T[], fallback: T): T =>
		values.includes(item as T) ? (item as T) : fallback
	const limit = (key: 'size' | 'lineHeight' | 'letterSpacing' | 'padding') =>
		num(raw[key], base[key], TEXT_LIMITS[key].min, TEXT_LIMITS[key].max)
	return {
		content,
		font: pick(raw.font, Object.keys(FONTS) as FontKey[], base.font),
		size: limit('size'),
		bold: typeof raw.bold === 'boolean' ? raw.bold : base.bold,
		italic: raw.italic === true,
		underline: raw.underline === true,
		strike: raw.strike === true,
		uppercase: raw.uppercase === true,
		color: color(raw.color, base.color),
		align: pick(raw.align, ['left', 'center', 'right'] as const, base.align),
		anchor: pick(raw.anchor, ['left', 'center', 'right'] as const, base.anchor),
		valign: pick(raw.valign, ['top', 'middle', 'bottom'] as const, base.valign),
		lineHeight: limit('lineHeight'),
		letterSpacing: limit('letterSpacing'),
		padding: limit('padding')
	}
}

function sanitizeCrop(value: unknown): Crop {
	const raw = (value ?? {}) as Record<string, unknown>
	return {
		zoom: num(raw.zoom, 1, 0.01, ZOOM_MAX),
		x: num(raw.x, 0, -10, 10),
		y: num(raw.y, 0, -10, 10),
		rotation: normalizeAngle(num(raw.rotation, 0, -1e6, 1e6)),
		flip: raw.flip === true,
		flipY: raw.flipY === true
	}
}

/** Keeps the valid areas that do not overlap, and fills the other cells with 1x1 areas. */
function sanitizeAreas(value: unknown, columns: number, rows: number): Area[] {
	const used = Array.from({ length: rows }, () => Array<boolean>(columns).fill(false))
	const areas: Area[] = []
	for (const item of Array.isArray(value) ? value.slice(0, columns * rows) : []) {
		const raw = (item ?? {}) as Record<string, unknown>
		const area = {
			col: int(raw.col, -1, -1, columns - 1),
			row: int(raw.row, -1, -1, rows - 1),
			cols: int(raw.cols, 1, 1, columns),
			rows: int(raw.rows, 1, 1, rows)
		}
		if (area.col < 0 || area.row < 0) continue
		if (area.col + area.cols > columns || area.row + area.rows > rows) continue
		let free = true
		for (let r = area.row; r < area.row + area.rows; r++) {
			for (let c = area.col; c < area.col + area.cols; c++) free &&= !used[r][c]
		}
		if (!free) continue
		for (let r = area.row; r < area.row + area.rows; r++) {
			for (let c = area.col; c < area.col + area.cols; c++) used[r][c] = true
		}
		areas.push(area)
	}
	for (let row = 0; row < rows; row++) {
		for (let col = 0; col < columns; col++) {
			if (!used[row][col]) areas.push({ col, row, cols: 1, rows: 1 })
		}
	}
	return sortAreas(areas)
}

/** Validates untrusted layout data. Missing values come from `fallback`. */
export function sanitizeLayout(value: unknown, fallback: Layout = defaultLayout()): Layout {
	const raw = (value ?? {}) as Record<string, unknown>
	const columns = int(raw.columns, fallback.columns, 1, MAX_GRID)
	const rows = int(raw.rows, fallback.rows, 1, MAX_GRID)
	const limits = LAYOUT_LIMITS
	return {
		columns,
		rows,
		areas: sanitizeAreas(raw.areas ?? fallback.areas, columns, rows),
		padding: num(raw.padding, fallback.padding, 0, limits.padding.max),
		gap: num(raw.gap, fallback.gap, 0, limits.gap.max),
		borderWidth: num(raw.borderWidth, fallback.borderWidth, 0, limits.borderWidth.max),
		radius: num(raw.radius, fallback.radius, 0, limits.radius.max),
		background: color(raw.background, fallback.background),
		borderColor: color(raw.borderColor, fallback.borderColor),
		rotation: normalizeAngle(num(raw.rotation, fallback.rotation, -1e6, 1e6)),
		zoom: num(raw.zoom, fallback.zoom, limits.zoom.min, limits.zoom.max),
		x: num(raw.x, fallback.x, -limits.offset, limits.offset),
		y: num(raw.y, fallback.y, -limits.offset, limits.offset)
	}
}

const LEGACY_BIG: Record<string, [number, number]> = {
	'top-left': [0, 0],
	'top-right': [1, 0],
	'bottom-left': [0, 1],
	'bottom-right': [1, 1]
}

/**
 * Converts a version 1 project: a square 3x3 grid with one 2x2 area. Its style was in `style`,
 * and slots[0] was the big area, then the small areas in reading order.
 */
function legacyLayout(raw: Record<string, unknown>): { layout: Layout; slots: unknown[] } {
	const [col, row] = LEGACY_BIG[raw.big as string] ?? [0, 0]
	const big = { col, row, cols: 2, rows: 2 }
	const areas = areasWithBig(3, 3, big)
	const style = (raw.style ?? {}) as Record<string, unknown>
	const layout = sanitizeLayout({ ...style, columns: 3, rows: 3, areas })
	const oldSlots = Array.isArray(raw.slots) ? raw.slots : []
	const small = oldSlots.slice(1)
	const slots = layout.areas.map((area) => (area.cols === 2 ? oldSlots[0] : small.shift()))
	return { layout, slots }
}

const isFormat = (value: unknown): value is Format => value === 'square' || value === 'portrait'

/** The slots of a layout. `images` has the ids of the project images. */
function sanitizeSlots(layout: Layout, value: unknown, images: Set<string>): Slot[] {
	const rawSlots = Array.isArray(value) ? value : []
	// The same image can be in several slots, each with its own crop.
	return layout.areas.map((_, index) => {
		const slot = (rawSlots[index] ?? {}) as Record<string, unknown>
		const imageId = isId(slot.imageId) && images.has(slot.imageId) ? slot.imageId : null
		const result: Slot = { imageId, crop: imageId ? sanitizeCrop(slot.crop) : defaultCrop() }
		// Optional parts: only when they are set, so that the old files stay the same.
		// A transparent color is no color.
		if (typeof slot.fill === 'string' && COLOR.test(slot.fill) && !isTransparent(slot.fill)) {
			result.fill = slot.fill.toLowerCase()
		}
		const text = sanitizeText(slot.text)
		if (text) result.text = text
		return result
	})
}

/** A layer from untrusted data. Without a valid id, it gets `id`; without a color, an empty one. */
function sanitizeLayer(value: unknown, index: number, id: string, images: Set<string>): Layer {
	const raw = (value ?? {}) as Record<string, unknown>
	const layout = sanitizeLayout(raw.layout)
	return {
		id: isId(raw.id) ? raw.id : id,
		name: str(raw.name, '', 60).trim() || `Calque ${index + 1}`,
		visible: raw.visible !== false,
		locked: raw.locked === true,
		opacity: num(raw.opacity, 1, 0, 1),
		color:
			typeof raw.color === 'string' && /^#[0-9a-f]{6}$/i.test(raw.color)
				? raw.color.toLowerCase()
				: '',
		layout,
		slots: sanitizeSlots(layout, raw.slots, images)
	}
}

/**
 * Validates untrusted project data. Throws when the data is not usable.
 * Version 2 (one grid, with the format in the grid) and version 1 (a fixed 3x3 grid) become one
 * layer, with the project id as layer id: the id stays the same until the next save.
 */
export function sanitizeProject(value: unknown, id: string): Project {
	if (!value || typeof value !== 'object') throw new Error('Invalid project')
	const raw = value as Record<string, unknown>
	const base = createProject(id)

	const seen = new Set<string>()
	const images: ImageAsset[] = []
	for (const item of Array.isArray(raw.images) ? raw.images.slice(0, MAX_IMAGES) : []) {
		const image = (item ?? {}) as Record<string, unknown>
		if (!isId(image.id) || seen.has(image.id) || !isImageKey(image.key, id)) continue
		const width = num(image.width, 0, 0, 100_000)
		const height = num(image.height, 0, 0, 100_000)
		if (!width || !height) continue
		seen.add(image.id)
		images.push({ id: image.id, key: image.key, name: str(image.name, '', 200), width, height })
	}

	let format: Format = 'square'
	let layers: Layer[] = []
	if (raw.version === 3) {
		if (isFormat(raw.format)) format = raw.format
		const ids = new Set<string>()
		const rawLayers = Array.isArray(raw.layers) ? raw.layers.slice(0, MAX_LAYERS) : []
		layers = rawLayers.map((item, index) => {
			const layer = sanitizeLayer(item, index, crypto.randomUUID(), seen)
			// Two layers with the same id: the second one gets a new id.
			if (ids.has(layer.id)) layer.id = crypto.randomUUID()
			ids.add(layer.id)
			return layer
		})
	} else if (raw.version === 2) {
		const layout = (raw.layout ?? {}) as Record<string, unknown>
		if (isFormat(layout.format)) format = layout.format
		layers = [sanitizeLayer({ name: 'Calque 1', layout, slots: raw.slots }, 0, id, seen)]
	} else {
		const legacy = legacyLayout(raw)
		layers = [sanitizeLayer({ name: 'Calque 1', ...legacy }, 0, id, seen)]
	}
	if (layers.length === 0) layers = [createLayer('Calque 1', defaultLayout(), id)]
	// The layers without a color (older files) get the free colors, from the bottom up.
	for (const layer of layers) if (!layer.color) layer.color = freeLayerColor(layers)

	return {
		version: 3,
		id,
		name: str(raw.name, base.name, 120).trim() || base.name,
		createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : base.createdAt,
		updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
		format,
		layers,
		images
	}
}

/** Validates untrusted template data. Throws when the data is not usable. */
export function sanitizeTemplate(value: unknown, id: string): Template {
	if (!value || typeof value !== 'object') throw new Error('Invalid template')
	const raw = value as Record<string, unknown>
	if (!raw.layout || typeof raw.layout !== 'object') throw new Error('Invalid template')
	return {
		id,
		name: str(raw.name, '', 60).trim() || 'Sans titre',
		updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
		layout: sanitizeLayout(raw.layout)
	}
}
