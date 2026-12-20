<script lang="ts">
	import { ImagePlus, Move } from '@lucide/svelte'
	import { areaAt, expandSelection, rectBetween } from '#lib/grid.ts'
	import { areaRects, canvasSize, type Rect } from '#lib/layout.ts'
	import { renderComposition } from '#lib/render.ts'
	import { BASE_SIZE, type Project, singleAreas } from '#lib/project.ts'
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
	/** Space bar held: drag moves the whole grid. */
	let spaceDown = $state(false)

	/** Plain fill of the areas in layout mode. */
	const SOLID = '#cbd5e1'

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

	// Render ---------------------------------------------------------------

	$effect(() => {
		const project = $state.snapshot(editor.doc) as Project
		const images = new Map(editor.images)
		const ghost = ghostSlot
		// Image mode: the selected image stands out, the others fade.
		const focus = editor.mode === 'image' ? editor.selected : null
		// Layout mode: plain areas instead of the images.
		const solid = editor.mode === 'layout' ? SOLID : null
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
					solid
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

	/** Layout mode only: Option or Space + drag moves the whole grid. */
	const globalGesture = (event: PointerEvent) => layoutMode && (event.altKey || spaceDown)

	function onpointerdown(event: PointerEvent, index: number) {
		if (event.button !== 0 || drag.active) return
		const wasSelected = editor.selected === index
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
		gesture = null
		ghostSlot = null
		editor.commit()
	}

	// Global pan: Option or Space + drag ------------------------------------------

	let gridPan = $state<{
		pointer: number
		x: number
		y: number
		startX: number
		startY: number
	} | null>(null)

	function onwrapperdown(event: PointerEvent) {
		// Image mode: a click outside the images clears the selection.
		if (!layoutMode && event.button === 0 && !(event.target as HTMLElement).closest('[data-slot]'))
			editor.selected = null
		if (event.button !== 0 || !globalGesture(event)) return
		event.preventDefault()
		;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
		gridPan = {
			pointer: event.pointerId,
			x: event.clientX,
			y: event.clientY,
			startX: layout.x,
			startY: layout.y
		}
	}

	function onwrappermove(event: PointerEvent) {
		if (!gridPan || event.pointerId !== gridPan.pointer || !width) return
		const height = (width * size.height) / size.width
		editor.setTransform({
			x: gridPan.startX + (event.clientX - gridPan.x) / width,
			y: gridPan.startY + (event.clientY - gridPan.y) / height
		})
	}

	function onwrapperup(event: PointerEvent) {
		if (!gridPan || event.pointerId !== gridPan.pointer) return
		gridPan = null
		editor.commit()
	}

	const isTyping = (event: KeyboardEvent) => {
		const target = event.target as HTMLElement
		return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
	}

	// Wheel: image zoom, or global zoom with Option ----------------------------------

	let wheelTimer: ReturnType<typeof setTimeout> | undefined

	function wheel(node: HTMLElement) {
		const handler = (event: WheelEvent) => {
			const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
			const factor = Math.exp(-delta * 0.0015)
			if (layoutMode) {
				// Layout mode: Option + wheel zooms the grid.
				if (!event.altKey) return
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

	// Layout mode: drag to merge, click to split --------------------------------------

	let selection = $state<{
		start: { col: number; row: number }
		end: { col: number; row: number }
	} | null>(null)
	const selected = $derived(
		selection ? expandSelection(layout.areas, rectBetween(selection.start, selection.end)) : null
	)
	const selectedRect = $derived(selected ? areaRects({ ...layout, areas: [selected] })[0] : null)

	function cellAt(x: number, y: number) {
		const element = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-cell]')
		if (!element) return null
		const [col, row] = element.dataset.cell!.split(',').map(Number)
		return { col, row }
	}

	function oncelldown(event: PointerEvent, col: number, row: number) {
		// Option or Space: the wrapper moves the whole grid.
		if (event.button !== 0 || globalGesture(event)) return
		event.stopPropagation()
		;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
		selection = { start: { col, row }, end: { col, row } }
	}

	function oncellmove(event: PointerEvent) {
		if (!selection) return
		const cell = cellAt(event.clientX, event.clientY)
		if (cell) selection = { ...selection, end: cell }
	}

	function oncellup() {
		if (!selection || !selected) return
		// Read the derived selection before the reset: it depends on `selection`.
		const merged = selected
		const { start, end } = selection
		selection = null
		if (start.col === end.col && start.row === end.row) {
			// A click selects the area: the side panel shows its size.
			const index = areaAt(layout.areas, start.col, start.row)
			editor.selectedArea = editor.selectedArea === index ? null : index
			return
		}
		const count = layout.areas.filter(
			(area) =>
				area.col >= merged.col &&
				area.row >= merged.row &&
				area.col + area.cols <= merged.col + merged.cols &&
				area.row + area.rows <= merged.row + merged.rows
		).length
		if (count > 1) {
			editor.selectedArea = null
			editor.merge(merged)
			editor.selectedArea = areaAt(editor.doc.layout.areas, merged.col, merged.row)
		}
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

<svelte:window
	onkeydown={(event) => {
		if (event.key === ' ' && layoutMode && !isTyping(event)) {
			event.preventDefault()
			spaceDown = true
		}
	}}
	onkeyup={(event) => {
		if (event.key === ' ') spaceDown = false
	}}
	onblur={() => (spaceDown = false)}
/>

<div
	class={[
		'relative w-full touch-none overflow-hidden rounded-sm shadow-lg shadow-black/10 select-none',
		(spaceDown || gridPan) && 'cursor-grab',
		gridPan && 'cursor-grabbing'
	]}
	style:aspect-ratio="{size.width} / {size.height}"
	bind:clientWidth={width}
	{@attach wheel}
	onpointerdown={onwrapperdown}
	onpointermove={onwrappermove}
	onpointerup={onwrapperup}
	onpointercancel={onwrapperup}
	role="presentation"
>
	<canvas bind:this={canvas} class="absolute inset-0 h-full w-full"></canvas>

	<div class="pointer-events-none absolute inset-0" style:transform={gridTransform}>
		{#if layoutMode}
			{#each cells as cell, index (index)}
				{@const col = index % layout.columns}
				{@const row = Math.floor(index / layout.columns)}
				<div
					data-cell="{col},{row}"
					title="Cliquer pour sélectionner. Glisser vers une autre case pour fusionner."
					class={[
						'pointer-events-auto absolute cursor-crosshair bg-sky-500/5 outline outline-sky-500/30',
						(spaceDown || gridPan) && 'pointer-events-none'
					]}
					style:left={box(cell).left}
					style:top={box(cell).top}
					style:width={box(cell).width}
					style:height={box(cell).height}
					onpointerdown={(event) => oncelldown(event, col, row)}
					onpointermove={oncellmove}
					onpointerup={oncellup}
					onpointercancel={() => (selection = null)}
					role="presentation"
				></div>
			{/each}
			{#each rects as rect, index (index)}
				<div
					class={[
						'absolute rounded-sm',
						editor.selectedArea === index
							? 'border-3 border-sky-600 bg-sky-500/15'
							: 'border-2 border-dashed border-sky-500'
					]}
					style:left={box(rect).left}
					style:top={box(rect).top}
					style:width={box(rect).width}
					style:height={box(rect).height}
				></div>
			{/each}
			{#if selectedRect}
				<div
					class="absolute rounded-sm border-3 border-amber-500 bg-amber-400/25"
					style:left={box(selectedRect).left}
					style:top={box(selectedRect).top}
					style:width={box(selectedRect).width}
					style:height={box(selectedRect).height}
				></div>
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
					aria-label={slot?.imageId ? `Case ${index + 1}` : `Case ${index + 1}, vide`}
					aria-pressed={isSelected}
					class={[
						'group pointer-events-auto absolute outline-offset-2 transition-[outline-color]',
						slot?.imageId ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
						isSelected ? 'outline-2 outline-sky-500' : 'outline-2 outline-transparent',
						target && 'outline-3 outline-amber-500',
						(spaceDown || gridPan) && 'pointer-events-none'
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
					onclick={() => !slot?.imageId && onpick(index)}
					ondblclick={() => {
						if (!slot?.imageId) return
						// The clicks of a double click do not clear the selection.
						editor.selected = index
						editor.fill(index)
					}}
					onkeydown={(event) => {
						if (event.key === 'Enter' || event.key === ' ') {
							event.preventDefault()
							if (slot?.imageId) editor.selected = index
							else onpick(index)
						}
					}}
					ondragover={(event) => ondragover(event, index)}
					ondragleave={() => (fileTarget = null)}
					ondrop={(event) => ondrop(event, index)}
				>
					{#if !slot?.imageId}
						<div
							class="pointer-events-none flex h-full w-full flex-col items-center justify-center gap-1 text-center text-xs text-neutral-500"
						>
							<ImagePlus
								class={rect.w * rect.h > 120_000 ? 'size-8' : 'size-6'}
								strokeWidth={1.5}
							/>
						</div>
					{:else}
						<button
							type="button"
							title="Glisser pour déplacer l'image vers une autre case"
							aria-label="Déplacer l'image"
							class={[
								'absolute top-1.5 left-1.5 flex size-7 cursor-move items-center justify-center rounded-full bg-black/55 text-white shadow transition-opacity',
								isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
							]}
							onpointerdown={(event) => {
								event.stopPropagation()
								event.preventDefault()
								drag.start(event, { kind: 'slot', index }, editor.sources.get(slot.imageId!))
							}}
						>
							<Move class="size-4" />
						</button>
					{/if}
				</div>
			{/each}
		{/if}
	</div>
</div>
