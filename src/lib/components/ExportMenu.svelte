<script lang="ts">
	import { ChevronDown, Download, LoaderCircle } from '@lucide/svelte'
	import { EXPORT_FORMATS, type Editor, type ExportFormat } from '#lib/client/editor.svelte.ts'
	import { canvasSize } from '#lib/layout.ts'

	/**
	 * Split button of the header: the left part exports with the current settings, the right part
	 * opens the panel with the export settings.
	 */
	let { editor }: { editor: Editor } = $props()

	const EXPORT_WIDTHS = [1080, 1440, 2160]

	let open = $state(false)
	let exportWidth = $state(1080)
	let exportFormat = $state<ExportFormat>('webp')
	let exporting = $state(false)
	let root = $state<HTMLElement>()

	const size = $derived(canvasSize(editor.doc.layout, exportWidth))
	const summary = $derived(`${EXPORT_FORMATS[exportFormat].label}, ${size.width} × ${size.height}`)

	async function runExport() {
		const missing = editor.missingImages()
		if (missing > 0 && !confirm(`${missing} case(s) sans image. Exporter quand même ?`)) return
		exporting = true
		try {
			await editor.export(exportWidth, exportFormat)
			open = false
		} catch (cause) {
			editor.notify('error', (cause as Error).message)
		} finally {
			exporting = false
		}
	}

	// The open panel closes on a click out of it and on Escape. Capture phase: the composer
	// stops the pointer events of its images.
	$effect(() => {
		if (!open) return
		const outside = (event: PointerEvent) => {
			if (!root?.contains(event.target as Node)) open = false
		}
		const escape = (event: KeyboardEvent) => {
			if (event.key === 'Escape') open = false
		}
		window.addEventListener('pointerdown', outside, true)
		window.addEventListener('keydown', escape)
		return () => {
			window.removeEventListener('pointerdown', outside, true)
			window.removeEventListener('keydown', escape)
		}
	})
</script>

<div bind:this={root} class="relative flex shrink-0">
	<button
		type="button"
		class="inline-flex items-center gap-1.5 rounded-l-md bg-sky-600 py-1.5 pr-2 pl-2.5 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-60 sm:pl-3"
		aria-label="Exporter"
		title="Exporter en {summary}"
		disabled={exporting}
		onclick={runExport}
	>
		{#if exporting}
			<LoaderCircle class="size-4 animate-spin" />
		{:else}
			<Download class="size-4" />
		{/if}
		<!-- Small screens: the icon only. -->
		<span class="hidden sm:inline">Exporter</span>
	</button>
	<button
		type="button"
		class="inline-flex items-center rounded-r-md border-l border-sky-400 bg-sky-600 px-1.5 text-white hover:bg-sky-500"
		aria-label="Paramètres d'export"
		title="Paramètres d'export : {summary}"
		aria-haspopup="dialog"
		aria-expanded={open}
		onclick={() => (open = !open)}
	>
		<ChevronDown class="size-4" />
	</button>

	{#if open}
		<div
			role="dialog"
			aria-label="Paramètres d'export"
			class="absolute top-full right-0 z-40 mt-2 flex w-80 flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4 shadow-lg"
		>
			<div class="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
				<label class="flex flex-col gap-1 text-xs text-neutral-600">
					Taille
					<select bind:value={exportWidth} class="rounded-md border-neutral-300 py-1.5 text-sm">
						{#each EXPORT_WIDTHS as width (width)}
							{@const option = canvasSize(editor.doc.layout, width)}
							<option value={width}>{option.width} × {option.height}</option>
						{/each}
					</select>
				</label>
				<label class="flex flex-col gap-1 text-xs text-neutral-600">
					Format
					<select bind:value={exportFormat} class="rounded-md border-neutral-300 py-1.5 text-sm">
						{#each Object.entries(EXPORT_FORMATS) as [value, format] (value)}
							<option {value}>{format.label}</option>
						{/each}
					</select>
				</label>
			</div>
			<button
				type="button"
				class="inline-flex items-center justify-center gap-2 rounded-md bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
				disabled={exporting}
				onclick={runExport}
			>
				{#if exporting}
					<LoaderCircle class="size-4 animate-spin" /> Export…
				{:else}
					<Download class="size-4" /> Exporter l'image
				{/if}
			</button>
		</div>
	{/if}
</div>
