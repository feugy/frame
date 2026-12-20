<script lang="ts">
	import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ImagePlus, Move } from '@lucide/svelte'
	import type { Side } from '#lib/grid.ts'
	import { areaRects, canvasSize, innerRect, type Rect } from '#lib/layout.ts'
	import { renderComposition } from '#lib/render.ts'
	import { untrack } from 'svelte'
	import { BASE_SIZE, FONTS, hasContent, type Project, singleAreas } from '#lib/project.ts'
	import { textBounds, textFont } from '#lib/text.ts'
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
	const layoutMode = $derived(editor.mode === 'layout')
	const layout = $derived(doc.layout)
	const size = $derived(canvasSize(layout))
	const rects = $derived(areaRects(layout))
	const cells = $derived(areaRects({ ...layout, areas: singleAreas(layout.columns, layout.rows) }))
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
		doc.slots.map((slot) => (slot.text ? textFont(slot.text, 1) + slot.text.content : '')).join('|')
	)
	$effect(() => {
		if (!fontKey.replaceAll('|', '')) return
		untrack(() => loadFonts($state.snapshot(editor.doc) as Project)).then(() => (fontsVersion += 1))
	})

	// Text edition ----------------------------------------------------------

	/** The last pointer gesture on a slot moved the image: its click is not a click on the text. */
	let clickMoved = false
	/** The last pointer down on a slot was on its text. */
	let clickOnText = false

	/** Canvas context to measure the texts, as the render does. */
	let measureContext: CanvasRenderingContext2D | null = null

	/** Box of the text of each slot, in base units: a click on it edits the text. */
	const textHits = $derived.by(() => {
		void fontsVersion
		if (layoutMode || typeof document === 'undefined') return []
		measureContext ??= document.createElement('canvas').getContext('2d')
		const context = measureContext
		if (!context) return []
		return doc.slots.map((slot, index) => {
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

	// The edition ends when an other slot gets the selection, or out of image mode.
	$effect(() => {
		const index = editor.editingText
		if (index !== null && (layoutMode || editor.selected !== index))
			untrack(() => editor.endTextEdit())
	})

	/** Fills the editable field once (later renders must not move the caret), and focuses it. */
	function editable(node: HTMLElement) {
		untrack(() => {
			const index = editor.editingText
			node.textContent = (index === null ? '' : doc.slots[index]?.text?.content) ?? ''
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
		// Image mode: the selected image stands out, the others fade.
		// Layout mode: all the images fade, except the image of the selected area.
		const focus = editor.mode === 'image' ? editor.selected : editor.selectedArea
		const fadeAll = editor.mode === 'layout'
		// The text in edition shows in an editable field, not on the canvas.
		const hiddenText = editor.mode === 'image' ? editor.editingText : null
		if (!canvas || !width) return
		const pixels = Math.round(width * (window.devicePixelRatio || 1))
		const target = canvasSize(project.layout, pixels)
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
					placeholders: true,
					ghostSlot: ghost,
					focusSlot: focus,
					fadeAll,
					hiddenText
				})
		})
		return () => cancelAnimationFrame(frame)
	})

	// Image pan and pinch --------------------------------------------------------

	const pointers = new Map<number, { x: number; y: number }>()
	let gesture: {
		slot: number
		pinch?: { distance: number; zoom: number; angle: number; rotation: number }
		/** Start of the gesture, to tell a click from a drag. */
		start: { x: number; y: number }
		moved: boolean
		/** The image was already selected: a click (without drag) clears the selection. */
		toggle: boolean
	} | null = null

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

	function onpointerdown(event: PointerEvent, index: number) {
		if (event.button !== 0 || drag.active) return
		clickMoved = false
		// Read it now: the pointer capture below gives the click to the slot, not to the text.
		clickOnText = !!(event.target as HTMLElement).closest('[data-text-hit]')
		// A click in the slot while its text is in edition ends the edition only: the slot stays selected.
		const wasSelected = editor.selected === index && editor.editingText !== index
		editor.selected = index
		const slot = doc.slots[index]
		if (!slot.imageId) return
		event.stopPropagation()
		;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
		pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
		if (pointers.size === 2) {
			const [a, b] = [...pointers.values()]
			gesture = {
				slot: index,
				pinch: {
					distance: Math.hypot(a.x - b.x, a.y - b.y),
					zoom: slot.crop.zoom,
					angle: angleOf(a, b),
					rotation: slot.crop.rotation
				},
				start: { x: event.clientX, y: event.clientY },
				moved: true,
				toggle: false
			}
			// Two fingers: the crop changes now, so show the hidden part.
			ghostSlot = index
		} else {
			gesture = {
				slot: index,
				start: { x: event.clientX, y: event.clientY },
				moved: false,
				toggle: wasSelected
			}
		}
	}

	function onpointermove(event: PointerEvent) {
		if (!gesture || !pointers.has(event.pointerId)) return
		let previous = pointers.get(event.pointerId)!
		pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
		if (!gesture.moved) {
			// Below a few pixels, the gesture is still a click: nothing moves.
			const distance = Math.hypot(event.clientX - gesture.start.x, event.clientY - gesture.start.y)
			if (distance <= CLICK_DISTANCE) return
			// The click becomes a drag: show the hidden part of the image, and move from the start.
			gesture.moved = true
			ghostSlot = gesture.slot
			previous = gesture.start
		}
		const index = gesture.slot
		if (gesture.pinch && pointers.size >= 2) {
			const [a, b] = [...pointers.values()]
			const distance = Math.hypot(a.x - b.x, a.y - b.y)
			// Two fingers: turn and zoom at the same time.
			editor.setRotation(index, gesture.pinch.rotation + angleOf(a, b) - gesture.pinch.angle)
			editor.setCrop(index, { zoom: (gesture.pinch.zoom * distance) / gesture.pinch.distance })
			return
		}
		const frame = editor.frame(index)
		if (!frame || !scale) return
		const crop = doc.slots[index].crop
		const factor = pointers.size >= 2 ? 0.5 : 1
		const move = toGrid(event.clientX - previous.x, event.clientY - previous.y)
		editor.setCrop(index, {
			x: crop.x + (move.x / (frame.w * scale)) * factor,
			y: crop.y + (move.y / (frame.h * scale)) * factor
		})
	}

	function onpointerup(event: PointerEvent) {
		if (!pointers.delete(event.pointerId)) return
		if (pointers.size > 0 && gesture) {
			gesture.pinch = undefined
			return
		}
		// A second click on the selected image clears the selection.
		if (gesture && gesture.toggle && !gesture.moved) editor.selected = null
		clickMoved = gesture?.moved ?? false
		gesture = null
		ghostSlot = null
		editor.commit()
	}

	// Layout mode: drag moves the grid, two fingers zoom and turn it, a click selects an area --

	const gridPointers = new Map<number, { x: number; y: number }>()
	let gridGesture = $state<{
		start: { x: number; y: number }
		/** Grid position at the start of the move. */
		origin: { x: number; y: number }
		/** Area under the pointer at the start (-1 for none): a click selects it. */
		area: number
		moved: boolean
		pinch?: { distance: number; zoom: number; angle: number; rotation: number }
	} | null>(null)

	function onwrapperdown(event: PointerEvent) {
		if (event.button !== 0) return
		const target = event.target as HTMLElement
		if (!layoutMode) {
			// Image mode: a click outside the images clears the selection.
			if (!target.closest('[data-slot]')) editor.selected = null
			return
		}
		// The buttons on the sides of the selected area keep their clicks.
		if (target.closest('[data-side]')) return
		event.preventDefault()
		;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
		gridPointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
		if (gridPointers.size === 2 && gridGesture) {
			const [a, b] = [...gridPointers.values()]
			gridGesture.moved = true
			gridGesture.pinch = {
				distance: Math.hypot(a.x - b.x, a.y - b.y),
				zoom: layout.zoom,
				angle: angleOf(a, b),
				rotation: layout.rotation
			}
			return
		}
		const area = target.closest<HTMLElement>('[data-area]')
		gridGesture = {
			start: { x: event.clientX, y: event.clientY },
			origin: { x: layout.x, y: layout.y },
			area: area ? Number(area.dataset.area) : -1,
			moved: false
		}
	}

	function onwrappermove(event: PointerEvent) {
		if (!gridGesture || !gridPointers.has(event.pointerId) || !width) return
		gridPointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
		const pinch = gridGesture.pinch
		if (pinch && gridPointers.size >= 2) {
			const [a, b] = [...gridPointers.values()]
			// Two fingers: zoom and turn the grid at the same time.
			editor.setTransform({
				zoom: (pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.distance,
				rotation: pinch.rotation + angleOf(a, b) - pinch.angle
			})
			return
		}
		const dx = event.clientX - gridGesture.start.x
		const dy = event.clientY - gridGesture.start.y
		if (!gridGesture.moved) {
			// Below a few pixels, the gesture is still a click: the grid does not move.
			if (Math.hypot(dx, dy) <= CLICK_DISTANCE) return
			gridGesture.moved = true
		}
		const height = (width * size.height) / size.width
		editor.setTransform({
			x: gridGesture.origin.x + dx / width,
			y: gridGesture.origin.y + dy / height
		})
	}

	function onwrapperup(event: PointerEvent) {
		if (!gridPointers.delete(event.pointerId) || !gridGesture) return
		if (gridPointers.size > 0) {
			// One finger stays: it moves the grid from where it is now.
			const [rest] = [...gridPointers.values()]
			gridGesture.pinch = undefined
			gridGesture.start = rest
			gridGesture.origin = { x: layout.x, y: layout.y }
			return
		}
		if (gridGesture.moved) editor.commit()
		else if (gridGesture.area >= 0) selectArea(gridGesture.area)
		else editor.selectedArea = null
		gridGesture = null
	}

	function onwrappercancel(event: PointerEvent) {
		if (!gridPointers.delete(event.pointerId) || !gridGesture) return
		gridPointers.clear()
		if (gridGesture.moved) editor.commit()
		gridGesture = null
	}

	// Wheel: zoom of the image, or of the grid in layout mode ----------------------------------

	let wheelTimer: ReturnType<typeof setTimeout> | undefined

	function wheel(node: HTMLElement) {
		const handler = (event: WheelEvent) => {
			const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
			const factor = Math.exp(-delta * 0.0015)
			if (layoutMode) {
				// Layout mode: the wheel (or a trackpad pinch) zooms the grid.
				event.preventDefault()
				editor.setTransform({ zoom: layout.zoom * factor })
			} else {
				const target = (event.target as HTMLElement).closest<HTMLElement>('[data-slot]')
				const index = target ? Number(target.dataset.slot) : -1
				if (index < 0 || !doc.slots[index]?.imageId) return
				event.preventDefault()
				editor.selected = index
				editor.zoomBy(index, factor)
				ghostSlot = index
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

	// Layout mode: select an area, then grow or shrink it with the buttons on its sides ---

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

	/** Width of the selection line of an area (border-3), in CSS pixels. */
	const SELECTION_LINE = 3

	const selectedAreaRect = $derived(
		layoutMode && editor.selectedArea !== null ? rects[editor.selectedArea] : undefined
	)

	function selectArea(index: number) {
		editor.selectedArea = editor.selectedArea === index ? null : index
	}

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

<div
	data-composer
	class={[
		'relative w-full touch-none overflow-hidden rounded-sm shadow-lg shadow-black/10 select-none',
		layoutMode && (gridGesture?.moved ? 'cursor-grabbing' : 'cursor-grab')
	]}
	style:aspect-ratio="{size.width} / {size.height}"
	bind:clientWidth={width}
	{@attach wheel}
	onpointerdown={onwrapperdown}
	onpointermove={onwrappermove}
	onpointerup={onwrapperup}
	onpointercancel={onwrappercancel}
	role="presentation"
>
	<canvas bind:this={canvas} class="absolute inset-0 h-full w-full"></canvas>

	<div class="pointer-events-none absolute inset-0" style:transform={gridTransform}>
		{#if layoutMode}
			<!-- The cells of the grid, for reference only. -->
			{#each cells as cell, index (index)}
				<div
					class="absolute bg-sky-500/5 outline outline-sky-500/30"
					style:left={box(cell).left}
					style:top={box(cell).top}
					style:width={box(cell).width}
					style:height={box(cell).height}
				></div>
			{/each}
			{#each rects as rect, index (index)}
				{@const isSelected = editor.selectedArea === index}
				<div
					data-area={index}
					role="button"
					tabindex="0"
					aria-label="Emplacement {index + 1}"
					aria-pressed={isSelected}
					title={isSelected
						? undefined
						: 'Cliquer pour modifier la taille de cet emplacement. Glisser pour déplacer la grille.'}
					class={[
						'pointer-events-auto absolute rounded-sm',
						isSelected
							? 'border-3 border-sky-600 bg-sky-500/15'
							: 'border-2 border-dashed border-sky-500 hover:bg-sky-500/10'
					]}
					style:left={box(rect).left}
					style:top={box(rect).top}
					style:width={box(rect).width}
					style:height={box(rect).height}
					onkeydown={(event) => {
						if (event.key === 'Enter' || event.key === ' ') {
							event.preventDefault()
							selectArea(index)
						}
					}}
				></div>
			{/each}
			{#if selectedAreaRect && editor.selectedArea !== null}
				{@const index = editor.selectedArea}
				{@const rect = selectedAreaRect}
				{#each SIDES as { side, at, out, grow, shrink, growFirst, vertical } (side)}
					{@const canGrow = editor.canResizeSide(index, side, 1)}
					{@const canShrink = editor.canResizeSide(index, side, -1)}
					<!-- Point of the buttons on the edge: the middle of the pair, else the side of the
					     one button (shrink in the area, grow out of it). -->
					{@const shift = canGrow && canShrink ? 0 : canShrink ? 0.5 : -0.5}
					{@const anchor = [50 + out[0] * shift * 100, 50 + out[1] * shift * 100]}
					<!-- A pair sits on the middle of the selection line (3px, in the area). -->
					{@const inset = canGrow && canShrink ? SELECTION_LINE / 2 : 0}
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
							style:left="calc({((rect.x + rect.w * at[0]) / size.width) * 100}% - {out[0] *
								inset}px)"
							style:top="calc({((rect.y + rect.h * at[1]) / size.height) * 100}% - {out[1] *
								inset}px)"
							style:transform-origin="{anchor[0]}% {anchor[1]}%"
							style:transform="translate(-{anchor[0]}%, -{anchor[1]}%) scale({1 / layout.zoom})"
						>
							{#if canGrow}
								<button
									type="button"
									class="flex size-7 items-center justify-center text-sky-700 hover:bg-sky-50"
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
									class="flex size-7 items-center justify-center text-sky-700 hover:bg-sky-50"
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
		{:else}
			{#each rects as rect, index (index)}
				{@const slot = doc.slots[index]}
				{@const isSelected = editor.selected === index}
				{@const target = drag.target === index || fileTarget === index}
				<div
					data-slot={index}
					role="button"
					tabindex="0"
					aria-label={hasContent(slot) ? `Case ${index + 1}` : `Case ${index + 1}, vide`}
					aria-pressed={isSelected}
					class={[
						'group pointer-events-auto absolute outline-offset-2 transition-[outline-color]',
						slot?.imageId ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
						isSelected ? 'outline-2 outline-sky-500' : 'outline-2 outline-transparent',
						target && 'outline-3 outline-amber-500'
					]}
					style:left={box(rect).left}
					style:top={box(rect).top}
					style:width={box(rect).width}
					style:height={box(rect).height}
					style:border-radius="{layout.radius * scale}px"
					onpointerdown={(event) => onpointerdown(event, index)}
					{onpointermove}
					{onpointerup}
					onpointercancel={onpointerup}
					ondblclick={() => {
						// The clicks of a double click do not clear the selection.
						editor.selected = index
						// A text, or an area without image: edit the text. Else: reset the crop.
						if (slot?.text || !slot?.imageId) editor.startTextEdit(index)
						else editor.fill(index)
					}}
					onkeydown={(event) => {
						if (event.key === 'Enter' || event.key === ' ') {
							event.preventDefault()
							editor.selected = index
						}
					}}
					onclick={() => {
						// A click (not a drag) on the text edits it.
						if (clickOnText && !clickMoved) editor.startTextEdit(index)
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
					{#if !hasContent(slot)}
						<!-- Empty area: a click selects it (for a color or a text), the icon adds a photo. -->
						<div class="flex h-full w-full items-center justify-center">
							<button
								type="button"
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
					{:else}
						<button
							type="button"
							title="Glisser pour déplacer le contenu vers une autre case"
							aria-label="Déplacer le contenu de la case"
							class={[
								'absolute top-1.5 left-1.5 flex size-7 cursor-move items-center justify-center rounded-full bg-black/55 text-white shadow transition-opacity',
								isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
							]}
							onpointerdown={(event) => {
								event.stopPropagation()
								event.preventDefault()
								drag.start(
									event,
									{ kind: 'slot', index },
									slot.imageId ? editor.sources.get(slot.imageId) : undefined
								)
							}}
						>
							<Move class="size-4" />
						</button>
					{/if}
				</div>
			{/each}
			{#if editor.editingText !== null && rects[editor.editingText] && doc.slots[editor.editingText]?.text}
				{@const index = editor.editingText}
				{@const text = doc.slots[index].text!}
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
							class="pointer-events-auto max-w-full min-w-[1ch] cursor-text rounded-sm whitespace-pre-wrap outline-2 outline-offset-4 outline-sky-500 outline-dashed [overflow-wrap:anywhere]"
							style:font-family={FONTS[text.font].family}
							style:font-weight={text.bold ? 700 : 400}
							style:font-style={text.italic ? 'italic' : 'normal'}
							style:font-size="{text.size * scale}px"
							style:line-height={text.lineHeight}
							style:letter-spacing="{text.letterSpacing * scale}px"
							style:color={text.color}
							style:text-align={text.align}
							{@attach editable}
							oninput={(event) => editor.setText(index, { content: event.currentTarget.innerText })}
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
		{/if}
	</div>
</div>
