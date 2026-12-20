<script lang="ts">
	import { BookmarkPlus, Copy, LayoutTemplate, Pencil, Save, Trash2 } from '@lucide/svelte'
	import type { Editor } from '#lib/client/editor.svelte.ts'
	import type { Template } from '#lib/project.ts'
	import CardMenu, { MENU_ITEM, MENU_ITEM_DANGER } from './CardMenu.svelte'
	import LayoutPreview from './LayoutPreview.svelte'

	/** Template library, in the left panel in layout mode. */
	let { editor }: { editor: Editor } = $props()

	/** Template with the name in edition, and the edited name. */
	let renaming = $state<string | null>(null)
	let draft = $state('')

	/** A free default name: "Modèle 1", "Modèle 2"… */
	function defaultName() {
		const names = new Set(editor.templates.map((template) => template.name))
		let index = editor.templates.length + 1
		while (names.has(`Modèle ${index}`)) index += 1
		return `Modèle ${index}`
	}

	/** Saves the current layout as a new template, then lets the user name it. */
	async function create() {
		const template = await editor.saveTemplate(defaultName())
		if (template) startRename(template)
	}

	function startRename(template: Template) {
		renaming = template.id
		draft = template.name
	}

	function endRename(template: Template, keep: boolean) {
		if (renaming !== template.id) return
		renaming = null
		const name = draft.trim()
		if (keep && name && name !== template.name) editor.renameTemplate(template, name)
	}

	/** Focus and select the name field when it shows. */
	const focusName = (node: HTMLInputElement) => {
		node.focus()
		node.select()
	}
</script>

<section
	aria-label="Mises en page"
	class="flex min-h-0 flex-col rounded-xl border border-neutral-200 bg-white p-3"
>
	<div class="mb-2 flex shrink-0 items-center justify-between gap-2">
		<h2 class="inline-flex items-center gap-1.5 text-sm font-semibold text-neutral-800">
			<LayoutTemplate class="size-4 text-neutral-500" />
			Mises en page
			<span class="font-normal text-neutral-500">{editor.templates.length}</span>
		</h2>
		<button
			type="button"
			class="flex size-7 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:bg-sky-50 hover:text-sky-700 disabled:opacity-40 disabled:hover:bg-transparent"
			aria-label="Enregistrer la mise en page actuelle"
			title="Enregistrer la mise en page actuelle"
			onclick={create}
		>
			<BookmarkPlus class="size-4" />
		</button>
	</div>

	<!-- The list scrolls: the panel takes half of the column at most. -->
	<div class="-m-1 min-h-0 overflow-y-auto p-1">
		{#if editor.templates.length === 0}
			<p class="text-xs text-neutral-500">
				Aucune mise en page enregistrée. L'icône en haut à droite enregistre la mise en page
				actuelle.
			</p>
		{/if}
		<ul class="grid grid-cols-2 gap-2">
			{#each editor.templates as template, index (template.id)}
				{@const active = editor.matchesTemplate(template)}
				<li
					class={[
						'flex flex-col gap-1 rounded-md border-2 bg-white p-1',
						active ? 'border-sky-500' : 'border-neutral-200 hover:border-neutral-400'
					]}
				>
					<button
						type="button"
						class="flex h-16 items-center justify-center rounded-sm"
						title={active
							? 'La mise en page actuelle est celle de ce modèle'
							: `Appliquer « ${template.name} »`}
						aria-label="Appliquer « {template.name} »"
						aria-pressed={active}
						onclick={() => editor.applyTemplate(template)}
					>
						<LayoutPreview layout={template.layout} />
					</button>
					<div class="flex h-5 items-center gap-1">
						{#if renaming === template.id}
							<input
								type="text"
								aria-label="Nom du modèle"
								maxlength="60"
								class="min-w-0 flex-1 rounded-sm border-0 bg-transparent p-0 text-[11px] leading-tight text-neutral-700 outline-2 outline-offset-1 outline-sky-500 focus:ring-0"
								bind:value={draft}
								{@attach focusName}
								onkeydown={(event) => {
									if (event.key === 'Enter') endRename(template, true)
									if (event.key === 'Escape') {
										event.stopPropagation()
										endRename(template, false)
									}
								}}
								onblur={() => endRename(template, true)}
							/>
						{:else}
							<span
								class="min-w-0 flex-1 truncate text-[11px] leading-tight text-neutral-700"
								title="{template.name} (double-clic pour renommer)"
								role="presentation"
								ondblclick={() => startRename(template)}
							>
								{template.name}
							</span>
							<CardMenu
								label="Actions pour « {template.name} »"
								firstColumn={index % 2 === 0}
								width={176}
								buttonClass="flex size-5 shrink-0 items-center justify-center rounded text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
							>
								{#snippet children(close)}
									<button
										type="button"
										role="menuitem"
										class={MENU_ITEM}
										onclick={() => {
											close()
											startRename(template)
										}}
									>
										<Pencil class="size-3.5 shrink-0" /> Renommer
									</button>
									<button
										type="button"
										role="menuitem"
										class={MENU_ITEM}
										disabled={active}
										title={active
											? 'Le modèle a déjà la mise en page actuelle'
											: 'Enregistrer la mise en page actuelle dans ce modèle'}
										onclick={() => {
											close()
											editor.replaceTemplate(template)
										}}
									>
										<Save class="size-3.5 shrink-0" /> Enregistrer
									</button>
									<button
										type="button"
										role="menuitem"
										class={MENU_ITEM}
										onclick={() => {
											close()
											editor.duplicateTemplate(template)
										}}
									>
										<Copy class="size-3.5 shrink-0" /> Dupliquer
									</button>
									<button
										type="button"
										role="menuitem"
										class={MENU_ITEM_DANGER}
										onclick={() => {
											close()
											editor.deleteTemplate(template)
										}}
									>
										<Trash2 class="size-3.5 shrink-0" /> Supprimer
									</button>
								{/snippet}
							</CardMenu>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	</div>
</section>
