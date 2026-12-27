import { SvelteMap, SvelteSet } from 'svelte/reactivity'
import {
	areaAt,
	canResizeSide,
	mirrorLayout,
	remapSlots,
	resizeAreas,
	resizeSide,
	type Side
} from '../grid'
import {
	clampCrop,
	containZoom,
	coverZoom,
	fitZoom,
	mirrorCrop,
	type Rect,
	rotateCrop,
	slotFrames
} from '../layout'
import {
	type Area,
	type Crop,
	createLayer,
	defaultCrop,
	defaultLayout,
	defaultText,
	emptySlot,
	type Format,
	type Layer,
	type Layout,
	LAYOUT_LIMITS,
	MAX_GRID,
	MAX_IMAGES,
	MAX_LAYERS,
	normalizeAngle,
	type Project,
	sameLayout,
	singleAreas,
	type SlotText,
	hasContent,
	type StyleKey,
	type Template
} from '../project'
import { canvasToBlob, renderToCanvas } from '../render'
import { loadFonts } from './fonts'
import { fileUrl, loadImage, uploadImage } from './images'

const HISTORY_LIMIT = 100
const PREVIEW_SIZE = 480

const serialize = (project: Project) => JSON.stringify({ ...project, updatedAt: '' })

export const EXPORT_FORMATS = {
	jpeg: { label: 'JPEG', type: 'image/jpeg', extension: 'jpg', quality: 0.95 },
	png: { label: 'PNG', type: 'image/png', extension: 'png', quality: undefined },
	webp: { label: 'WebP', type: 'image/webp', extension: 'webp', quality: 0.92 }
} as const

export type ExportFormat = keyof typeof EXPORT_FORMATS

/** A button in a message, for example to undo the last action. */
export interface MessageAction {
	label: string
	run: () => void | Promise<void>
}

export class Editor {
	doc = $state() as Project
	readonly storageMode: 'local' | 'blob'
	/** Id of the layer in edition: the panel, the gestures and the slot selection apply to it. */
	activeLayerId = $state('')
	/**
	 * Selected slot of the active layer. With a selection, the panel and the gestures change this
	 * slot; without selection, they change the grid of the layer.
	 */
	selected = $state<number | null>(null)
	templates = $state<Template[]>([])
	/** Decoded images, by image id. */
	readonly images = new SvelteMap<string, HTMLImageElement>()
	/** Image URLs for thumbnails, by image id. */
	readonly sources = new SvelteMap<string, string>()
	uploading = $state(0)
	/** Slots that wait for an image in upload ("layer id:slot index"): they show a loader. */
	private readonly pendingSlots = new SvelteSet<string>()
	saving = $state(false)
	message = $state<{ kind: 'info' | 'error'; text: string; action?: MessageAction } | null>(null)
	canUndo = $state(false)
	canRedo = $state(false)

	private saved = $state('')
	private committed: string
	private past: string[] = []
	private future: string[] = []
	private messageTimer: ReturnType<typeof setTimeout> | undefined

	dirty = $derived(serialize(this.doc) !== this.saved)

	constructor(project: Project, templates: Template[], storageMode: 'local' | 'blob') {
		this.doc = project
		this.activeLayerId = project.layers.at(-1)?.id ?? ''
		this.templates = templates
		this.storageMode = storageMode
		this.saved = serialize(project)
		this.committed = this.saved
		for (const image of project.images) this.loadAsset(image.id, fileUrl(image.key))
	}

	private loadAsset(id: string, src: string) {
		this.sources.set(id, src)
		loadImage(src)
			.then((image) => this.images.set(id, image))
			.catch((cause) => this.notify('error', (cause as Error).message))
	}

	/** Shows a short message. An action (for example "Annuler") keeps it longer. */
	notify(kind: 'info' | 'error', text: string, action?: MessageAction) {
		this.message = { kind, text, action }
		clearTimeout(this.messageTimer)
		const delay = kind === 'error' ? 8000 : action ? 6000 : 3000
		this.messageTimer = setTimeout(() => (this.message = null), delay)
	}

	/** The active layer (the top layer when the active one is gone, for example after an undo). */
	get layer(): Layer {
		return (
			this.doc.layers.find((layer) => layer.id === this.activeLayerId) ?? this.doc.layers.at(-1)!
		)
	}

	/** True when an image in upload goes to this slot of the active layer. */
	isPending(index: number) {
		return this.pendingSlots.has(`${this.layer.id}:${index}`)
	}

	asset(id: string | null) {
		return id ? this.doc.images.find((image) => image.id === id) : undefined
	}

	// History ---------------------------------------------------------------

	/** Records the current state as one undo step. Call it at the end of a user action. */
	commit() {
		const now = serialize(this.doc)
		if (now === this.committed) return
		this.past.push(this.committed)
		if (this.past.length > HISTORY_LIMIT) this.past.shift()
		this.future = []
		this.committed = now
		this.updateHistoryFlags()
	}

	undo() {
		this.commit()
		const previous = this.past.pop()
		if (!previous) return
		this.future.push(this.committed)
		this.restore(previous)
	}

	redo() {
		const next = this.future.pop()
		if (!next) return
		this.past.push(this.committed)
		this.restore(next)
	}

	private restore(json: string) {
		const updatedAt = this.doc.updatedAt
		this.doc = { ...JSON.parse(json), updatedAt }
		this.committed = json
		if (!this.doc.layers.some((layer) => layer.id === this.activeLayerId)) {
			this.activeLayerId = this.layer.id
			this.selected = null
		}
		if (this.selected !== null && !this.layer.slots[this.selected]) this.selected = null
		this.updateHistoryFlags()
	}

	private updateHistoryFlags() {
		this.canUndo = this.past.length > 0
		this.canRedo = this.future.length > 0
	}

	// Composition -----------------------------------------------------------

	setName(name: string) {
		this.doc.name = name
	}

	/** Image frame of a slot, in base units. Crops are relative to it. */
	frame(index: number): Rect | undefined {
		return slotFrames(this.layer.layout, this.doc.format)[index]
	}

	/** Applies the crop limits again, for example after a change of the frame shapes. */
	private reclamp(layer: Layer = this.layer) {
		const frames = slotFrames(layer.layout, this.doc.format)
		layer.slots.forEach((slot, index) => {
			const asset = this.asset(slot.imageId)
			if (asset && frames[index]) slot.crop = clampCrop(asset, slot.crop, frames[index])
		})
	}

	swap(a: number, b: number) {
		if (a === b) return
		const slots = this.layer.slots
		;[slots[a], slots[b]] = [slots[b], slots[a]]
		this.reclamp()
		this.selected = b
		this.commit()
	}

	/**
	 * Places an image in a slot of a layer (the active layer by default), with a new crop.
	 * The same image can be in several slots.
	 */
	place(index: number, imageId: string, layer: Layer = this.layer) {
		const slot = layer.slots[index]
		if (!slot || slot.imageId === imageId) return
		// The color and the text of the area stay.
		layer.slots[index] = { ...slot, imageId, crop: defaultCrop() }
		this.reclamp(layer)
		if (layer.id === this.layer.id) this.selected = index
		this.commit()
	}

	/** Removes the image of a slot. Its color and its text stay. */
	clearSlot(index: number) {
		const slot = this.layer.slots[index]
		if (!slot) return
		this.layer.slots[index] = { ...slot, imageId: null, crop: defaultCrop() }
		this.commit()
	}

	/** Live update of the text of a slot. Without text, it starts from the default text. */
	setText(index: number, change: Partial<SlotText>) {
		const slot = this.layer.slots[index]
		if (!slot) return
		slot.text = { ...(slot.text ?? defaultText()), ...change }
	}

	/** Slot with its text in edition, on the composition. */
	editingText = $state<number | null>(null)

	/** Edits the text of a slot on the composition. Without text, it starts an empty one. */
	startTextEdit(index: number) {
		const slot = this.layer.slots[index]
		if (!slot) return
		if (this.editingText !== null && this.editingText !== index) this.endTextEdit()
		if (!slot.text) slot.text = defaultText()
		this.selected = index
		this.editingText = index
	}

	/** Ends the text edition: one undo step. An empty text goes away. */
	endTextEdit() {
		const index = this.editingText
		if (index === null) return
		this.editingText = null
		const slot = this.layer.slots[index]
		if (slot?.text && !slot.text.content.trim()) slot.text = null
		this.commit()
	}

	removeText(index: number) {
		if (this.editingText === index) this.editingText = null
		const slot = this.layer.slots[index]
		if (!slot?.text) return
		slot.text = null
		this.commit()
	}

	/** Live update of the plain color of a slot (null: the border color shows). */
	setFill(index: number, color: string | null) {
		const slot = this.layer.slots[index]
		if (slot) slot.fill = color
	}

	/** Removes an image from the project: the slots of all the layers lose it. */
	removeImage(imageId: string) {
		for (const layer of this.doc.layers) {
			for (const [index, slot] of layer.slots.entries()) {
				if (slot.imageId === imageId)
					layer.slots[index] = { ...slot, imageId: null, crop: defaultCrop() }
			}
		}
		this.doc.images = this.doc.images.filter((image) => image.id !== imageId)
		this.commit()
	}

	// Layers ----------------------------------------------------------------

	/** Makes a layer the active one: the panel and the gestures change it. */
	setActiveLayer(id: string) {
		if (id === this.layer.id || !this.doc.layers.some((layer) => layer.id === id)) return
		this.endTextEdit()
		this.activeLayerId = id
		this.selected = null
	}

	private layerById(id: string) {
		return this.doc.layers.find((layer) => layer.id === id)
	}

	/** The first free name: "Calque 1", "Calque 2"… */
	private freeLayerName() {
		const names = new Set(this.doc.layers.map((layer) => layer.name))
		let index = 1
		while (names.has(`Calque ${index}`)) index += 1
		return `Calque ${index}`
	}

	/**
	 * Adds a layer over the active one, and makes it active. "grid": a new grid on a transparent
	 * background; "image": one area that takes the whole image, without margin nor border, for an
	 * image over the other layers; a template: its grid.
	 */
	addLayer(kind: 'grid' | 'image' | Template) {
		if (this.doc.layers.length >= MAX_LAYERS) {
			return this.notify('error', `Limite de ${MAX_LAYERS} calques par projet.`)
		}
		const transparent = '#ffffff00'
		const layout: Layout =
			kind === 'grid'
				? { ...defaultLayout(), background: transparent }
				: kind === 'image'
					? {
							...defaultLayout(),
							columns: 1,
							rows: 1,
							areas: singleAreas(1, 1),
							padding: 0,
							gap: 0,
							borderWidth: 0,
							background: transparent
						}
					: structuredClone($state.snapshot(kind.layout) as Layout)
		const name = typeof kind === 'object' ? kind.name : this.freeLayerName()
		this.insertLayer(createLayer(name, layout))
	}

	/** Inserts a layer over the active one, makes it active, and records one undo step. */
	private insertLayer(layer: Layer) {
		const index = this.doc.layers.findIndex((item) => item.id === this.layer.id)
		this.endTextEdit()
		this.doc.layers.splice(index + 1, 0, layer)
		this.activeLayerId = layer.id
		this.selected = null
		this.commit()
	}

	/** Copies a layer over it, with its content (a new id), and makes the copy active. */
	duplicateLayer(id: string) {
		const layer = this.layerById(id)
		if (!layer) return
		if (this.doc.layers.length >= MAX_LAYERS) {
			return this.notify('error', `Limite de ${MAX_LAYERS} calques par projet.`)
		}
		const copy = structuredClone($state.snapshot(layer) as Layer)
		this.activeLayerId = id
		this.insertLayer({ ...copy, id: crypto.randomUUID(), name: `${layer.name} (copie)` })
	}

	/** Deletes a layer (not the last one). Undo brings it back. */
	deleteLayer(id: string) {
		if (this.doc.layers.length <= 1) return
		const index = this.doc.layers.findIndex((layer) => layer.id === id)
		if (index < 0) return
		if (id === this.layer.id) this.endTextEdit()
		this.doc.layers.splice(index, 1)
		if (id === this.activeLayerId) {
			// The layer under it becomes active (or the new bottom layer).
			this.activeLayerId = this.doc.layers[Math.max(0, index - 1)].id
			this.selected = null
		}
		this.commit()
	}

	/** Moves a layer to a place in the stack (0: bottom). */
	moveLayer(id: string, to: number) {
		const from = this.doc.layers.findIndex((layer) => layer.id === id)
		const target = Math.min(this.doc.layers.length - 1, Math.max(0, to))
		if (from < 0 || from === target) return
		const [layer] = this.doc.layers.splice(from, 1)
		this.doc.layers.splice(target, 0, layer)
		this.commit()
	}

	renameLayer(id: string, name: string) {
		const layer = this.layerById(id)
		const clean = name.trim().slice(0, 60)
		if (!layer || !clean || clean === layer.name) return
		layer.name = clean
		this.commit()
	}

	setLayerVisible(id: string, visible: boolean) {
		const layer = this.layerById(id)
		if (!layer || layer.visible === visible) return
		layer.visible = visible
		this.commit()
	}

	setLayerLocked(id: string, locked: boolean) {
		const layer = this.layerById(id)
		if (!layer || layer.locked === locked) return
		layer.locked = locked
		this.commit()
	}

	/** Live update of the opacity of a layer (0 to 1). Call commit() at the end of the change. */
	setLayerOpacity(id: string, opacity: number) {
		const layer = this.layerById(id)
		if (layer && Number.isFinite(opacity)) layer.opacity = Math.min(1, Math.max(0, opacity))
	}

	// Layout ----------------------------------------------------------------

	/** Live update of a number or a color. Call commit() when the user releases the control. */
	setLayout<K extends StyleKey | 'background' | 'borderColor'>(key: K, value: Layout[K]) {
		this.layer.layout[key] = value
		if (key === 'padding' || key === 'gap' || key === 'borderWidth') this.reclamp()
	}

	/** Live update of the global transform. Call commit() at the end of the gesture. */
	setTransform(change: Partial<Pick<Layout, 'rotation' | 'zoom' | 'x' | 'y'>>) {
		const layout = this.layer.layout
		const { zoom, offset } = LAYOUT_LIMITS
		if (change.rotation !== undefined && Number.isFinite(change.rotation))
			layout.rotation = normalizeAngle(change.rotation)
		if (change.zoom !== undefined && Number.isFinite(change.zoom))
			layout.zoom = Math.min(zoom.max, Math.max(zoom.min, change.zoom))
		if (change.x !== undefined) layout.x = Math.min(offset, Math.max(-offset, change.x))
		if (change.y !== undefined) layout.y = Math.min(offset, Math.max(-offset, change.y))
	}

	/** Smallest zoom where the grid covers the image, and the grid in the center. */
	coverGrid() {
		this.setTransform({ zoom: coverZoom(this.layer.layout, this.doc.format), x: 0, y: 0 })
		this.commit()
	}

	/** Largest zoom where the whole grid is visible, and the grid in the center. */
	fitGrid() {
		this.setTransform({ zoom: fitZoom(this.layer.layout, this.doc.format), x: 0, y: 0 })
		this.commit()
	}

	rotateGridBy(degrees: number) {
		this.setTransform({ rotation: this.layer.layout.rotation + degrees })
		this.commit()
	}

	/** Mirrors the layout. Each image stays with its area, and the images do not change. */
	mirrorGrid(axis: 'horizontal' | 'vertical') {
		const layout = this.layer.layout
		const result = mirrorLayout(layout.areas, this.layer.slots, layout.columns, layout.rows, axis)
		const follow = (index: number | null) => {
			const found = index === null ? -1 : result.order.indexOf(index)
			return found >= 0 ? found : null
		}
		this.selected = follow(this.selected)
		layout.areas = result.areas
		this.layer.slots = result.slots
		this.commit()
	}

	centerGrid() {
		this.setTransform({ x: 0, y: 0 })
		this.commit()
	}

	/** Format of the project: the frames of all the layers change. */
	setFormat(format: Format) {
		this.doc.format = format
		for (const layer of this.doc.layers) this.reclamp(layer)
		this.commit()
	}

	/** Replaces the areas, and gives the images to the new areas by position. */
	private setAreas(
		areas: Area[],
		columns = this.layer.layout.columns,
		rows = this.layer.layout.rows
	) {
		const layout = this.layer.layout
		// The selection follows the first cell of the selected area.
		const follow = (index: number | null) => {
			const first = index === null ? undefined : layout.areas[index]
			const found = first ? areaAt(areas, first.col, first.row) : -1
			return found >= 0 ? found : null
		}
		const selected = follow(this.selected)
		this.layer.slots = remapSlots(layout.areas, this.layer.slots, areas)
		layout.columns = columns
		layout.rows = rows
		layout.areas = areas
		this.reclamp()
		this.selected = selected
		this.commit()
	}

	setGridSize(columns: number, rows: number) {
		const size = (value: number) => Math.min(MAX_GRID, Math.max(1, Math.round(value)))
		this.setAreas(
			resizeAreas(this.layer.layout.areas, size(columns), size(rows)),
			size(columns),
			size(rows)
		)
	}

	/** True when the area can grow (delta 1) or shrink (delta -1) by one cell on this side. */
	canResizeSide(index: number, side: Side, delta: 1 | -1) {
		const { areas, columns, rows } = this.layer.layout
		return canResizeSide(areas, index, side, delta, columns, rows)
	}

	/**
	 * Grows or shrinks an area by one cell on one side. Each image stays with its area.
	 * The area stays selected.
	 */
	resizeSide(index: number, side: Side, delta: 1 | -1) {
		const layout = this.layer.layout
		const result = resizeSide(layout.areas, index, side, delta, layout.columns, layout.rows)
		if (!result) return
		const slots = this.layer.slots
		this.layer.slots = result.origin.map((origin) => (origin >= 0 && slots[origin]) || emptySlot())
		layout.areas = result.areas
		this.reclamp()
		this.selected = result.index
		this.commit()
	}

	// Templates -------------------------------------------------------------

	/** True when the layout of the project is the same as the template. */
	matchesTemplate(template: Template) {
		return sameLayout(template.layout, this.layer.layout)
	}

	/** Copies the template layout into the project. Later template changes do not apply. */
	applyTemplate(template: Template) {
		const layout = structuredClone($state.snapshot(template.layout) as Layout)
		const areas = layout.areas
		this.layer.slots = remapSlots(this.layer.layout.areas, this.layer.slots, areas)
		this.layer.layout = layout
		this.reclamp()
		this.selected = null
		this.commit()
	}

	private async sendTemplate(url: string, method: 'POST' | 'PUT', name: string, layout: Layout) {
		const response = await fetch(url, {
			method,
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ name, layout: $state.snapshot(layout) })
		})
		if (!response.ok) throw new Error(`Modèle non enregistré (${response.status})`)
		return (await response.json()) as Template
	}

	/** Adds or replaces a template in the list, which stays sorted by name. */
	private putTemplate(template: Template) {
		this.templates = [...this.templates.filter((item) => item.id !== template.id), template].sort(
			(a, b) => a.name.localeCompare(b.name, 'fr')
		)
	}

	/**
	 * Saves the current layout as a new template, with the first free name
	 * ("Mise en page 1", "Mise en page 2"…). Returns it, or null on failure.
	 */
	async saveLayout(): Promise<Template | null> {
		const names = new Set(this.templates.map((template) => template.name))
		let index = 1
		while (names.has(`Mise en page ${index}`)) index += 1
		try {
			const name = `Mise en page ${index}`
			const template = await this.sendTemplate('/api/templates', 'POST', name, this.layer.layout)
			this.putTemplate(template)
			this.notify('info', `Mise en page enregistrée : « ${template.name} ».`)
			return template
		} catch (cause) {
			this.notify('error', (cause as Error).message)
			return null
		}
	}

	async renameTemplate(template: Template, name: string) {
		try {
			const url = `/api/templates/${template.id}`
			this.putTemplate(await this.sendTemplate(url, 'PUT', name, template.layout))
		} catch (cause) {
			this.notify('error', (cause as Error).message)
		}
	}

	/** Replaces the layout of a template with the current layout. The message can undo it. */
	async replaceTemplate(template: Template) {
		const previous = $state.snapshot(template.layout) as Layout
		const url = `/api/templates/${template.id}`
		try {
			const saved = await this.sendTemplate(url, 'PUT', template.name, this.layer.layout)
			this.putTemplate(saved)
			this.notify('info', `Modèle « ${saved.name} » enregistré.`, {
				label: 'Annuler',
				run: async () => {
					try {
						this.putTemplate(await this.sendTemplate(url, 'PUT', saved.name, previous))
					} catch (cause) {
						this.notify('error', (cause as Error).message)
					}
				}
			})
		} catch (cause) {
			this.notify('error', (cause as Error).message)
		}
	}

	/** Copies a template: the only way to make a new one. Returns the copy, or null on failure. */
	async duplicateTemplate(template: Template): Promise<Template | null> {
		try {
			const name = `${template.name} (copie)`
			const copy = await this.sendTemplate('/api/templates', 'POST', name, template.layout)
			this.putTemplate(copy)
			return copy
		} catch (cause) {
			this.notify('error', (cause as Error).message)
			return null
		}
	}

	/** Deletes a template. The message can undo it (the template comes back as a new copy). */
	async deleteTemplate(template: Template) {
		if (this.templates.length <= 1) {
			return this.notify('error', 'La dernière mise en page ne peut pas être supprimée.')
		}
		const response = await fetch(`/api/templates/${template.id}`, { method: 'DELETE' })
		if (!response.ok) {
			const { message } = await response.json().catch(() => ({ message: null }))
			return this.notify('error', message ?? `Suppression impossible (${response.status})`)
		}
		this.templates = this.templates.filter((item) => item.id !== template.id)
		const layout = $state.snapshot(template.layout) as Layout
		this.notify('info', `Modèle « ${template.name} » supprimé.`, {
			label: 'Annuler',
			run: async () => {
				try {
					this.putTemplate(await this.sendTemplate('/api/templates', 'POST', template.name, layout))
				} catch (cause) {
					this.notify('error', (cause as Error).message)
				}
			}
		})
	}

	// Crop ------------------------------------------------------------------

	/** Live update with limits. Call commit() at the end of the gesture. */
	setCrop(index: number, change: Partial<Crop>) {
		const slot = this.layer.slots[index]
		const asset = this.asset(slot?.imageId ?? null)
		const frame = this.frame(index)
		if (!slot || !asset || !frame) return
		slot.crop = clampCrop(asset, { ...slot.crop, ...change }, frame)
	}

	zoomBy(index: number, factor: number) {
		const crop = this.layer.slots[index]?.crop
		if (crop) this.setCrop(index, { zoom: crop.zoom * factor })
	}

	/** Live update of the angle, in degrees. Call commit() at the end of the gesture. */
	setRotation(index: number, degrees: number) {
		const slot = this.layer.slots[index]
		const asset = this.asset(slot?.imageId ?? null)
		const frame = this.frame(index)
		if (!slot || !asset || !frame || !Number.isFinite(degrees)) return
		slot.crop = rotateCrop(asset, slot.crop, degrees, frame)
	}

	/** Turns the image by `degrees` (clockwise when positive). */
	rotateBy(index: number, degrees: number) {
		const crop = this.layer.slots[index]?.crop
		if (!crop) return
		this.setRotation(index, crop.rotation + degrees)
		this.commit()
	}

	flip(index: number, axis: 'horizontal' | 'vertical' = 'horizontal') {
		const slot = this.layer.slots[index]
		const asset = this.asset(slot?.imageId ?? null)
		const frame = this.frame(index)
		if (!slot || !asset || !frame) return
		slot.crop = mirrorCrop(asset, slot.crop, frame, axis)
		this.commit()
	}

	fill(index: number) {
		this.setCrop(index, { zoom: 1, x: 0, y: 0 })
		this.commit()
	}

	/** Puts the image back in the center of its frame. The zoom does not change. */
	centerImage(index: number) {
		this.setCrop(index, { x: 0, y: 0 })
		this.commit()
	}

	fit(index: number) {
		const slot = this.layer.slots[index]
		const asset = this.asset(slot?.imageId ?? null)
		const frame = this.frame(index)
		if (!slot || !asset || !frame) return
		this.setCrop(index, { zoom: containZoom(asset, slot.crop, frame), x: 0, y: 0 })
		this.commit()
	}

	// Files -----------------------------------------------------------------

	/** Uploads images. The first one goes to `target`, the others fill the empty slots. */
	async addFiles(files: Iterable<File>, target: number | null = null) {
		const accepted = [...files].filter(
			(file) => file.type.startsWith('image/') || /\.(heic|heif|avif|svg)$/i.test(file.name)
		)
		const room = MAX_IMAGES - this.doc.images.length - this.uploading
		if (accepted.length > room) {
			this.notify('error', `Limite de ${MAX_IMAGES} images par projet.`)
		}
		// Each file gets its slot now, in the active layer (the target, then the slots without image),
		// so that the slot shows a loader during the upload, and two uploads do not take the same
		// slot. The images go to this layer, even when the user activates another one.
		const layer = this.layer
		const key = (slot: number) => `${layer.id}:${slot}`
		const reserved = new Set(this.pendingSlots)
		const freeSlot = () => {
			const index = layer.slots.findIndex((item, i) => !item.imageId && !reserved.has(key(i)))
			return index >= 0 ? index : null
		}
		const queue = accepted.slice(0, Math.max(0, room)).map((file, index) => {
			const slot = index === 0 && target !== null && layer.slots[target] ? target : freeSlot()
			if (slot !== null) reserved.add(key(slot))
			return { file, slot }
		})
		for (const { slot } of queue) if (slot !== null) this.pendingSlots.add(key(slot))
		this.uploading += queue.length
		const worker = async () => {
			for (let item = queue.shift(); item; item = queue.shift()) {
				try {
					const { asset, blob } = await uploadImage(this.doc.id, item.file, this.storageMode)
					this.doc.images.push(asset)
					this.loadAsset(asset.id, URL.createObjectURL(blob))
					// The layer can be gone (undo): the image stays in the list only.
					const target = this.doc.layers.find((item) => item.id === layer.id)
					if (item.slot !== null && target?.slots[item.slot])
						this.place(item.slot, asset.id, target)
					else this.commit()
				} catch (cause) {
					this.notify('error', (cause as Error).message)
				} finally {
					this.uploading -= 1
					if (item.slot !== null) this.pendingSlots.delete(key(item.slot))
				}
			}
		}
		await Promise.all([worker(), worker(), worker()])
	}

	// Save and export ---------------------------------------------------------

	async save() {
		if (this.saving) return
		this.commit()
		this.saving = true
		try {
			const sent = serialize(this.doc)
			const response = await fetch(`/api/projects/${this.doc.id}`, {
				method: 'PUT',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(this.doc)
			})
			if (!response.ok) throw new Error(`Enregistrement impossible (${response.status})`)
			const stored = (await response.json()) as Project
			this.doc.updatedAt = stored.updatedAt
			this.saved = sent
			await this.savePreview().catch(() => {})
			this.notify('info', 'Projet enregistré.')
		} catch (cause) {
			this.notify('error', (cause as Error).message)
		} finally {
			this.saving = false
		}
	}

	private async savePreview() {
		const project = $state.snapshot(this.doc) as Project
		await loadFonts(project)
		// JPEG: the transparent parts become white.
		const canvas = renderToCanvas(project, this.images, PREVIEW_SIZE, '#ffffff')
		const blob = await canvasToBlob(canvas, 'image/jpeg', 0.85)
		await fetch(`/api/projects/${this.doc.id}/preview`, {
			method: 'PUT',
			headers: { 'content-type': 'image/jpeg' },
			body: blob
		})
	}

	/** Empty areas of the visible layers (an area with a color or a text is not empty). */
	missingImages() {
		return this.doc.layers
			.filter((layer) => layer.visible)
			.flatMap((layer) => layer.slots)
			.filter((slot) => !hasContent(slot) || (!!slot.imageId && !this.images.has(slot.imageId)))
			.length
	}

	async export(width: number, format: ExportFormat) {
		const project = $state.snapshot(this.doc) as Project
		await loadFonts(project)
		const { type, extension, quality } = EXPORT_FORMATS[format]
		// JPEG has no transparency: the transparent parts become white (else black).
		const canvas = renderToCanvas(
			project,
			this.images,
			width,
			format === 'jpeg' ? '#ffffff' : undefined
		)
		const blob = await canvasToBlob(canvas, type, quality)
		// Browsers that cannot encode a format return a PNG instead.
		if (blob.type !== type) {
			throw new Error(`Ce navigateur ne sait pas exporter en ${format.toUpperCase()}.`)
		}
		const slug =
			this.doc.name
				.normalize('NFD')
				.replace(/[\u0300-\u036f]/g, '')
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, '-')
				.replace(/^-|-$/g, '') || 'frame'
		const link = document.createElement('a')
		link.href = URL.createObjectURL(blob)
		link.download = `${slug}-${canvas.width}x${canvas.height}.${extension}`
		link.click()
		setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
	}
}
