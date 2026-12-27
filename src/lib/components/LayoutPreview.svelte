<script lang="ts">
	import { areaRects, canvasSize } from '#lib/layout.ts'
	import type { Format, Layout } from '#lib/project.ts'

	/** Small drawing of a layout in a format: the areas, with the global rotation and zoom. */
	let { layout, format }: { layout: Layout; format: Format } = $props()

	const id = $props.id()
	const width = 100
	const height = $derived(canvasSize(format, width).height)
	// Larger margins than in the real layout, so that the areas stay visible at this size.
	const rects = $derived(
		areaRects(
			{ ...layout, padding: Math.max(layout.padding, 60), gap: Math.max(layout.gap, 50) },
			format,
			width
		)
	)
	const transform = $derived(
		`translate(${width / 2 + layout.x * width} ${height / 2 + layout.y * height}) rotate(${layout.rotation}) scale(${layout.zoom}) translate(${-width / 2} ${-height / 2})`
	)
</script>

<svg viewBox="0 0 {width} {height}" class="h-full w-auto max-w-full" aria-hidden="true">
	<clipPath id="clip-{id}">
		<rect {width} {height} />
	</clipPath>
	<rect {width} {height} class="fill-white" />
	<g clip-path="url(#clip-{id})">
		<g {transform}>
			{#each rects as rect, index (index)}
				{@const area = layout.areas[index]}
				<rect
					x={rect.x}
					y={rect.y}
					width={rect.w}
					height={rect.h}
					rx="2"
					class={area.cols > 1 || area.rows > 1 ? 'fill-sky-400' : 'fill-neutral-300'}
				/>
			{/each}
		</g>
	</g>
</svg>
