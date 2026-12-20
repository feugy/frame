<script lang="ts">
	import { BookmarkPlus, LayoutTemplate, Save, X } from '@lucide/svelte'
	import type { Editor } from '#lib/client/editor.svelte.ts'
	import type { Template } from '#lib/project.ts'
	import LayoutPreview from './LayoutPreview.svelte'

	/** Template library, under the composition in layout mode. */
	let { editor }: { editor: Editor } = $props()

	const current = $derived(editor.template)

	function saveAs() {
		const name = prompt('Nom du nouveau modèle :', current ? `${current.name} (copie)` : '')
		if (name?.trim()) editor.saveTemplate(name.trim())
	}

	function overwrite(template: Template) {
		if (confirm(`Remplacer le modèle « ${template.name} » par la mise en page actuelle ?`))
			editor.overwriteTemplate(template)
	}

	function remove(template: Template) {
		if (confirm(`Supprimer le modèle « ${template.name} » ? Les projets ne changent pas.`))
			editor.deleteTemplate(template)
	}
</script>

<section
	aria-label="Modèles de mise en page"
	class="rounded-xl border border-neutral-200 bg-white p-3"
>
	<div class="mb-3 flex flex-col gap-2">
		<h2 class="inline-flex items-center gap-1.5 text-sm font-semibold text-neutral-800">
			<LayoutTemplate class="size-4 text-neutral-500" />
			Modèles
			<span class="font-normal text-neutral-500">{editor.templates.length}</span>
		</h2>
		<div class="flex flex-col gap-2">
			<button
				type="button"
				class="inline-flex items-center justify-center gap-1.5 rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-700"
				onclick={saveAs}
			>
				<BookmarkPlus class="size-4" />
				Nouveau modèle
			</button>
			<button
				type="button"
				class="btn text-xs"
				title={current
					? `Enregistrer la mise en page dans « ${current.name} »`
					: "Le projet n'est pas rattaché à un modèle"}
				disabled={!current || !editor.layoutChanged}
				onclick={() => current && overwrite(current)}
			>
				<Save class="size-4" />
				<span class="truncate">
					Écraser {current ? `« ${current.name} »` : ''}
				</span>
			</button>
		</div>
	</div>

	{#if editor.templates.length === 0}
		<p class="text-xs text-neutral-500">
			Aucun modèle. « Nouveau modèle » enregistre la mise en page actuelle comme modèle.
		</p>
	{/if}
	<ul class="grid grid-cols-2 gap-2">
		{#each editor.templates as template (template.id)}
			{@const active = template.id === editor.doc.templateId}
			<li class="group relative">
				<button
					type="button"
					title="Appliquer « {template.name} »"
					class={[
						'flex w-full flex-col gap-1 rounded-md border-2 bg-white p-1 text-left',
						active ? 'border-sky-500' : 'border-neutral-200 hover:border-neutral-400'
					]}
					onclick={() => editor.applyTemplate(template)}
				>
					<span class="flex h-16 items-center justify-center">
						<LayoutPreview layout={template.layout} />
					</span>
					<span class="flex items-center gap-1 text-[11px] leading-tight text-neutral-700">
						<span class="truncate">{template.name}</span>
						{#if active && editor.layoutChanged}
							<span
								class="size-1.5 shrink-0 rounded-full bg-amber-500"
								title="La mise en page a changé depuis ce modèle"
							></span>
						{/if}
					</span>
				</button>
				<button
					type="button"
					aria-label="Supprimer le modèle {template.name}"
					title="Supprimer le modèle"
					class="absolute -top-1.5 -right-1.5 hidden size-5 items-center justify-center rounded-full bg-neutral-800 text-white group-hover:flex focus:flex"
					onclick={() => remove(template)}
				>
					<X class="size-3.5" strokeWidth={2.5} />
				</button>
			</li>
		{/each}
	</ul>
</section>
