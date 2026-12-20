<script lang="ts">
	import {
		Download,
		Expand,
		FlipHorizontal2,
		Image as ImageIcon,
		ImageMinus,
		ImagePlus,
		Info,
		LayoutGrid,
		LoaderCircle,
		MousePointerClick,
		Palette,
		RotateCcw,
		RotateCw,
		Shrink
	} from '@lucide/svelte'
	import { EXPORT_FORMATS, type Editor, type ExportFormat } from '#lib/client/editor.svelte.ts'
	import { minZoom, slotRects } from '#lib/layout.ts'
	import {
		BIG_POSITIONS,
		type BigPosition,
		STYLE_LIMITS,
		type Style,
		ZOOM_MAX
	} from '#lib/project.ts'

	let { editor }: { editor: Editor } = $props()

	const doc = $derived(editor.doc)
	const selected = $derived(editor.selected)
	const slot = $derived(selected === null ? undefined : doc.slots[selected])
	const asset = $derived(editor.asset(slot?.imageId ?? null))
	const zoomMin = $derived(
		slot && asset ? minZoom(asset, slot.crop, { x: 0, y: 0, w: 1, h: 1 }) : 1
	)

	const positionLabels: Record<BigPosition, string> = {
		'top-left': 'En haut à gauche',
		'top-right': 'En haut à droite',
		'bottom-left': 'En bas à gauche',
		'bottom-right': 'En bas à droite'
	}

	const sliders: { key: keyof typeof STYLE_LIMITS; label: string }[] = [
		{ key: 'gap', label: 'Espacement' },
		{ key: 'padding', label: 'Marge extérieure' },
		{ key: 'borderWidth', label: 'Bordure' },
		{ key: 'radius', label: 'Arrondi' }
	]

	const colors: { key: keyof Pick<Style, 'background' | 'borderColor'>; label: string }[] = [
		{ key: 'background', label: 'Fond' },
		{ key: 'borderColor', label: 'Bordure' }
	]

	/** Text of the angle field while the user types in it. */
	let angleDraft = $state<string | null>(null)

	const formatAngle = (degrees: number) => String(Math.round(degrees * 10) / 10).replace('.', ',')

	/** Accepts "12,5", "12.5", "-3" and "12,5°". */
	function parseAngle(text: string) {
		const value = Number(text.replace(',', '.').replace('°', '').trim())
		return text.trim() && Number.isFinite(value) ? value : null
	}

	let exportSize = $state(1080)
	let exportFormat = $state<ExportFormat>('jpeg')
	let exporting = $state(false)

	async function runExport() {
		const missing = editor.missingImages()
		if (missing > 0 && !confirm(`${missing} case(s) sans image. Exporter quand même ?`)) return
		exporting = true
		try {
			await editor.export(exportSize, exportFormat)
		} catch (cause) {
			editor.notify('error', (cause as Error).message)
		} finally {
			exporting = false
		}
	}
</script>

{#snippet section(Icon: typeof LayoutGrid, title: string)}
	<h2
		class="mb-3 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-neutral-500 uppercase"
	>
		<Icon class="size-4" />
		{title}
	</h2>
{/snippet}

<div class="flex flex-col gap-6">
	<section>
		{@render section(LayoutGrid, 'Grande image')}
		<div class="grid grid-cols-4 gap-2">
			{#each BIG_POSITIONS as position (position)}
				{@const rects = slotRects(position, { ...doc.style, padding: 8, gap: 40 }, 100)}
				<button
					type="button"
					title={positionLabels[position]}
					aria-label={positionLabels[position]}
					aria-pressed={doc.big === position}
					class={[
						'relative aspect-square rounded-md border-2 bg-white p-1',
						doc.big === position ? 'border-sky-500' : 'border-neutral-200 hover:border-neutral-400'
					]}
					onclick={() => editor.setBig(position)}
				>
					<svg viewBox="0 0 100 100" class="h-full w-full" aria-hidden="true">
						{#each rects as rect, index (index)}
							<rect
								x={rect.x}
								y={rect.y}
								width={rect.w}
								height={rect.h}
								rx="3"
								class={index === 0 ? 'fill-sky-400' : 'fill-neutral-300'}
							/>
						{/each}
					</svg>
				</button>
			{/each}
		</div>
	</section>

	<section>
		{@render section(Palette, 'Style')}
		<div class="flex flex-col gap-3">
			<!-- One grid for all rows: the sliders stay aligned and can shrink. -->
			<div
				class="grid grid-cols-[minmax(0,7.5rem)_minmax(5rem,1fr)_3.5rem] items-center gap-x-3 gap-y-3 text-sm"
			>
				{#each sliders as { key, label } (key)}
					{@const limits = STYLE_LIMITS[key]}
					<label class="contents">
						<span class="text-neutral-700">{label}</span>
						<input
							type="range"
							min={limits.min}
							max={limits.max}
							step={limits.step}
							value={doc.style[key]}
							class="w-full min-w-0 accent-sky-500"
							oninput={(event) => editor.setStyle(key, Number(event.currentTarget.value))}
							onchange={() => editor.commit()}
						/>
						<span class="text-right text-xs text-neutral-500 tabular-nums">{doc.style[key]}</span>
					</label>
				{/each}
			</div>
			<div class="flex gap-4">
				{#each colors as { key, label } (key)}
					<label class="flex items-center gap-2 text-sm text-neutral-700">
						<input
							type="color"
							value={doc.style[key]}
							class="size-8 cursor-pointer rounded border border-neutral-300 bg-white p-0.5"
							oninput={(event) => editor.setStyle(key, event.currentTarget.value)}
							onchange={() => editor.commit()}
						/>
						{label}
					</label>
				{/each}
			</div>
			<p class="text-xs text-neutral-500">Valeurs en pixels pour un export de 1080 px.</p>
		</div>
	</section>

	<section>
		{@render section(ImageIcon, selected === null ? 'Image' : `Image - case ${selected + 1}`)}
		{#if selected === null || !slot}
			<p class="flex items-center gap-2 text-sm text-neutral-500">
				<MousePointerClick class="size-4 shrink-0" />
				Sélectionnez une case de la grille.
			</p>
		{:else if !slot.imageId}
			<p class="flex items-center gap-2 text-sm text-neutral-500">
				<ImagePlus class="size-4 shrink-0" />
				Case vide. Cliquez dessus ou glissez une image de la liste.
			</p>
		{:else}
			{@const index = selected}
			<div class="flex flex-col gap-3">
				<div
					class="grid grid-cols-[minmax(0,7.5rem)_minmax(5rem,1fr)_3.5rem] items-center gap-x-3 gap-y-3 text-sm"
				>
					<label class="contents">
						<span class="text-neutral-700">Zoom</span>
						<input
							type="range"
							min={Math.log(zoomMin)}
							max={Math.log(ZOOM_MAX)}
							step="0.01"
							value={Math.log(slot.crop.zoom)}
							class="w-full min-w-0 accent-sky-500"
							oninput={(event) =>
								editor.setCrop(index, { zoom: Math.exp(Number(event.currentTarget.value)) })}
							onchange={() => editor.commit()}
						/>
						<span class="text-right text-xs text-neutral-500 tabular-nums">
							{Math.round(slot.crop.zoom * 100)}%
						</span>
					</label>
					<label class="contents">
						<span class="text-neutral-700">Rotation</span>
						<input
							type="range"
							min="-180"
							max="180"
							step="0.1"
							value={slot.crop.rotation}
							title="Double-clic pour revenir à 0°"
							class="w-full min-w-0 accent-sky-500"
							oninput={(event) => editor.setRotation(index, Number(event.currentTarget.value))}
							onchange={() => editor.commit()}
							ondblclick={() => {
								editor.setRotation(index, 0)
								editor.commit()
							}}
						/>
					</label>
					<div class="flex items-center gap-0.5">
						<input
							type="text"
							inputmode="decimal"
							autocomplete="off"
							aria-label="Angle de rotation, en degrés"
							title="Angle en degrés. ↑ / ↓ : 1° (Maj : 0,1°)"
							value={angleDraft ?? formatAngle(slot.crop.rotation)}
							class="w-full min-w-0 rounded border-neutral-300 px-1 py-0.5 text-right text-xs tabular-nums"
							oninput={(event) => {
								angleDraft = event.currentTarget.value
								const value = parseAngle(angleDraft)
								if (value !== null) editor.setRotation(index, value)
							}}
							onchange={() => {
								angleDraft = null
								editor.commit()
							}}
							onblur={() => (angleDraft = null)}
							onkeydown={(event) => {
								if (event.key === 'Enter') event.currentTarget.blur()
								if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
									event.preventDefault()
									angleDraft = null
									const step = event.shiftKey ? 0.1 : 1
									editor.rotateBy(index, event.key === 'ArrowUp' ? step : -step)
								}
							}}
						/>
						<span class="text-xs text-neutral-500" aria-hidden="true">°</span>
					</div>
				</div>
				<div class="grid grid-cols-3 gap-2 text-xs">
					<button type="button" class="btn" onclick={() => editor.rotateBy(index, -90)}>
						<RotateCcw class="size-4" /> 90°
					</button>
					<button type="button" class="btn" onclick={() => editor.rotateBy(index, 90)}>
						<RotateCw class="size-4" /> 90°
					</button>
					<button
						type="button"
						class={['btn', slot.crop.flip && 'btn-on']}
						onclick={() => editor.flip(index)}
					>
						<FlipHorizontal2 class="size-4" /> Miroir
					</button>
					<button
						type="button"
						class="btn"
						title="L'image couvre la case"
						onclick={() => editor.fill(index)}
					>
						<Expand class="size-4" /> Remplir
					</button>
					<button
						type="button"
						class="btn"
						title="L'image entière est visible"
						onclick={() => editor.fit(index)}
					>
						<Shrink class="size-4" /> Ajuster
					</button>
					<button
						type="button"
						class="btn"
						title="Retirer l'image de la case"
						onclick={() => editor.clearSlot(index)}
					>
						<ImageMinus class="size-4" /> Retirer
					</button>
				</div>
				<p class="flex gap-1.5 text-xs text-neutral-500">
					<Info class="mt-px size-3.5 shrink-0" />
					<span>
						Glissez l'image pour la recadrer. Molette ou pincement pour zoomer. Rotation à deux
						doigts, ou ⌥ + ← / → (Maj : 0,1°). Double-clic pour réinitialiser le cadrage.
					</span>
				</p>
			</div>
		{/if}
	</section>

	<section>
		{@render section(Download, 'Export')}
		<div class="flex flex-col gap-3">
			<div class="grid grid-cols-2 gap-2">
				<label class="flex flex-col gap-1 text-xs text-neutral-600">
					Taille
					<select bind:value={exportSize} class="rounded-md border-neutral-300 py-1.5 text-sm">
						<option value={1080}>1080 × 1080</option>
						<option value={1440}>1440 × 1440</option>
						<option value={2160}>2160 × 2160</option>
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
</div>
