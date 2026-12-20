<script lang="ts">
	import { Download, LoaderCircle } from '@lucide/svelte'
	import { EXPORT_FORMATS, type Editor, type ExportFormat } from '#lib/client/editor.svelte.ts'
	import { canvasSize } from '#lib/layout.ts'

	let { editor }: { editor: Editor } = $props()

	const doc = $derived(editor.doc)
	const exportWidths = [1080, 1440, 2160]
	let exportWidth = $state(1080)
	let exportFormat = $state<ExportFormat>('jpeg')
	let exporting = $state(false)

	async function runExport() {
		const missing = editor.missingImages()
		if (missing > 0 && !confirm(`${missing} case(s) sans image. Exporter quand même ?`)) return
		exporting = true
		try {
			await editor.export(exportWidth, exportFormat)
		} catch (cause) {
			editor.notify('error', (cause as Error).message)
		} finally {
			exporting = false
		}
	}
</script>

<section>
	<h2
		class="mb-3 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-neutral-500 uppercase"
	>
		<Download class="size-4" />
		Export
	</h2>
	<div class="flex flex-col gap-3">
		<div class="grid grid-cols-2 gap-2">
			<label class="flex flex-col gap-1 text-xs text-neutral-600">
				Taille
				<select bind:value={exportWidth} class="rounded-md border-neutral-300 py-1.5 text-sm">
					{#each exportWidths as width (width)}
						{@const size = canvasSize(doc.layout, width)}
						<option value={width}>{size.width} × {size.height}</option>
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
</section>
