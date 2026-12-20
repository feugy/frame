<script lang="ts">
	import { Info } from '@lucide/svelte'

	/** An (i) button that shows a help text on hover or on keyboard focus. */
	let { text, label = 'Aide' }: { text: string; label?: string } = $props()

	const id = $props.id()
</script>

<span class="group/tip relative">
	<button
		type="button"
		class="flex size-6 items-center justify-center rounded-full text-neutral-400 hover:text-neutral-700 focus:text-neutral-700"
		aria-label={label}
		aria-describedby="help-{id}"
	>
		<Info class="size-4" />
	</button>
	<span
		id="help-{id}"
		role="tooltip"
		class="pointer-events-none absolute top-full right-0 z-30 mt-1 hidden w-64 rounded-md bg-neutral-900 p-2.5 text-xs leading-relaxed font-normal tracking-normal text-white normal-case shadow-lg group-focus-within/tip:block group-hover/tip:block"
	>
		{text}
	</span>
</span>
