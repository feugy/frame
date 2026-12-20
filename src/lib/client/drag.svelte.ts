export type DragSource = { kind: 'slot'; index: number } | { kind: 'image'; id: string }

export type DropTarget = { kind: 'slot'; index: number } | { kind: 'library' } | null

const THRESHOLD = 5

/**
 * Pointer based drag and drop. It works with a mouse, a pen and a touch screen,
 * unlike the HTML drag and drop API.
 */
export class DragState {
	active = $state(false)
	source = $state<DragSource | null>(null)
	image = $state<string | undefined>()
	x = $state(0)
	y = $state(0)
	/** Slot under the pointer, for highlight. */
	target = $state<number | null>(null)
	overLibrary = $state(false)

	constructor(
		private readonly ondrop: (source: DragSource, target: DropTarget) => void,
		private readonly onclick?: (source: DragSource) => void
	) {}

	start(event: PointerEvent, source: DragSource, image: string | undefined) {
		if (event.button !== 0) return
		const startX = event.clientX
		const startY = event.clientY
		let started = false
		this.source = source
		this.image = image

		const move = (moveEvent: PointerEvent) => {
			if (moveEvent.pointerId !== event.pointerId) return
			if (
				!started &&
				Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < THRESHOLD
			)
				return
			started = true
			this.active = true
			this.x = moveEvent.clientX
			this.y = moveEvent.clientY
			const found = this.find(moveEvent.clientX, moveEvent.clientY)
			this.target = found?.kind === 'slot' ? found.index : null
			this.overLibrary = found?.kind === 'library'
		}
		const end = (endEvent: PointerEvent) => {
			if (endEvent.pointerId !== event.pointerId) return
			window.removeEventListener('pointermove', move)
			window.removeEventListener('pointerup', end)
			window.removeEventListener('pointercancel', end)
			if (started && endEvent.type === 'pointerup') {
				this.ondrop(source, this.find(endEvent.clientX, endEvent.clientY))
			} else if (!started && endEvent.type === 'pointerup') {
				this.onclick?.(source)
			}
			this.active = false
			this.source = null
			this.target = null
			this.overLibrary = false
		}
		window.addEventListener('pointermove', move)
		window.addEventListener('pointerup', end)
		window.addEventListener('pointercancel', end)
	}

	private find(x: number, y: number): DropTarget {
		const element = document.elementFromPoint(x, y)
		const slot = element?.closest<HTMLElement>('[data-slot]')
		if (slot) return { kind: 'slot', index: Number(slot.dataset.slot) }
		if (element?.closest('[data-library]')) return { kind: 'library' }
		return null
	}
}
