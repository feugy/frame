<script lang="ts">
	import {
		Expand,
		Grid2x2,
		FlipHorizontal2,
		ImageMinus,
		ImagePlus,
		Info,
		LayoutGrid,
		Minus,
		MousePointerClick,
		Plus,
		RotateCcw,
		RotateCw,
		Shrink,
		SlidersHorizontal
	} from '@lucide/svelte'
	import type { Editor } from '#lib/client/editor.svelte.ts'
	import { canResizeArea } from '#lib/grid.ts'
	import { minZoom } from '#lib/layout.ts'
	import { ZOOM_MAX } from '#lib/project.ts'
	import AngleField from './AngleField.svelte'
	import LayoutPanel from './LayoutPanel.svelte'

	let { editor }: { editor: Editor } = $props()

	const doc = $derived(editor.doc)
	const selected = $derived(editor.selected)
	const slot = $derived(selected === null ? undefined : doc.slots[selected])
	const asset = $derived(editor.asset(slot?.imageId ?? null))
	const frame = $derived(selected === null ? undefined : editor.frame(selected))
	const layout = $derived(doc.layout)
	const area = $derived(selected === null ? undefined : layout.areas[selected])

	/** True, or the reason why the area cannot take this size. */
	function canGrow(index: number, cols: number, rows: number): true | string {
		const target = layout.areas[index]
		if (!target) return 'Aucune case'
		if (target.col + cols > layout.columns || target.row + rows > layout.rows)
			return 'Bord de la grille'
		return canResizeArea(layout.areas, index, cols, rows, layout.columns, layout.rows)
			? true
			: 'Une case fusionnée voisine bloque. Réduisez-la ou utilisez « Fusionner » dans Mise en page.'
	}
	const zoomMin = $derived(slot && asset && frame ? minZoom(asset, slot.crop, frame) : 1)

	const ROW =
		'grid grid-cols-[minmax(0,7.5rem)_minmax(5rem,1fr)_3.5rem] items-center gap-x-3 gap-y-3 text-sm'
</script>

{#snippet span(
	label: string,
	value: number,
	grow: true | string,
	onchange: (value: number) => void
)}
	<div class="flex items-center justify-between gap-2 text-sm">
		<span class="text-neutral-700">{label}</span>
		<div class="flex items-center gap-1">
			<button
				type="button"
				class="btn px-1.5 py-1"
				aria-label="{label} : une case de moins"
				disabled={value <= 1}
				onclick={() => onchange(value - 1)}
			>
				<Minus class="size-3.5" />
			</button>
			<span class="w-14 text-center text-xs tabular-nums">{value} case{value > 1 ? 's' : ''}</span>
			<button
				type="button"
				class="btn px-1.5 py-1"
				aria-label="{label} : une case de plus"
				title={grow === true ? undefined : grow}
				disabled={grow !== true}
				onclick={() => onchange(value + 1)}
			>
				<Plus class="size-3.5" />
			</button>
		</div>
	</div>
{/snippet}

{#snippet section(Icon: typeof LayoutGrid, title: string)}
	<h2
		class="mb-3 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-neutral-500 uppercase"
	>
		<Icon class="size-4" />
		{title}
	</h2>
{/snippet}

<div class="flex flex-col gap-6">
	<div class="grid grid-cols-2 gap-1 rounded-lg bg-neutral-100 p-1 text-sm" role="tablist">
		{#each [{ key: 'layout', label: 'Mise en page', icon: LayoutGrid }, { key: 'image', label: 'Image', icon: SlidersHorizontal }] as const as item (item.key)}
			<button
				type="button"
				role="tab"
				aria-selected={editor.panel === item.key}
				class={[
					'inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 font-medium',
					editor.panel === item.key
						? 'bg-white text-neutral-900 shadow-sm'
						: 'text-neutral-500 hover:text-neutral-800'
				]}
				onclick={() => (editor.panel = item.key)}
			>
				<item.icon class="size-4" />
				{item.label}
			</button>
		{/each}
	</div>

	{#if editor.panel === 'layout'}
		<LayoutPanel {editor} />
	{:else}
		<section>
			{@render section(
				SlidersHorizontal,
				selected === null ? 'Image' : `Image - case ${selected + 1}`
			)}
			{#if selected === null || !slot}
				<p class="flex items-center gap-2 text-sm text-neutral-500">
					<MousePointerClick class="size-4 shrink-0" />
					Sélectionnez une case de la grille.
				</p>
			{/if}
			{#if selected !== null && area}
				{@const index = selected}
				<div class="mb-4 flex flex-col gap-2 rounded-lg bg-neutral-50 p-3">
					<p class="flex items-center gap-1.5 text-xs font-medium text-neutral-600">
						<Grid2x2 class="size-3.5" /> Cases occupées dans la grille
					</p>
					{@render span('Largeur', area.cols, canGrow(index, area.cols + 1, area.rows), (value) =>
						editor.setSpan(index, value, area.rows)
					)}
					{@render span('Hauteur', area.rows, canGrow(index, area.cols, area.rows + 1), (value) =>
						editor.setSpan(index, area.cols, value)
					)}
					<p class="text-xs text-neutral-500">
						La case s'agrandit vers la droite et vers le bas. Les images des cases couvertes
						retournent dans la liste.
					</p>
				</div>
			{/if}
			{#if selected === null || !slot}
				<!-- Nothing more to show. -->
			{:else if !slot.imageId}
				<p class="flex items-center gap-2 text-sm text-neutral-500">
					<ImagePlus class="size-4 shrink-0" />
					Case vide. Cliquez dessus ou glissez une image de la liste.
				</p>
			{:else}
				{@const index = selected}
				<div class="flex flex-col gap-3">
					<div class={ROW}>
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
						<AngleField
							label="Angle de rotation, en degrés"
							value={slot.crop.rotation}
							oninput={(degrees) => editor.setRotation(index, degrees)}
							oncommit={() => editor.commit()}
							onstep={(step) => editor.rotateBy(index, step)}
						/>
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
	{/if}
</div>
