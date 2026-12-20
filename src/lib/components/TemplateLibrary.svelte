<script lang="ts">
	import {
		BookmarkPlus,
		Copy,
		EllipsisVertical,
		LayoutTemplate,
		Pencil,
		Save,
		Trash2
	} from '@lucide/svelte'
	import type { Editor } from '#lib/client/editor.svelte.ts'
	import type { Template } from '#lib/project.ts'
	import LayoutPreview from './LayoutPreview.svelte'

	/** Template library, in the left panel in layout mode. */
	let { editor }: { editor: Editor } = $props()

	/** Template with the open action menu. */
	let menu = $state<string | null>(null)
	/**
	 * Position of the menu in the window: the panel scrolls, so a menu in it would be cut.
	 * Under the card, or above it when the window has no space under it.
	 */
	let menuAt = $state<{ left: number; top?: number; bottom?: number }>({ left: 0 })

	/** Width (w-44) and approximate height of the menu, in pixels. */
	const MENU_WIDTH = 176
	const MENU_HEIGHT = 140

	function toggleMenu(template: Template, button: HTMLElement, column: number) {
		if (menu === template.id) {
			menu = null
			return
		}
		const card = (button.closest('li') ?? button).getBoundingClientRect()
		const left = column === 0 ? card.left : card.right - MENU_WIDTH
		menuAt =
			card.bottom + 4 + MENU_HEIGHT > window.innerHeight
				? { left, bottom: window.innerHeight - card.top + 4 }
				: { left, top: card.bottom + 4 }
		menu = template.id
	}

	// The menu does not follow a scroll: close it.
	$effect(() => {
		if (!menu) return
		const close = () => (menu = null)
		window.addEventListener('scroll', close, { capture: true, passive: true })
		window.addEventListener('resize', close)
		return () => {
			window.removeEventListener('scroll', close, { capture: true })
			window.removeEventListener('resize', close)
		}
	})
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
		menu = null
		renaming = template.id
		draft = template.name
	}

	function endRename(template: Template, keep: boolean) {
		if (renaming !== template.id) return
		renaming = null
		const name = draft.trim()
		if (keep && name && name !== template.name) editor.renameTemplate(template, name)
	}

	function run(action: () => void) {
		menu = null
		action()
	}

	/** Focus and select the name field when it shows. */
	const focusName = (node: HTMLInputElement) => {
		node.focus()
		node.select()
	}
</script>

<svelte:window
	onpointerdown={(event) => {
		if (menu && !(event.target as HTMLElement).closest('[data-template-menu]')) menu = null
	}}
	onkeydown={(event) => {
		if (event.key === 'Escape') menu = null
	}}
/>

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
		<button
			type="button"
			class="inline-flex items-center justify-center gap-1.5 rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-700"
			title="Enregistrer la mise en page actuelle comme nouveau modèle"
			onclick={create}
		>
			<BookmarkPlus class="size-4" />
			Nouveau modèle
		</button>
	</div>

	{#if editor.templates.length === 0}
		<p class="text-xs text-neutral-500">
			Aucun modèle. « Nouveau modèle » enregistre la mise en page actuelle comme modèle.
		</p>
	{/if}
	<ul class="grid grid-cols-2 gap-2">
		{#each editor.templates as template, index (template.id)}
			{@const active = editor.matchesTemplate(template)}
			<li class="relative" data-template-menu={menu === template.id ? '' : undefined}>
				<div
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
								class="min-w-0 flex-1 rounded border-sky-500 px-1 py-0 text-[11px]"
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
							<button
								type="button"
								class="flex size-5 shrink-0 items-center justify-center rounded text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
								aria-label="Actions pour « {template.name} »"
								aria-haspopup="menu"
								aria-expanded={menu === template.id}
								data-template-menu
								onclick={(event) => toggleMenu(template, event.currentTarget, index % 2)}
							>
								<EllipsisVertical class="size-3.5" />
							</button>
						{/if}
					</div>
				</div>

				{#if menu === template.id}
					<div
						role="menu"
						aria-label="Actions pour « {template.name} »"
						class="fixed z-50 flex w-44 flex-col rounded-md border border-neutral-200 bg-white py-1 text-xs whitespace-nowrap shadow-lg"
						style:left="{menuAt.left}px"
						style:top={menuAt.top === undefined ? undefined : `${menuAt.top}px`}
						style:bottom={menuAt.bottom === undefined ? undefined : `${menuAt.bottom}px`}
					>
						<button
							type="button"
							role="menuitem"
							class="flex items-center gap-2 px-3 py-1.5 text-left hover:bg-neutral-100"
							onclick={() => startRename(template)}
						>
							<Pencil class="size-3.5 shrink-0" /> Renommer
						</button>
						<button
							type="button"
							role="menuitem"
							class="flex items-center gap-2 px-3 py-1.5 text-left hover:bg-neutral-100 disabled:text-neutral-400 disabled:hover:bg-transparent"
							disabled={active}
							title={active
								? 'Le modèle a déjà la mise en page actuelle'
								: 'Enregistrer la mise en page actuelle dans ce modèle'}
							onclick={() => run(() => editor.replaceTemplate(template))}
						>
							<Save class="size-3.5 shrink-0" /> Enregistrer
						</button>
						<button
							type="button"
							role="menuitem"
							class="flex items-center gap-2 px-3 py-1.5 text-left hover:bg-neutral-100"
							onclick={() => run(() => editor.duplicateTemplate(template))}
						>
							<Copy class="size-3.5 shrink-0" /> Dupliquer
						</button>
						<button
							type="button"
							role="menuitem"
							class="flex items-center gap-2 px-3 py-1.5 text-left text-red-700 hover:bg-red-50"
							onclick={() => run(() => editor.deleteTemplate(template))}
						>
							<Trash2 class="size-3.5 shrink-0" /> Supprimer
						</button>
					</div>
				{/if}
			</li>
		{/each}
	</ul>
</section>
