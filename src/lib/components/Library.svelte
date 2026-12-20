<script lang="ts">
	import { ImagePlus, Images, LoaderCircle, Lock, X } from '@lucide/svelte'
	import type { Editor } from '#lib/client/editor.svelte.ts'
	import type { DragState } from '#lib/client/drag.svelte.ts'
	import { MAX_IMAGES } from '#lib/project.ts'

	interface Props {
		editor: Editor
		drag: DragState
		onadd: () => void
	}

	let { editor, drag, onadd }: Props = $props()

	/** Layout mode: the images do not change. */
	const locked = $derived(editor.mode !== 'image')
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
	<div class="mb-2 flex items-center justify-between gap-2">
		<h2 class="inline-flex items-center gap-1.5 text-sm font-semibold text-neutral-800">
			<Images class="size-4 text-neutral-500" />
			Images
			<span class="font-normal text-neutral-500">
				{editor.doc.images.length}/{MAX_IMAGES}
			</span>
		</h2>
		<button
			type="button"
			class="inline-flex items-center gap-1.5 rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
			disabled={locked || editor.doc.images.length >= MAX_IMAGES}
			title={locked ? 'Passez en mode Image pour ajouter des photos' : undefined}
			onclick={onadd}
		>
			<ImagePlus class="size-4" />
			Ajouter des images
		</button>
	</div>

	{#if locked}
		<p class="mb-2 flex items-center gap-1.5 text-xs text-neutral-500">
			<Lock class="size-3.5 shrink-0" />
			Mode Mise en page : les photos ne changent pas. Passez en mode Image pour les modifier.
		</p>
	{/if}
	{#if editor.doc.images.length === 0 && editor.uploading === 0}
		<p class="flex flex-col items-center gap-2 py-4 text-center text-sm text-neutral-500">
			<Images class="size-8 text-neutral-400" strokeWidth={1.5} />
			Ajoutez 6 images, ou déposez-les sur la grille.
		</p>
	{:else}
		<ul class="flex flex-wrap gap-2">
			{#each editor.doc.images as image (image.id)}
				{@const slot = editor.slotOf(image.id)}
				<li class="group relative">
					<button
						type="button"
						title={slot >= 0
							? `${image.name} - case ${slot + 1}. Glisser vers une case pour la déplacer.`
							: `${image.name} - non placée. Glisser vers une case.`}
						class={[
							'block size-16 touch-none overflow-hidden rounded-md border-2 bg-neutral-100',
							slot >= 0 ? 'border-sky-500' : 'border-transparent opacity-70 hover:opacity-100'
						]}
						disabled={locked}
						onpointerdown={(event) =>
							!locked &&
							drag.start(event, { kind: 'image', id: image.id }, editor.sources.get(image.id))}
					>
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
					</button>
					{#if !locked}
						<button
							type="button"
							aria-label="Supprimer {image.name}"
							title="Supprimer l'image du projet"
							class="absolute -top-1.5 -right-1.5 hidden size-5 items-center justify-center rounded-full bg-neutral-800 text-xs text-white group-hover:flex focus:flex"
							onclick={() => editor.removeImage(image.id)}
						>
							<X class="size-3.5" strokeWidth={2.5} />
						</button>
					{/if}
				</li>
			{/each}
			{#each { length: editor.uploading } as _, index (index)}
				<li
					class="flex size-16 flex-col items-center justify-center gap-1 rounded-md bg-neutral-200 text-[10px] text-neutral-500"
				>
					<LoaderCircle class="size-4 animate-spin" />
					Envoi…
				</li>
			{/each}
		</ul>
	{/if}
</section>
