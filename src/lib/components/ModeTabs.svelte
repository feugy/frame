<script lang="ts">
	import { LayoutGrid, SlidersHorizontal } from '@lucide/svelte'

	type Mode = 'image' | 'layout'

	interface Props {
		mode: Mode
		/** Changes the edit mode (the page keeps it in the URL). */
		onmode: (mode: Mode) => void
	}

	let { mode, onmode }: Props = $props()

	const MODES = [
		{ key: 'layout', label: 'Mise en page', icon: LayoutGrid },
		{ key: 'image', label: 'Image', icon: SlidersHorizontal }
	] as const
</script>

<div
	class="grid grid-cols-2 gap-1 rounded-lg bg-neutral-100 p-1 text-sm"
	role="tablist"
	aria-label="Mode"
>
	{#each MODES as item (item.key)}
		<button
			type="button"
			role="tab"
			aria-selected={mode === item.key}
			class={[
				'inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1 font-medium whitespace-nowrap',
				mode === item.key
					? 'bg-white text-neutral-900 shadow-sm'
					: 'text-neutral-500 hover:text-neutral-800'
			]}
			onclick={() => onmode(item.key)}
		>
			<item.icon class="size-4" />
			{item.label}
		</button>
	{/each}
</div>
