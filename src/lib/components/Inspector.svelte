<script lang="ts">
	import {
		Crop,
		Expand,
		FileImage,
		CaretsToAxisDashedHorizontal,
		CaretsToAxisDashedVertical,
		ImageMinus,
		ImagePlus,
		Info,
		LayoutGrid,
		MousePointerClick,
		RotateCcw,
		RotateCw,
		Shrink,
		SlidersHorizontal,
		Trash2,
		Wand,
		ZoomIn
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

	/** Icon, slider, value: the slider gets the space. */
	const ROW =
		'grid grid-cols-[1.25rem_minmax(5rem,1fr)_3.5rem] items-center gap-x-2.5 gap-y-3 text-sm'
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
			{:else if !slot.imageId || !asset}
				<p class="flex items-center gap-2 text-sm text-neutral-500">
					<ImagePlus class="size-4 shrink-0" />
					Case vide. Cliquez dessus ou glissez une image de la liste.
				</p>
			{:else}
				{@const index = selected}
				{@const image = asset}
				<div class="flex flex-col gap-4">
					<div class="-mt-1 flex items-center gap-2">
						<FileImage class="size-4 shrink-0 text-neutral-400" />
						<span class="min-w-0 flex-1 truncate text-sm text-neutral-700" title={image.name}>
							{image.name || 'Image sans nom'}
						</span>
						<button
							type="button"
							class="btn p-1.5"
							title="Retirer l'image de la case (elle reste dans la liste)"
							aria-label="Retirer l'image de la case"
							onclick={() => editor.clearSlot(index)}
						>
							<ImageMinus class="size-4" />
						</button>
						<button
							type="button"
							class="btn p-1.5 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
							title="Supprimer l'image du projet"
							aria-label="Supprimer l'image du projet"
							onclick={() => editor.removeImage(image.id)}
						>
							<Trash2 class="size-4" />
						</button>
					</div>

					<div class="mt-3 flex flex-col gap-3">
						<div class="flex items-center justify-between">
							<h3
								class="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-neutral-500 uppercase"
							>
								<Crop class="size-4" /> Cadrage
							</h3>
							<span class="group/tip relative">
								<button
									type="button"
									class="flex size-6 items-center justify-center rounded-full text-neutral-400 hover:text-neutral-700 focus:text-neutral-700"
									aria-label="Aide pour le cadrage"
									aria-describedby="crop-help"
								>
									<Info class="size-4" />
								</button>
								<span
									id="crop-help"
									role="tooltip"
									class="pointer-events-none absolute top-full right-0 z-30 mt-1 hidden w-64 rounded-md bg-neutral-900 p-2.5 text-xs leading-relaxed text-white shadow-lg group-focus-within/tip:block group-hover/tip:block"
								>
									Glissez l'image pour la déplacer dans sa case. Molette ou pincement pour zoomer.
									Rotation à deux doigts, ou ⌥ + ← / → (Maj : 0,1°). Double-clic sur l'image pour
									réinitialiser le cadrage. Double-clic sur un curseur pour le remettre à zéro.
								</span>
							</span>
						</div>
						<div class={ROW}>
							<label class="contents">
								<span class="flex justify-center text-neutral-500" title="Zoom">
									<ZoomIn class="size-4" />
									<span class="sr-only">Zoom</span>
								</span>
								<input
									type="range"
									min={Math.log(zoomMin)}
									max={Math.log(ZOOM_MAX)}
									step="0.01"
									value={Math.log(slot.crop.zoom)}
									title="Zoom. Double-clic pour revenir à 100 %"
									class="w-full min-w-0 accent-sky-500"
									oninput={(event) =>
										editor.setCrop(index, { zoom: Math.exp(Number(event.currentTarget.value)) })}
									onchange={() => editor.commit()}
									ondblclick={() => editor.fill(index)}
								/>
								<span class="text-right text-xs text-neutral-500 tabular-nums">
									{Math.round(slot.crop.zoom * 100)}%
								</span>
							</label>
							<label class="contents">
								<span class="flex justify-center text-neutral-500" title="Rotation">
									<RotateCw class="size-4" />
									<span class="sr-only">Rotation</span>
								</span>
								<input
									type="range"
									min="-180"
									max="180"
									step="0.1"
									value={slot.crop.rotation}
									title="Rotation. Double-clic pour revenir à 0°"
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
					</div>

					<div class="mt-3 flex flex-col gap-3">
						<h3
							class="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-neutral-500 uppercase"
						>
							<Wand class="size-4" /> Transformation
						</h3>
						<div class="grid grid-cols-2 gap-2 text-xs">
							<button
								type="button"
								class="btn"
								title="Tourner de 90° vers la gauche"
								onclick={() => editor.rotateBy(index, -90)}
							>
								<RotateCcw class="size-4" /> −90°
							</button>
							<button
								type="button"
								class="btn"
								title="Tourner de 90° vers la droite"
								onclick={() => editor.rotateBy(index, 90)}
							>
								<RotateCw class="size-4" /> +90°
							</button>
							<button
								type="button"
								class={['btn', slot.crop.flip && 'btn-on']}
								aria-pressed={slot.crop.flip}
								title="Miroir horizontal : la gauche et la droite changent de place"
								onclick={() => editor.flip(index, 'horizontal')}
							>
								<CaretsToAxisDashedVertical class="size-4" /> Miroir horizontal
							</button>
							<button
								type="button"
								class={['btn', slot.crop.flipY && 'btn-on']}
								aria-pressed={slot.crop.flipY}
								title="Miroir vertical : le haut et le bas changent de place"
								onclick={() => editor.flip(index, 'vertical')}
							>
								<CaretsToAxisDashedHorizontal class="size-4" /> Miroir vertical
							</button>
							<button
								type="button"
								class="btn"
								title="L'image couvre toute la case"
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
						</div>
					</div>
				</div>
			{/if}
		</section>
	{/if}
</div>
