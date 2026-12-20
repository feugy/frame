<script lang="ts">
	import { ImagePlus, Images, LoaderCircle, Trash2 } from '@lucide/svelte'
	import type { Editor } from '#lib/client/editor.svelte.ts'
	import type { DragState } from '#lib/client/drag.svelte.ts'
	import { MAX_IMAGES } from '#lib/project.ts'
	import CardMenu, { MENU_ITEM_DANGER } from './CardMenu.svelte'

	interface Props {
		editor: Editor
		drag: DragState
		onadd: () => void
	}

	let { editor, drag, onadd }: Props = $props()
</script>

<section
	data-library
	aria-label="Images du projet"
	class={[
		'rounded-xl border bg-white p-3 transition-colors',
		drag.overLibrary && drag.source?.kind === 'slot'
			? 'border-amber-500 bg-amber-50'
			: 'border-neutral-200'
	]}
>
	<div class="mb-3 flex flex-col gap-2">
		<h2 class="inline-flex items-center gap-1.5 text-sm font-semibold text-neutral-800">
			<Images class="size-4 text-neutral-500" />
			Images
			<span class="font-normal text-neutral-500">
				{editor.doc.images.length}/{MAX_IMAGES}
			</span>
		</h2>
		<button
			type="button"
			class="inline-flex items-center justify-center gap-1.5 rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
			disabled={editor.doc.images.length >= MAX_IMAGES}
			onclick={onadd}
		>
			<ImagePlus class="size-4" />
			Ajouter des images
		</button>
	</div>

	{#if editor.doc.images.length === 0 && editor.uploading === 0}
		<p class="flex flex-col items-center gap-2 py-4 text-center text-sm text-neutral-500">
			<Images class="size-8 text-neutral-400" strokeWidth={1.5} />
			Ajoutez 6 images, ou déposez-les sur la grille.
		</p>
	{:else}
		<!-- Same cards as the template library: preview, then name. -->
		<ul class="grid grid-cols-2 gap-2">
			{#each editor.doc.images as image, index (image.id)}
				{@const slot = editor.slotOf(image.id)}
				<li class="relative">
					<button
						type="button"
						title={slot >= 0
							? `${image.name} - case ${slot + 1}. Glisser vers une case pour la déplacer.`
							: `${image.name} - non placée. Glisser vers une case.`}
						class={[
							'block w-full touch-none rounded-md border-2 bg-white p-1',
							slot >= 0
								? 'border-sky-500'
								: 'border-neutral-200 opacity-70 hover:border-neutral-400 hover:opacity-100'
						]}
						onpointerdown={(event) =>
							drag.start(event, { kind: 'image', id: image.id }, editor.sources.get(image.id))}
					>
						<!-- The template card height: the image takes the place of the name. -->
						<span class="relative block h-22 overflow-hidden rounded-sm bg-neutral-100">
							{#if editor.sources.get(image.id)}
								<img
									src={editor.sources.get(image.id)}
									alt={image.name}
									class="pointer-events-none h-full w-full object-cover"
									draggable="false"
								/>
							{/if}
							{#if slot >= 0}
								<span
									class="absolute bottom-0.5 left-0.5 rounded bg-sky-500 px-1 text-[10px] font-semibold text-white"
								>
									{slot + 1}
								</span>
							{/if}
						</span>
					</button>
					<!-- Same place and shape as the template card button: bottom right of the card content. -->
					<div class="absolute right-1.5 bottom-1.5 flex">
						<CardMenu
							label="Actions pour « {image.name || 'Image sans nom'} »"
							firstColumn={index % 2 === 0}
							width={224}
							buttonClass="flex size-5 shrink-0 items-center justify-center rounded bg-white/90 text-neutral-500 hover:bg-white hover:text-neutral-900"
						>
							{#snippet children(close)}
								<div class="mb-1 border-b border-neutral-100 px-3 pt-1 pb-2">
									<p class="truncate font-medium text-neutral-900" title={image.name}>
										{image.name || 'Image sans nom'}
									</p>
									<p class="text-neutral-500 tabular-nums">{image.width} × {image.height} px</p>
								</div>
								<button
									type="button"
									role="menuitem"
									class={MENU_ITEM_DANGER}
									onclick={() => {
										close()
										editor.removeImage(image.id)
									}}
								>
									<Trash2 class="size-3.5 shrink-0" /> Supprimer
								</button>
							{/snippet}
						</CardMenu>
					</div>
				</li>
			{/each}
			{#each { length: editor.uploading } as _, index (index)}
				<li class="flex flex-col gap-1 rounded-md border-2 border-neutral-200 bg-white p-1">
					<span
						class="flex h-22 flex-col items-center justify-center gap-1 rounded-sm bg-neutral-100 text-[11px] text-neutral-500"
					>
						<LoaderCircle class="size-4 animate-spin" />
						Envoi…
					</span>
				</li>
			{/each}
		</ul>
	{/if}
</section>
