<script lang="ts">
	import {
		Crop,
		FileImage,
		ImageMinus,
		ImagePlus,
		PaintBucket,
		LayoutGrid,
		MousePointerClick,
		RotateCw,
		SlidersHorizontal,
		Trash2,
		ZoomIn
	} from '@lucide/svelte'
	import type { Editor } from '#lib/client/editor.svelte.ts'
	import { minZoom } from '#lib/layout.ts'
	import { ZOOM_MAX } from '#lib/project.ts'
	import GroupTitle from './GroupTitle.svelte'
	import NumberField from './NumberField.svelte'
	import TransformGroup from './TransformGroup.svelte'
	import LayoutPanel from './LayoutPanel.svelte'
	import SlotTextGroup from './SlotTextGroup.svelte'

	interface Props {
		editor: Editor
		/** Opens the file picker for a slot. */
		onpick: (slot: number) => void
	}

	let { editor, onpick }: Props = $props()

	const doc = $derived(editor.doc)
	const selected = $derived(editor.selected)
	const slot = $derived(selected === null ? undefined : doc.slots[selected])
	const asset = $derived(editor.asset(slot?.imageId ?? null))
	const frame = $derived(selected === null ? undefined : editor.frame(selected))

	const zoomMin = $derived(slot && asset && frame ? minZoom(asset, slot.crop, frame) : 1)

	/** Icon, slider, value: the slider gets the space. */
	const ROW =
		'grid grid-cols-[1.25rem_minmax(5rem,1fr)_4rem] items-center gap-x-2.5 gap-y-3 text-sm'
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
	{#if editor.mode === 'layout'}
		<LayoutPanel {editor} />
	{:else}
		<section>
			{@render section(SlidersHorizontal, selected === null ? 'Case' : `Case ${selected + 1}`)}
			{#if selected === null || !slot}
				<p class="flex items-center gap-2 text-sm text-neutral-500">
					<MousePointerClick class="size-4 shrink-0" />
					Sélectionnez une case de la grille.
				</p>
			{:else if !slot.imageId || !asset}
				<div class="flex items-center gap-2">
					<span class="min-w-0 flex-1 text-sm text-neutral-500">
						Pas de photo. Glissez-en une de la liste, ou :
					</span>
					<button type="button" class="btn shrink-0 text-xs" onclick={() => onpick(selected)}>
						<ImagePlus class="size-4" /> Choisir une photo
					</button>
				</div>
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
						<GroupTitle
							icon={Crop}
							title="Cadrage"
							help="Glissez l'image pour la déplacer dans sa case. Molette ou pincement pour zoomer. Rotation à deux doigts, ou ⌥ + ← / → (Maj : 0,1°). Double-clic sur un curseur pour le remettre à zéro."
						/>
						<div class={ROW}>
							<label class="contents">
								<span class="flex justify-center text-neutral-500" title="Zoom">
									<ZoomIn class="size-4" />
									<span class="sr-only">Zoom de l'image</span>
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
							</label>
							<NumberField
								label="Zoom de l'image"
								unit="%"
								value={slot.crop.zoom * 100}
								min={Math.ceil(zoomMin * 100)}
								max={ZOOM_MAX * 100}
								oninput={(percent) => editor.setCrop(index, { zoom: percent / 100 })}
								oncommit={() => editor.commit()}
							/>
							<label class="contents">
								<span class="flex justify-center text-neutral-500" title="Rotation">
									<RotateCw class="size-4" />
									<span class="sr-only">Rotation de l'image</span>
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
							<NumberField
								label="Rotation de l'image"
								unit="°"
								decimals={1}
								step={1}
								shiftStep={0.1}
								value={slot.crop.rotation}
								oninput={(degrees) => editor.setRotation(index, degrees)}
								oncommit={() => editor.commit()}
							/>
						</div>
					</div>

					<div class="mt-3">
						<TransformGroup
							target="l'image"
							container="la case"
							flipped={{ horizontal: slot.crop.flip, vertical: slot.crop.flipY }}
							centered={slot.crop.x === 0 && slot.crop.y === 0}
							onrotate={(degrees) => editor.rotateBy(index, degrees)}
							onflip={(axis) => editor.flip(index, axis)}
							oncover={() => editor.fill(index)}
							onfit={() => editor.fit(index)}
							oncenter={() => editor.centerImage(index)}
						/>
					</div>
				</div>
			{/if}
		</section>
		{#if selected !== null && slot}
			{@const index = selected}
			<SlotTextGroup {editor} {index} />
			<div class="flex flex-col gap-3">
				<GroupTitle
					icon={PaintBucket}
					title="Fond"
					help="Couleur de la case : elle se voit là où la photo ne couvre pas la case, et sous le texte. Sans couleur, la couleur de bordure se voit."
				>
					{#snippet actions()}
						{#if slot.fill}
							<button
								type="button"
								class="flex size-6 items-center justify-center rounded-full text-neutral-400 hover:bg-red-50 hover:text-red-700"
								aria-label="Supprimer la couleur de fond"
								title="Supprimer la couleur de fond"
								onclick={() => {
									editor.setFill(index, null)
									editor.commit()
								}}
							>
								<Trash2 class="size-4" />
							</button>
						{/if}
					{/snippet}
				</GroupTitle>
				<div class="flex items-center gap-2 text-sm text-neutral-700">
					<input
						type="color"
						aria-label="Couleur de fond de la case"
						class="size-8 cursor-pointer rounded border border-neutral-300 bg-white p-0.5"
						value={slot.fill ?? doc.layout.borderColor}
						oninput={(event) => editor.setFill(index, event.currentTarget.value)}
						onchange={() => editor.commit()}
					/>
					<span class="flex-1">{slot.fill ? slot.fill.toUpperCase() : 'Aucune couleur'}</span>
				</div>
			</div>
		{/if}
	{/if}
</div>
