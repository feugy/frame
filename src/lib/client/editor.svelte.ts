import { SvelteMap } from 'svelte/reactivity'
import { clampCrop, mirrorCrop, rotateCrop } from '../layout'
import {
	type BigPosition,
	type Crop,
	defaultCrop,
	MAX_IMAGES,
	type Project,
	type Style
} from '../project'
import { canvasToBlob, renderToCanvas } from '../render'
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

export class Editor {
	doc = $state() as Project
	readonly storageMode: 'local' | 'blob'
	selected = $state<number | null>(null)
	/** Decoded images, by image id. */
	readonly images = new SvelteMap<string, HTMLImageElement>()
	/** Image URLs for thumbnails, by image id. */
	readonly sources = new SvelteMap<string, string>()
	uploading = $state(0)
	saving = $state(false)
	message = $state<{ kind: 'info' | 'error'; text: string } | null>(null)
	canUndo = $state(false)
	canRedo = $state(false)

	private saved = $state('')
	private committed: string
	private past: string[] = []
	private future: string[] = []
	private messageTimer: ReturnType<typeof setTimeout> | undefined

	dirty = $derived(serialize(this.doc) !== this.saved)

	constructor(project: Project, storageMode: 'local' | 'blob') {
		this.doc = project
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

	notify(kind: 'info' | 'error', text: string) {
		this.message = { kind, text }
		clearTimeout(this.messageTimer)
		this.messageTimer = setTimeout(() => (this.message = null), kind === 'error' ? 8000 : 3000)
	}

	asset(id: string | null) {
		return id ? this.doc.images.find((image) => image.id === id) : undefined
	}

	slotOf(imageId: string) {
		return this.doc.slots.findIndex((slot) => slot.imageId === imageId)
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
		if (this.selected !== null && !this.doc.slots[this.selected]) this.selected = null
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

	setBig(position: BigPosition) {
		this.doc.big = position
		this.commit()
	}

	/** Live update. Call commit() when the user releases the control. */
	setStyle<K extends keyof Style>(key: K, value: Style[K]) {
		this.doc.style[key] = value
	}

	swap(a: number, b: number) {
		if (a === b) return
		const slots = this.doc.slots
		;[slots[a], slots[b]] = [slots[b], slots[a]]
		this.selected = b
		this.commit()
	}

	place(index: number, imageId: string) {
		const from = this.slotOf(imageId)
		if (from === index) return
		if (from >= 0) return this.swap(from, index)
		this.doc.slots[index] = { imageId, crop: defaultCrop() }
		this.selected = index
		this.commit()
	}

	clearSlot(index: number) {
		this.doc.slots[index] = { imageId: null, crop: defaultCrop() }
		this.commit()
	}

	removeImage(imageId: string) {
		for (const [index, slot] of this.doc.slots.entries()) {
			if (slot.imageId === imageId) this.doc.slots[index] = { imageId: null, crop: defaultCrop() }
		}
		this.doc.images = this.doc.images.filter((image) => image.id !== imageId)
		this.commit()
	}

	// Crop ------------------------------------------------------------------

	/** Live update with limits. Call commit() at the end of the gesture. */
	setCrop(index: number, change: Partial<Crop>) {
		const slot = this.doc.slots[index]
		const asset = this.asset(slot?.imageId ?? null)
		if (!slot || !asset) return
		slot.crop = clampCrop(asset, { ...slot.crop, ...change })
	}

	zoomBy(index: number, factor: number) {
		const crop = this.doc.slots[index]?.crop
		if (crop) this.setCrop(index, { zoom: crop.zoom * factor })
	}

	/** Live update of the angle, in degrees. Call commit() at the end of the gesture. */
	setRotation(index: number, degrees: number) {
		const slot = this.doc.slots[index]
		const asset = this.asset(slot?.imageId ?? null)
		if (!slot || !asset || !Number.isFinite(degrees)) return
		slot.crop = rotateCrop(asset, slot.crop, degrees)
	}

	/** Turns the image by `degrees` (clockwise when positive). */
	rotateBy(index: number, degrees: number) {
		const crop = this.doc.slots[index]?.crop
		if (!crop) return
		this.setRotation(index, crop.rotation + degrees)
		this.commit()
	}

	flip(index: number) {
		const slot = this.doc.slots[index]
		const asset = this.asset(slot?.imageId ?? null)
		if (!slot || !asset) return
		slot.crop = mirrorCrop(asset, slot.crop)
		this.commit()
	}

	fill(index: number) {
		this.setCrop(index, { zoom: 1, x: 0, y: 0 })
		this.commit()
	}

	fit(index: number) {
		this.setCrop(index, { zoom: 0, x: 0, y: 0 })
		this.commit()
	}

	// Files -----------------------------------------------------------------

	/** Uploads images. The first one goes to `target`, the others fill the empty slots. */
	async addFiles(files: Iterable<File>, target: number | null = null) {
		const accepted = [...files].filter(
			(file) => file.type.startsWith('image/') || /\.(heic|heif|avif)$/i.test(file.name)
		)
		const room = MAX_IMAGES - this.doc.images.length - this.uploading
		if (accepted.length > room) {
			this.notify('error', `Limite de ${MAX_IMAGES} images par projet.`)
		}
		const queue = accepted.slice(0, Math.max(0, room))
		this.uploading += queue.length
		let next = target
		const worker = async () => {
			for (let file = queue.shift(); file; file = queue.shift()) {
				const wanted = next
				next = null
				try {
					const { asset, blob } = await uploadImage(this.doc.id, file, this.storageMode)
					this.doc.images.push(asset)
					this.loadAsset(asset.id, URL.createObjectURL(blob))
					const slot = wanted !== null ? wanted : this.doc.slots.findIndex((item) => !item.imageId)
					if (slot >= 0) this.place(slot, asset.id)
					else this.commit()
				} catch (cause) {
					this.notify('error', (cause as Error).message)
				} finally {
					this.uploading -= 1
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
		const canvas = renderToCanvas($state.snapshot(this.doc) as Project, this.images, PREVIEW_SIZE)
		const blob = await canvasToBlob(canvas, 'image/jpeg', 0.85)
		await fetch(`/api/projects/${this.doc.id}/preview`, {
			method: 'PUT',
			headers: { 'content-type': 'image/jpeg' },
			body: blob
		})
	}

	missingImages() {
		return this.doc.slots.filter((slot) => !slot.imageId || !this.images.has(slot.imageId)).length
	}

	async export(size: number, format: ExportFormat) {
		const canvas = renderToCanvas($state.snapshot(this.doc) as Project, this.images, size)
		const { type, extension, quality } = EXPORT_FORMATS[format]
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
		link.download = `${slug}-${size}.${extension}`
		link.click()
		setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
	}
}
