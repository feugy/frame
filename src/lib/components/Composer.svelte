<script lang="ts">
	import {
		ArrowDown,
		ArrowLeft,
		ArrowRight,
		ArrowUp,
		ImagePlus,
		LoaderCircle
	} from '@lucide/svelte'
	import type { Side } from '#lib/grid.ts'
	import {
		areaAtPoint,
		areaRects,
		canvasSize,
		gridOutline,
		growPolygon,
		innerRect,
		type Rect
	} from '#lib/layout.ts'
	import { layerAt, renderComposition } from '#lib/render.ts'
	import { untrack } from 'svelte'
	import { BASE_SIZE, FONTS, hasContent, type Project } from '#lib/project.ts'
	import { DECORATION_THICKNESS, textBounds, textFont, UNDERLINE_OFFSET } from '#lib/text.ts'
	import { loadFonts } from '#lib/client/fonts.ts'
	import type { Editor } from '#lib/client/editor.svelte.ts'
	import type { DragState } from '#lib/client/drag.svelte.ts'

	interface Props {
		editor: Editor
		drag: DragState
		onpick: (slot: number) => void
	}

	let { editor, drag, onpick }: Props = $props()

	let canvas = $state<HTMLCanvasElement>()
	let width = $state(0)
	let ghostSlot = $state<number | null>(null)
	let fileTarget = $state<number | null>(null)

	const doc = $derived(editor.doc)
	/** The active layer: the gestures, the selection and the text edition apply to it. */
	const layer = $derived(editor.layer)
	const layout = $derived(layer.layout)
	const slots = $derived(layer.slots)
	const size = $derived(canvasSize(doc.format))
	const rects = $derived(areaRects(layout, doc.format))
	/**
	 * A length in screen pixels, for an element in the grid space: the global zoom of the grid
	 * scales it, so it is divided by the zoom (the selection lines keep their width at any zoom).
	 */
	const screenPx = (pixels: number) => `${pixels / layout.zoom}px`

	/**
	 * Line of the grid of the active layer, as SVG points (base units): 2 px wide, 2 px out of the
	 * visible part of the grid (the grid cut by the image edges), as for a slot.
	 */
	const outlinePoints = $derived.by(() => {
		const pixel = scale ? 1 / scale : 0
		if (!pixel) return ''
		return growPolygon(gridOutline(layout, doc.format), 3 * pixel)
			.map((point) => `${point.x},${point.y}`)
			.join(' ')
	})

	/** Display pixels for one base unit. */
	const scale = $derived(width / BASE_SIZE)

	/** Same transform as the canvas: the grid turns and scales around its center. */
	const gridTransform = $derived(
		`translate(${layout.x * 100}%, ${layout.y * 100}%) rotate(${layout.rotation}deg) scale(${layout.zoom})`
	)

	const box = (rect: Rect) => ({
		left: `${(rect.x / size.width) * 100}%`,
		top: `${(rect.y / size.height) * 100}%`,
		width: `${(rect.w / size.width) * 100}%`,
		height: `${(rect.h / size.height) * 100}%`
	})

	// Fonts: the canvas draws with the loaded fonts only. Render again when they are ready.
	let fontsVersion = $state(0)
	const fontKey = $derived(
		doc.layers
			.flatMap((item) => item.slots)
			.map((slot) => (slot.text ? textFont(slot.text, 1) + slot.text.content : ''))
			.join('|')
	)
	$effect(() => {
		if (!fontKey.replaceAll('|', '')) return
		untrack(() => loadFonts($state.snapshot(editor.doc) as Project)).then(() => (fontsVersion += 1))
	})

	// Text edition ----------------------------------------------------------

	/**
	 * The text as the user typed it. innerText gives the lines, but also the capitals of
	 * text-transform: read it without the transform, to keep the case of the content.
	 */
	function typedText(node: HTMLElement) {
		const transform = node.style.textTransform
		node.style.textTransform = 'none'
		const text = node.innerText
		node.style.textTransform = transform
		return text
	}

	/** Canvas context to measure the texts, as the render does. */
	let measureContext: CanvasRenderingContext2D | null = null

	/** Box of the text of each slot, in base units: a click on it edits the text. */
	const textHits = $derived.by(() => {
		void fontsVersion
		if (typeof document === 'undefined') return []
		measureContext ??= document.createElement('canvas').getContext('2d')
		const context = measureContext
		if (!context) return []
		return slots.map((slot, index) => {
			const rect = rects[index]
			if (!slot.text || !rect || editor.editingText === index) return null
			context.font = textFont(slot.text, 1)
			context.letterSpacing = `${slot.text.letterSpacing}px`
			const bounds = textBounds(
				slot.text,
				innerRect(rect, layout),
				1,
				(value) => context.measureText(value).width
			)
			// Position in the slot element, in percent of the slot.
			return bounds
				? {
						left: `${((bounds.x - rect.x) / rect.w) * 100}%`,
						top: `${((bounds.y - rect.y) / rect.h) * 100}%`,
						width: `${(bounds.w / rect.w) * 100}%`,
						height: `${(bounds.h / rect.h) * 100}%`
					}
				: null
		})
	})

	// The edition ends when an other slot (or no slot) gets the selection.
	$effect(() => {
		const index = editor.editingText
		if (index !== null && editor.selected !== index) untrack(() => editor.endTextEdit())
	})

	/** Fills the editable field once (later renders must not move the caret), and focuses it. */
	function editable(node: HTMLElement) {
		untrack(() => {
			const index = editor.editingText
			node.textContent = (index === null ? '' : slots[index]?.text?.content) ?? ''
		})
		node.focus()
		const range = document.createRange()
		range.selectNodeContents(node)
		range.collapse(false)
		const selection = getSelection()
		selection?.removeAllRanges()
		selection?.addRange(range)
	}

	// Render ---------------------------------------------------------------

	$effect(() => {
		void fontsVersion
		const project = $state.snapshot(editor.doc) as Project
		const images = new Map(editor.images)
		const ghost = ghostSlot
		// The selected slot stands out, the others fade.
		const focus = editor.selected
		// The text in edition shows in an editable field, not on the canvas.
		const hiddenText = editor.editingText
		if (!canvas || !width) return
		const pixels = Math.round(width * (window.devicePixelRatio || 1))
		const target = canvasSize(project.format, pixels)
		const activeLayer = editor.layer.id
		const frame = requestAnimationFrame(() => {
			if (!canvas) return
			if (canvas.width !== target.width || canvas.height !== target.height) {
				canvas.width = target.width
				canvas.height = target.height
			}
			const ctx = canvas.getContext('2d')
			if (ctx)
				renderComposition(ctx, project, images, {
					width: target.width,
					activeLayer,
					placeholders: true,
					ghostSlot: ghost,
					focusSlot: focus,
					hiddenText
				})
		})
		return () => cancelAnimationFrame(frame)
	})

	// Gestures ------------------------------------------------------------------
	// With a selected slot, the gestures change its image; without selection, they change the grid.

	const pointers = new Map<number, { x: number; y: number }>()
	let gesture = $state<{
		/** The selected slot at the start, else null: the gesture changes the grid. */
		slot: number | null
		/** Slot under the pointer at the start (-1 for none): a click selects it. */
		under: number
		/** The pointer down was on a text: a click edits it. */
		onText: boolean
		/** Slot with its text in edition at the start (the click ends the edition first). */
		editing: number | null
		start: { x: number; y: number }
		/** Grid position at the start of the move. */
		origin: { x: number; y: number }
		moved: boolean
		pinch?: { distance: number; zoom: number; angle: number; rotation: number }
	} | null>(null)

	/** Slot under the last pointer down, for a double click (the pointer capture hides it). */
	let lastUnder = -1

	/** Pointer movement, in pixels, below which a gesture is a click. */
	const CLICK_DISTANCE = 4

	/** Angle of the line from a to b, in degrees (clockwise, screen axes). */
	const angleOf = (a: { x: number; y: number }, b: { x: number; y: number }) =>
		(Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI

	/** Converts a screen movement to the grid space (without global rotation and zoom). */
	function toGrid(dx: number, dy: number) {
		const angle = (layout.rotation * Math.PI) / 180
		const cos = Math.cos(angle)
		const sin = Math.sin(angle)
		return { x: (dx * cos + dy * sin) / layout.zoom, y: (-dx * sin + dy * cos) / layout.zoom }
	}

	/** The selected slot, when it has an image to move. */
	const movable = (slot: number | null) => (slot !== null && slots[slot]?.imageId ? slot : null)

	/** A locked or hidden active layer does not react to the gestures on the composition. */
	const inert = $derived(layer.locked || !layer.visible)

	/**
	 * A click on the composition: the top layer with a visible pixel under the pointer becomes the
	 * active layer, with its area under the pointer selected. Returns false when the click stays on
	 * the active layer.
	 */
	function activateLayerAt(clientX: number, clientY: number) {
		const box = canvas?.getBoundingClientRect()
		if (!box?.width) return false
		const point = { x: (clientX - box.left) / box.width, y: (clientY - box.top) / box.height }
		const project = $state.snapshot(editor.doc) as Project
		const hit = layerAt(project, editor.images, point, layer.id)
		if (!hit || hit === layer.id) return false
		editor.setActiveLayer(hit)
		const target = editor.layer
		const index = areaAtPoint(
			target.layout,
			doc.format,
			point.x * size.width,
			point.y * size.height
		)
		editor.selected = index >= 0 ? index : null
		return true
	}

	function onwrapperdown(event: PointerEvent) {
		if (event.button !== 0 || drag.active) return
		const target = event.target as HTMLElement
		// These elements keep their own clicks: side buttons, "add a photo", the text in edition.
		if (target.closest('[data-side], [data-own-click], [contenteditable]')) return
		;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
		pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
		if (pointers.size === 2 && gesture && !inert) {
			const [a, b] = [...pointers.values()]
			const slot = movable(gesture.slot)
			const crop = slot === null ? null : slots[slot].crop
			gesture.moved = true
			gesture.pinch = {
				distance: Math.hypot(a.x - b.x, a.y - b.y),
				zoom: crop ? crop.zoom : layout.zoom,
				angle: angleOf(a, b),
				rotation: crop ? crop.rotation : layout.rotation
			}
			// Two fingers on an image: show its hidden part.
			if (slot !== null) ghostSlot = slot
			return
		}
		const slotElement = inert ? null : target.closest<HTMLElement>('[data-slot]')
		lastUnder = slotElement ? Number(slotElement.dataset.slot) : -1
		gesture = {
			slot: editor.selected,
			under: lastUnder,
			onText: !!target.closest('[data-text-hit]'),
			editing: editor.editingText,
			start: { x: event.clientX, y: event.clientY },
			origin: { x: layout.x, y: layout.y },
			moved: false
		}
	}

	function onwrappermove(event: PointerEvent) {
		if (!gesture || !pointers.has(event.pointerId) || !width) return
		let previous = pointers.get(event.pointerId)!
		pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
		const slot = gesture.slot === null ? null : movable(gesture.slot)
		const pinch = gesture.pinch
		if (pinch && pointers.size >= 2) {
			const [a, b] = [...pointers.values()]
			const zoom = (pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.distance
			const rotation = pinch.rotation + angleOf(a, b) - pinch.angle
			// Two fingers: zoom and turn the image, or the grid.
			if (slot !== null) {
				editor.setRotation(slot, rotation)
				editor.setCrop(slot, { zoom })
			} else if (gesture.slot === null) editor.setTransform({ zoom, rotation })
			return
		}
		const dx = event.clientX - gesture.start.x
		const dy = event.clientY - gesture.start.y
		if (!gesture.moved) {
			// Below a few pixels, the gesture is still a click: nothing moves.
			if (Math.hypot(dx, dy) <= CLICK_DISTANCE) return
			gesture.moved = true
			previous = gesture.start
			if (slot !== null && !inert) ghostSlot = slot
		}
		// A locked or hidden layer does not move (a drag on it does nothing, it is not a click).
		if (inert) return
		if (gesture.slot === null) {
			const height = (width * size.height) / size.width
			editor.setTransform({ x: gesture.origin.x + dx / width, y: gesture.origin.y + dy / height })
			return
		}
		if (slot === null) return
		const frame = editor.frame(slot)
		if (!frame || !scale) return
		const crop = slots[slot].crop
		const factor = pointers.size >= 2 ? 0.5 : 1
		const move = toGrid(event.clientX - previous.x, event.clientY - previous.y)
		editor.setCrop(slot, {
			x: crop.x + (move.x / (frame.w * scale)) * factor,
			y: crop.y + (move.y / (frame.h * scale)) * factor
		})
	}

	function onwrapperup(event: PointerEvent) {
		if (!pointers.delete(event.pointerId) || !gesture) return
		if (pointers.size > 0) {
			// One finger stays: it goes on from where it is now.
			const [rest] = [...pointers.values()]
			gesture.pinch = undefined
			gesture.start = rest
			gesture.origin = { x: layout.x, y: layout.y }
			return
		}
		const done = gesture
		gesture = null
		ghostSlot = null
		if (done.moved) {
			editor.commit()
			return
		}
		// A click. On a visible part of another layer: this layer becomes active.
		if (activateLayerAt(done.start.x, done.start.y)) return
		if (inert) editor.selected = null
		else if (done.under < 0) editor.selected = null
		else if (done.onText) editor.startTextEdit(done.under)
		// A second click on the selected slot clears the selection, except to end a text edition.
		else if (editor.selected === done.under && done.editing !== done.under) editor.selected = null
		else editor.selected = done.under
	}

	function onwrappercancel(event: PointerEvent) {
		if (!pointers.delete(event.pointerId) || !gesture) return
		pointers.clear()
		if (gesture.moved) editor.commit()
		gesture = null
		ghostSlot = null
	}

	function onwrapperdblclick() {
		if (inert) return
		const index = lastUnder
		if (index < 0 || !slots[index]) return
		const slot = slots[index]
		// The clicks of a double click do not clear the selection.
		editor.selected = index
		// A text, or an area without image: edit the text. Else: reset the crop.
		if (slot.text || !slot.imageId) editor.startTextEdit(index)
		else editor.fill(index)
	}

	// Wheel: zoom of the selected image, or of the grid without selection ----------------------

	let wheelTimer: ReturnType<typeof setTimeout> | undefined

	function wheel(node: HTMLElement) {
		const handler = (event: WheelEvent) => {
			if (inert) return
			const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
			const factor = Math.exp(-delta * 0.0015)
			const selected = editor.selected
			if (selected === null) {
				// The wheel (or a trackpad pinch) zooms the grid.
				event.preventDefault()
				editor.setTransform({ zoom: layout.zoom * factor })
			} else {
				const slot = movable(selected)
				if (slot === null) return
				event.preventDefault()
				editor.zoomBy(slot, factor)
				ghostSlot = slot
			}
			clearTimeout(wheelTimer)
			wheelTimer = setTimeout(() => {
				ghostSlot = null
				editor.commit()
			}, 400)
		}
		node.addEventListener('wheel', handler, { passive: false })
		return () => node.removeEventListener('wheel', handler)
	}

	// The selected slot grows or shrinks with the buttons on its sides ---------------------

	const SIDES: {
		side: Side
		/** Position on the area edge, from 0 to 1. */
		at: [number, number]
		/** Direction out of the area. */
		out: [number, number]
		/** The pair of buttons: grow (out of the area), then shrink (into the area). */
		grow: { icon: typeof ArrowUp; label: string }
		shrink: { icon: typeof ArrowUp; label: string }
		/** True when the grow button comes first (top and left sides). */
		growFirst: boolean
		vertical: boolean
	}[] = [
		{
			side: 'top',
			at: [0.5, 0],
			out: [0, -1],
			grow: { icon: ArrowUp, label: 'Étendre vers le haut' },
			shrink: { icon: ArrowDown, label: 'Réduire par le haut' },
			growFirst: true,
			vertical: true
		},
		{
			side: 'right',
			at: [1, 0.5],
			out: [1, 0],
			grow: { icon: ArrowRight, label: 'Étendre vers la droite' },
			shrink: { icon: ArrowLeft, label: 'Réduire par la droite' },
			growFirst: false,
			vertical: false
		},
		{
			side: 'bottom',
			at: [0.5, 1],
			out: [0, 1],
			grow: { icon: ArrowDown, label: 'Étendre vers le bas' },
			shrink: { icon: ArrowUp, label: 'Réduire par le bas' },
			growFirst: false,
			vertical: true
		},
		{
			side: 'left',
			at: [0, 0.5],
			out: [-1, 0],
			grow: { icon: ArrowLeft, label: 'Étendre vers la gauche' },
			shrink: { icon: ArrowRight, label: 'Réduire par la gauche' },
			growFirst: true,
			vertical: false
		}
	]

	/**
	 * Middle of the selection line of a slot, out of the slot, in CSS pixels
	 * (a 3 px line 2 px out of the slot: 2 + 3 / 2).
	 */
	const SELECTION_LINE_MIDDLE = 3.5

	const selectedRect = $derived(editor.selected === null ? undefined : rects[editor.selected])

	// File drop --------------------------------------------------------------

	const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false

	function ondragover(event: DragEvent, index: number) {
		if (!hasFiles(event)) return
		event.preventDefault()
		fileTarget = index
	}

	function ondrop(event: DragEvent, index: number) {
		if (!hasFiles(event)) return
		event.preventDefault()
		event.stopPropagation()
		fileTarget = null
		editor.addFiles(event.dataTransfer?.files ?? [], index)
	}
</script>

<!-- The colors of the active layer, for its lines: in the composition and out of it. -->
<div class="relative w-full" style:--layer={layer.color} style:--layer-soft="{layer.color}80">
	<div
		data-composer
		class={[
			'relative w-full touch-none overflow-hidden rounded-sm shadow-lg shadow-black/10 select-none',
			gesture?.moved ? 'cursor-grabbing' : 'cursor-grab'
		]}
		style:aspect-ratio="{size.width} / {size.height}"
		bind:clientWidth={width}
		{@attach wheel}
		onpointerdown={onwrapperdown}
		onpointermove={onwrappermove}
		onpointerup={onwrapperup}
		onpointercancel={onwrappercancel}
		ondblclick={onwrapperdblclick}
		role="presentation"
	>
		<!-- A checkerboard under the canvas: it shows through the transparent parts. -->
		<canvas
			bind:this={canvas}
			class="absolute inset-0 h-full w-full bg-[repeating-conic-gradient(#e5e5e5_0_25%,#ffffff_0_50%)] bg-size-[16px_16px]"
		></canvas>

		<div class="pointer-events-none absolute inset-0" style:transform={gridTransform}>
			{#each rects as rect, index (index)}
				{@const slot = slots[index]}
				{@const isSelected = editor.selected === index}
				{@const target = drag.target === index || fileTarget === index}
				<!-- The gestures are on the composer: a slot keeps the keyboard, the file drop and its text. -->
				<div
					data-slot={index}
					role="button"
					tabindex="0"
					aria-label={hasContent(slot) ? `Case ${index + 1}` : `Case ${index + 1}, vide`}
					aria-pressed={isSelected}
					class={[
						'pointer-events-auto absolute outline-solid transition-[outline-color]',
						// A click selects the slot; the selected photo moves with a drag.
						gesture?.moved
							? 'cursor-grabbing'
							: isSelected && slot.imageId
								? 'cursor-grab'
								: 'cursor-pointer',
						isSelected
							? 'outline-[color:var(--layer)]'
							: 'outline-transparent hover:outline-[color:var(--layer-soft)]',
						target && 'outline-amber-500'
					]}
					style:outline-width={screenPx(isSelected || target ? 3 : 2)}
					style:outline-offset={screenPx(2)}
					style:left={box(rect).left}
					style:top={box(rect).top}
					style:width={box(rect).width}
					style:height={box(rect).height}
					style:border-radius="{layout.radius * scale}px"
					onkeydown={(event) => {
						if (event.key === 'Enter' || event.key === ' ') {
							event.preventDefault()
							editor.selected = index
						}
					}}
					ondragover={(event) => ondragover(event, index)}
					ondragleave={() => (fileTarget = null)}
					ondrop={(event) => ondrop(event, index)}
				>
					{#if textHits[index]}
						{@const hit = textHits[index]}
						<div
							data-text-hit
							class="absolute cursor-text"
							title="Cliquer pour modifier le texte"
							style:left={hit.left}
							style:top={hit.top}
							style:width={hit.width}
							style:height={hit.height}
						></div>
					{/if}
					{#if editor.isPending(index)}
						<!-- An image for this slot is in upload. -->
						<div
							class="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-white/60 text-xs text-neutral-600"
							aria-live="polite"
						>
							<LoaderCircle class="size-6 animate-spin" />
							Envoi…
						</div>
					{:else if !hasContent(slot)}
						<!-- Empty area: a click selects it (for a color or a text), the icon adds a photo. -->
						<div class="flex h-full w-full items-center justify-center">
							<button
								type="button"
								data-own-click
								class="rounded-full p-2 text-neutral-500 hover:bg-black/5 hover:text-neutral-800"
								title="Ajouter une photo"
								aria-label="Ajouter une photo dans la case {index + 1}"
								onclick={() => onpick(index)}
							>
								<ImagePlus
									class={rect.w * rect.h > 120_000 ? 'size-8' : 'size-6'}
									strokeWidth={1.5}
								/>
							</button>
						</div>
					{/if}
				</div>
			{/each}
			{#if selectedRect && editor.selected !== null}
				{@const index = editor.selected}
				{@const rect = selectedRect}
				{#each SIDES as { side, at, out, grow, shrink, growFirst, vertical } (side)}
					{@const canGrow = editor.canResizeSide(index, side, 1)}
					{@const canShrink = editor.canResizeSide(index, side, -1)}
					<!-- Point of the buttons on the edge: the middle of the pair, else the side of the
				     one button (shrink in the area, grow out of it). -->
					{@const shift = canGrow && canShrink ? 0 : canShrink ? 0.5 : -0.5}
					{@const anchor = [50 + out[0] * shift * 100, 50 + out[1] * shift * 100]}
					<!-- A pair sits on the middle of the selection line (out of the area). -->
					{@const inset = canGrow && canShrink ? -SELECTION_LINE_MIDDLE : 0}
					{#if canGrow || canShrink}
						<div
							data-side={side}
							class={[
								'pointer-events-auto absolute z-10 flex overflow-hidden rounded-full bg-white shadow-md ring-1 ring-black/10',
								vertical
									? growFirst
										? 'flex-col'
										: 'flex-col-reverse'
									: growFirst
										? 'flex-row'
										: 'flex-row-reverse'
							]}
							style:left="calc({((rect.x + rect.w * at[0]) / size.width) * 100}% - {screenPx(
								out[0] * inset
							)})"
							style:top="calc({((rect.y + rect.h * at[1]) / size.height) * 100}% - {screenPx(
								out[1] * inset
							)})"
							style:transform-origin="{anchor[0]}% {anchor[1]}%"
							style:transform="translate(-{anchor[0]}%, -{anchor[1]}%) scale({1 / layout.zoom})"
						>
							{#if canGrow}
								<button
									type="button"
									class="flex size-7 items-center justify-center text-[color:var(--layer)] hover:bg-neutral-50"
									aria-label={grow.label}
									title={grow.label}
									onclick={() => editor.resizeSide(index, side, 1)}
								>
									<grow.icon class="size-4" strokeWidth={2.5} />
								</button>
							{/if}
							{#if canShrink}
								<button
									type="button"
									class="flex size-7 items-center justify-center text-[color:var(--layer)] hover:bg-neutral-50"
									aria-label={shrink.label}
									title={shrink.label}
									onclick={() => editor.resizeSide(index, side, -1)}
								>
									<shrink.icon class="size-4" strokeWidth={2.5} />
								</button>
							{/if}
						</div>
					{/if}
				{/each}
			{/if}
			{#if editor.editingText !== null && rects[editor.editingText] && slots[editor.editingText]?.text}
				{@const index = editor.editingText}
				{@const text = slots[index].text!}
				{@const frame = innerRect(rects[index], layout)}
				{@const padding = Math.min(text.padding, frame.w / 2, frame.h / 2) * scale}
				<!-- The text in edition, on its area: same font, size, color and place as on the canvas. -->
				<div
					class={[
						'pointer-events-none absolute flex',
						{ left: 'justify-start', center: 'justify-center', right: 'justify-end' }[text.anchor],
						{ top: 'items-start', middle: 'items-center', bottom: 'items-end' }[text.valign]
					]}
					style:left={box(frame).left}
					style:top={box(frame).top}
					style:width={box(frame).width}
					style:height={box(frame).height}
					style:padding="{padding}px"
				>
					{#key index}
						<div
							contenteditable="plaintext-only"
							role="textbox"
							tabindex="0"
							aria-multiline="true"
							aria-label="Texte de la case {index + 1}"
							class="pointer-events-auto max-w-full min-w-[1ch] cursor-text rounded-sm whitespace-pre-wrap outline-[color:var(--layer)] outline-dashed [overflow-wrap:anywhere]"
							style:outline-width={screenPx(2)}
							style:outline-offset={screenPx(4)}
							style:font-family={FONTS[text.font].family}
							style:font-weight={text.bold ? 700 : 400}
							style:font-style={text.italic ? 'italic' : 'normal'}
							style:text-decoration-line={[
								text.underline && 'underline',
								text.strike && 'line-through'
							]
								.filter(Boolean)
								.join(' ') || 'none'}
							style:text-decoration-thickness="{DECORATION_THICKNESS}em"
							style:text-underline-offset="{UNDERLINE_OFFSET}em"
							style:text-transform={text.uppercase ? 'uppercase' : 'none'}
							style:font-size="{text.size * scale}px"
							style:line-height={text.lineHeight}
							style:letter-spacing="{text.letterSpacing * scale}px"
							style:color={text.color}
							style:text-align={text.align}
							{@attach editable}
							oninput={(event) =>
								editor.setText(index, { content: typedText(event.currentTarget) })}
							onblur={() => editor.endTextEdit()}
							onpointerdown={(event) => event.stopPropagation()}
							onkeydown={(event) => {
								if (event.key === 'Escape') {
									event.stopPropagation()
									event.currentTarget.blur()
								}
							}}
						></div>
					{/key}
				</div>
			{/if}
		</div>
	</div>
	<!-- The grid of the active layer, when no slot is selected: a dashed line of the layer color,
	     2 px out of the visible part of the grid, as for a slot. Out of the composition (it does not
	     cut it): on the image edge, the line is out of the image. A selected slot has a line of the
	     layer color, and the grid has none. -->
	{#if outlinePoints && editor.selected === null}
		<svg
			class="pointer-events-none absolute inset-0 size-full overflow-visible"
			viewBox="0 0 {size.width} {size.height}"
			preserveAspectRatio="none"
			aria-hidden="true"
		>
			<polygon
				points={outlinePoints}
				fill="none"
				stroke-width="2"
				stroke-dasharray="6 4"
				vector-effect="non-scaling-stroke"
				style:stroke="var(--layer)"
			/>
		</svg>
	{/if}
</div>
