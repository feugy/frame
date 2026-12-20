<script lang="ts">
	import type { Info } from '@lucide/svelte'
	import type { Snippet } from 'svelte'
	import HelpTip from './HelpTip.svelte'

	interface Props {
		/** A Lucide icon. */
		icon: typeof Info
		title: string
		/** Optional help text, in an (i) tooltip at the right. */
		help?: string
		/** Optional buttons of the group (for example a delete button), before the help. */
		actions?: Snippet
	}

	let { icon: Icon, title, help, actions }: Props = $props()
</script>

<div class="flex min-h-6 items-center justify-between gap-2">
	<h3
		class="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-neutral-500 uppercase"
	>
		<Icon class="size-4" />
		{title}
	</h3>
	{#if actions || help}
		<div class="flex items-center gap-1">
			{@render actions?.()}
			{#if help}
				<HelpTip text={help} label="Aide : {title}" />
			{/if}
		</div>
	{/if}
</div>
