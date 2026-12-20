<script lang="ts">
	import type { Info } from '@lucide/svelte'
	import HelpTip from './HelpTip.svelte'

	interface Props {
		/** A Lucide icon. */
		icon: typeof Info
		title: string
		/** Optional help text, in an (i) tooltip at the right. */
		help?: string
	}

	let { icon: Icon, title, help }: Props = $props()
</script>

<div class="flex min-h-6 items-center justify-between gap-2">
	<h3
		class="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-neutral-500 uppercase"
	>
		<Icon class="size-4" />
		{title}
	</h3>
	{#if help}
		<HelpTip text={help} label="Aide : {title}" />
	{/if}
</div>
