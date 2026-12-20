<script lang="ts">
	import {
		Expand,
		FlipHorizontal2,
		ImageMinus,
		ImagePlus,
		Info,
		LayoutGrid,
		MousePointerClick,
		RotateCcw,
		RotateCw,
		Shrink,
		SlidersHorizontal
	} from '@lucide/svelte'
	import type { Editor } from '#lib/client/editor.svelte.ts'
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

	const zoomMin = $derived(slot && asset && frame ? minZoom(asset, slot.crop, frame) : 1)

	const ROW =
		'grid grid-cols-[minmax(0,7.5rem)_minmax(5rem,1fr)_3.5rem] items-center gap-x-3 gap-y-3 text-sm'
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
	<div
		class="grid grid-cols-2 gap-1 rounded-lg bg-neutral-100 p-1 text-sm"
		role="tablist"
		aria-label="Mode"
	>
		{#each [{ key: 'layout', label: 'Mise en page', icon: LayoutGrid }, { key: 'image', label: 'Image', icon: SlidersHorizontal }] as const as item (item.key)}
			<button
				type="button"
				role="tab"
				aria-selected={editor.mode === item.key}
				class={[
					'inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 font-medium',
					editor.mode === item.key
						? 'bg-white text-neutral-900 shadow-sm'
						: 'text-neutral-500 hover:text-neutral-800'
				]}
				onclick={() => editor.setMode(item.key)}
			>
				<item.icon class="size-4" />
				{item.label}
			</button>
		{/each}
	</div>

	{#if editor.mode === 'layout'}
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
