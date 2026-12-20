<script lang="ts">
	import { innerRect, slotRects } from '#lib/layout.ts'
	import { renderComposition } from '#lib/render.ts'
	import type { Project } from '#lib/project.ts'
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
	const rects = $derived(slotRects(doc.big, doc.style, 100))

	// Render ---------------------------------------------------------------

	$effect(() => {
		const project = $state.snapshot(editor.doc) as Project
		const images = new Map(editor.images)
		const ghost = ghostSlot
		if (!canvas || !width) return
		const ratio = window.devicePixelRatio || 1
		const size = Math.round(width * ratio)
		const frame = requestAnimationFrame(() => {
			if (!canvas) return
			if (canvas.width !== size) {
				canvas.width = size
				canvas.height = size
			}
			const ctx = canvas.getContext('2d')
			if (ctx)
				renderComposition(ctx, project, images, { size, placeholders: true, ghostSlot: ghost })
		})
		return () => cancelAnimationFrame(frame)
	})

	// Pan and pinch --------------------------------------------------------------

	const pointers = new Map<number, { x: number; y: number }>()
	let gesture: {
		slot: number
		start: { x: number; y: number; zoom: number }
		pinch?: { distance: number; zoom: number; angle: number; rotation: number }
	} | null = null

	/** Angle of the line from a to b, in degrees (clockwise, screen axes). */
	const angleOf = (a: { x: number; y: number }, b: { x: number; y: number }) =>
		(Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI

	function frameWidth(index: number) {
		return (innerRect(rects[index], doc.style, 100).w / 100) * width
	}

	function onpointerdown(event: PointerEvent, index: number) {
		if (event.button !== 0 || drag.active) return
		editor.selected = index
		const slot = doc.slots[index]
		if (!slot.imageId) return
		;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
		pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
		if (pointers.size === 2) {
			const [a, b] = [...pointers.values()]
			gesture = {
				slot: index,
				start: { x: 0, y: 0, zoom: slot.crop.zoom },
				pinch: {
					distance: Math.hypot(a.x - b.x, a.y - b.y),
					zoom: slot.crop.zoom,
					angle: angleOf(a, b),
					rotation: slot.crop.rotation
				}
			}
		} else {
			gesture = { slot: index, start: { x: event.clientX, y: event.clientY, zoom: slot.crop.zoom } }
		}
		ghostSlot = index
	}

	function onpointermove(event: PointerEvent) {
		if (!gesture || !pointers.has(event.pointerId)) return
		const previous = pointers.get(event.pointerId)!
		pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
		const index = gesture.slot
		if (gesture.pinch && pointers.size >= 2) {
			const [a, b] = [...pointers.values()]
			const distance = Math.hypot(a.x - b.x, a.y - b.y)
			// Two fingers: turn and zoom at the same time.
			editor.setRotation(index, gesture.pinch.rotation + angleOf(a, b) - gesture.pinch.angle)
			editor.setCrop(index, { zoom: (gesture.pinch.zoom * distance) / gesture.pinch.distance })
			return
		}
		const size = frameWidth(index)
		if (!size) return
		const crop = doc.slots[index].crop
		const factor = pointers.size >= 2 ? 0.5 : 1
		editor.setCrop(index, {
			x: crop.x + ((event.clientX - previous.x) / size) * factor,
			y: crop.y + ((event.clientY - previous.y) / size) * factor
		})
	}

	function onpointerup(event: PointerEvent) {
		if (!pointers.delete(event.pointerId)) return
		if (pointers.size > 0 && gesture) {
			gesture.pinch = undefined
			return
		}
		gesture = null
		ghostSlot = null
		editor.commit()
	}

	let wheelTimer: ReturnType<typeof setTimeout> | undefined

	function wheel(node: HTMLElement) {
		const handler = (event: WheelEvent) => {
			const target = (event.target as HTMLElement).closest<HTMLElement>('[data-slot]')
			const index = target ? Number(target.dataset.slot) : -1
			if (index < 0 || !doc.slots[index].imageId) return
			event.preventDefault()
			editor.selected = index
			const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
			editor.zoomBy(index, Math.exp(-delta * 0.0015))
			ghostSlot = index
			clearTimeout(wheelTimer)
			wheelTimer = setTimeout(() => {
				ghostSlot = null
				editor.commit()
			}, 400)
		}
		node.addEventListener('wheel', handler, { passive: false })
		return () => node.removeEventListener('wheel', handler)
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

	const percent = (value: number) => `${value}%`
</script>

<div
	class="relative aspect-square w-full touch-none select-none"
	bind:clientWidth={width}
	{@attach wheel}
>
	<canvas
		bind:this={canvas}
		class="absolute inset-0 h-full w-full rounded-sm shadow-lg shadow-black/10"
	></canvas>
	{#each rects as rect, index (index)}
		{@const slot = doc.slots[index]}
		{@const selected = editor.selected === index}
		{@const target = drag.target === index || fileTarget === index}
		<div
			data-slot={index}
			role="button"
			tabindex="0"
			aria-label={slot.imageId ? `Case ${index + 1}` : `Case ${index + 1}, vide`}
			aria-pressed={selected}
			class={[
				'group absolute outline-offset-2 transition-[outline-color]',
				slot.imageId ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
				selected ? 'outline-2 outline-sky-500' : 'outline-2 outline-transparent',
				target && 'outline-3 outline-amber-500'
			]}
			style:left={percent(rect.x)}
			style:top={percent(rect.y)}
			style:width={percent(rect.w)}
			style:height={percent(rect.h)}
			style:border-radius="{(doc.style.radius / 1080) * width}px"
			onpointerdown={(event) => onpointerdown(event, index)}
			{onpointermove}
			{onpointerup}
			onpointercancel={onpointerup}
			onclick={() => !slot.imageId && onpick(index)}
			ondblclick={() => slot.imageId && editor.fill(index)}
			onkeydown={(event) => {
				if (event.key === 'Enter' || event.key === ' ') {
					event.preventDefault()
					if (slot.imageId) editor.selected = index
					else onpick(index)
				}
			}}
			ondragover={(event) => ondragover(event, index)}
			ondragleave={() => (fileTarget = null)}
			ondrop={(event) => ondrop(event, index)}
		>
			{#if !slot.imageId}
				<div
					class="pointer-events-none flex h-full w-full flex-col items-center justify-center gap-1 text-center text-xs text-neutral-500"
				>
					<span class="text-2xl leading-none">+</span>
					{#if index === 0}<span>Grande image</span>{/if}
				</div>
			{:else}
				<button
					type="button"
					title="Glisser pour déplacer l'image vers une autre case"
					aria-label="Déplacer l'image"
					class={[
						'absolute top-1.5 left-1.5 flex size-7 cursor-move items-center justify-center rounded-full bg-black/55 text-white shadow transition-opacity',
						selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
					]}
					onpointerdown={(event) => {
						event.stopPropagation()
						event.preventDefault()
						drag.start(event, { kind: 'slot', index }, editor.sources.get(slot.imageId!))
					}}
				>
					<svg viewBox="0 0 16 16" class="size-4" fill="currentColor" aria-hidden="true">
						<path
							d="M8 0 5.5 2.5h1.75v4.75H2.5V5.5L0 8l2.5 2.5V8.75h4.75v4.75H5.5L8 16l2.5-2.5H8.75V8.75h4.75v1.75L16 8l-2.5-2.5v1.75H8.75V2.5h1.75z"
						/>
					</svg>
				</button>
			{/if}
		</div>
	{/each}
</div>
