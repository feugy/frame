<script lang="ts">
	import { Download, ImagePlus, Images, LoaderCircle, Trash2 } from '@lucide/svelte'
	import type { Editor } from '#lib/client/editor.svelte.ts'
	import type { DragState } from '#lib/client/drag.svelte.ts'
	import { fileUrl } from '#lib/client/images.ts'
	import { MAX_IMAGES, type ImageAsset } from '#lib/project.ts'
	import CardMenu, { MENU_ITEM, MENU_ITEM_DANGER } from './CardMenu.svelte'

	interface Props {
		editor: Editor
		drag: DragState
		onadd: () => void
	}

	let { editor, drag, onadd }: Props = $props()

	/** The original name, with the extension of the stored format (a SVG is stored as WebP). */
	function downloadName(image: ImageAsset) {
		const extension = image.key.slice(image.key.lastIndexOf('.') + 1)
		const base = image.name.replace(/\.[^.]*$/, '') || 'image'
		return `${base}.${extension}`
	}
</script>

<section
	data-library
	aria-label="Images du projet"
	class={[
		'flex min-h-0 flex-col rounded-xl border bg-white p-3 transition-colors',
		drag.overLibrary && drag.source?.kind === 'slot'
			? 'border-amber-500 bg-amber-50'
			: 'border-neutral-200'
	]}
>
	<div class="mb-2 flex shrink-0 items-center justify-between gap-2">
		<h2 class="inline-flex items-center gap-1.5 text-sm font-semibold text-neutral-800">
			<Images class="size-4 text-neutral-500" />
			Images
			<span class="font-normal text-neutral-500">
				{editor.doc.images.length}/{MAX_IMAGES}
			</span>
		</h2>
		<button
			type="button"
			class="flex size-7 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:bg-sky-50 hover:text-sky-700 disabled:opacity-40 disabled:hover:bg-transparent"
			aria-label="Ajouter des images"
			title="Ajouter des images"
			disabled={editor.doc.images.length >= MAX_IMAGES}
			onclick={onadd}
		>
			<ImagePlus class="size-4" />
		</button>
	</div>

	<!-- The list scrolls: the panel takes half of the column at most. -->
	<div class="-m-1 min-h-0 overflow-y-auto p-1">
		{#if editor.doc.images.length === 0 && editor.uploading === 0}
			<p class="flex flex-col items-center gap-2 py-4 text-center text-sm text-neutral-500">
				<Images class="size-8 text-neutral-400" strokeWidth={1.5} />
				Glissez des images ici ou dans les cases.
			</p>
		{:else}
			<!-- Same cards as the template library: preview, then name. -->
			<ul class="grid grid-cols-2 gap-2">
				{#each editor.doc.images as image, index (image.id)}
					<li class="relative">
						<button
							type="button"
							title="{image.name}. Glisser vers une case pour la placer."
							class="block w-full touch-none overflow-hidden rounded-md border-2 border-neutral-200 bg-neutral-100 hover:border-neutral-400"
							onpointerdown={(event) =>
								drag.start(event, { kind: 'image', id: image.id }, editor.sources.get(image.id))}
						>
							<!-- The template card height (100 px with the frame): the image fills the card. -->
							<span class="block h-24">
								{#if editor.sources.get(image.id)}
									<img
										src={editor.sources.get(image.id)}
										alt={image.name}
										class="pointer-events-none h-full w-full object-cover"
										draggable="false"
									/>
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
									<div class="border-b border-neutral-100 px-3 py-2">
										<p class="truncate font-medium text-neutral-900" title={image.name}>
											{image.name || 'Image sans nom'}
										</p>
										<p class="text-neutral-500 tabular-nums">{image.width} × {image.height} px</p>
									</div>
									<!-- Same origin: the link downloads the stored file with the session. -->
									<a
										role="menuitem"
										class={MENU_ITEM}
										href={fileUrl(image.key)}
										download={downloadName(image)}
										onclick={close}
									>
										<Download class="size-3.5 shrink-0" /> Télécharger
									</a>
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
					<li class="overflow-hidden rounded-md border-2 border-neutral-200 bg-neutral-100">
						<span
							class="flex h-24 flex-col items-center justify-center gap-1 text-[11px] text-neutral-500"
						>
							<LoaderCircle class="size-4 animate-spin" />
							Envoi…
						</span>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</section>
