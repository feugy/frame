<script lang="ts">
	import {
		ArrowDown,
		ArrowUp,
		Copy,
		Eye,
		EyeOff,
		GripVertical,
		ImageIcon,
		Layers,
		LayoutTemplate,
		Lock,
		LockOpen,
		Pencil,
		Plus,
		Trash2
	} from '@lucide/svelte'
	import type { Editor } from '#lib/client/editor.svelte.ts'
	import { type Layer, MAX_LAYERS } from '#lib/project.ts'
	import CardMenu, { MENU_ITEM, MENU_ITEM_DANGER } from './CardMenu.svelte'
	import NumberField from './NumberField.svelte'

	/** The layers of the project, from the top one to the bottom one. */
	let { editor }: { editor: Editor } = $props()

	const layers = $derived(editor.doc.layers)
	/** The top layer first, as in the drawing tools. Each item keeps its place in the stack. */
	const rows = $derived(layers.map((layer, place) => ({ layer, place })).reverse())

	/** Layer with the name in edition, and the edited name. */
	let renaming = $state<string | null>(null)
	let draft = $state('')

	function startRename(layer: Layer) {
		renaming = layer.id
		draft = layer.name
	}

	function endRename(layer: Layer, keep: boolean) {
		if (renaming !== layer.id) return
		renaming = null
		if (keep) editor.renameLayer(layer.id, draft)
	}

	const focusName = (node: HTMLInputElement) => {
		node.focus()
		node.select()
	}

	// Drag and drop to change the order: the handle drags, the rows take the drop.
	let dragged = $state<string | null>(null)
	/** Place in the stack where the dragged layer goes. */
	let dropPlace = $state<number | null>(null)

	const ICON_BUTTON =
		'flex size-6 shrink-0 items-center justify-center rounded hover:bg-neutral-100 hover:text-neutral-900'
</script>

<section
	aria-label="Calques"
	class="flex min-h-0 flex-col rounded-xl border border-neutral-200 bg-white p-3"
>
	<div class="mb-2 flex shrink-0 items-center justify-between gap-2">
		<h2 class="inline-flex items-center gap-1.5 text-sm font-semibold text-neutral-800">
			<Layers class="size-4 text-neutral-500" />
			Calques
			<span class="font-normal text-neutral-500">{layers.length}</span>
		</h2>
		<CardMenu
			label="Ajouter un calque"
			firstColumn={false}
			width={224}
			buttonClass="flex size-7 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:bg-sky-50 hover:text-sky-700"
		>
			{#snippet icon()}<Plus class="size-4" />{/snippet}
			{#snippet children(close)}
				<button
					type="button"
					role="menuitem"
					class={MENU_ITEM}
					title="Une case qui prend toute l'image, sans marge ni bordure, sur un fond transparent"
					disabled={layers.length >= MAX_LAYERS}
					onclick={() => {
						close()
						editor.addLayer('image')
					}}
				>
					<ImageIcon class="size-3.5 shrink-0" /> Image seule
				</button>
				{#if editor.templates.length}
					<p class="border-t border-neutral-100 px-3 pt-2 pb-1 text-[11px] text-neutral-500">
						Depuis une mise en page
					</p>
					<div class="max-h-48 overflow-y-auto">
						{#each editor.templates as template (template.id)}
							<button
								type="button"
								role="menuitem"
								class="{MENU_ITEM} w-full"
								disabled={layers.length >= MAX_LAYERS}
								onclick={() => {
									close()
									editor.addLayer(template)
								}}
							>
								<LayoutTemplate class="size-3.5 shrink-0" />
								<span class="truncate">{template.name}</span>
							</button>
						{/each}
					</div>
				{/if}
			{/snippet}
		</CardMenu>
	</div>

	<!-- The list scrolls: the panel shares the column height with the other ones. -->
	<ul class="-m-1 flex min-h-0 flex-col gap-1 overflow-y-auto p-1">
		{#each rows as { layer, place } (layer.id)}
			{@const active = layer.id === editor.layer.id}
			<li
				class={[
					'relative flex items-center gap-1 rounded-md border px-1 py-1',
					!active && 'border-neutral-200 hover:border-neutral-400',
					dragged === layer.id && 'opacity-50',
					!layer.visible && 'text-neutral-400'
				]}
				style:border-color={active ? layer.color : null}
				style:background-color={active ? `${layer.color}14` : null}
				ondragover={(event) => {
					if (!dragged) return
					event.preventDefault()
					dropPlace = place
				}}
				ondrop={(event) => {
					event.preventDefault()
					if (dragged && dropPlace !== null) editor.moveLayer(dragged, dropPlace)
					dragged = null
					dropPlace = null
				}}
			>
				{#if dragged && dropPlace === place && dragged !== layer.id}
					<!-- Where the layer goes: over the rows above it, under the rows below it. -->
					{@const from = layers.findIndex((item) => item.id === dragged)}
					<span
						class={[
							'pointer-events-none absolute inset-x-1 h-0.5 rounded bg-sky-500',
							from < place ? '-top-1' : '-bottom-1'
						]}
					></span>
				{/if}
				<span
					class="flex shrink-0 cursor-grab text-neutral-300 hover:text-neutral-500"
					draggable="true"
					role="presentation"
					title="Glisser pour changer l'ordre"
					ondragstart={(event) => {
						dragged = layer.id
						event.dataTransfer?.setData('text/plain', layer.name)
						if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
					}}
					ondragend={() => {
						dragged = null
						dropPlace = null
					}}
				>
					<GripVertical class="size-3.5" />
				</span>
				<button
					type="button"
					class="{ICON_BUTTON} text-neutral-500"
					aria-label={layer.visible ? `Masquer « ${layer.name} »` : `Afficher « ${layer.name} »`}
					title={layer.visible ? 'Masquer le calque' : 'Afficher le calque'}
					aria-pressed={!layer.visible}
					onclick={() => editor.setLayerVisible(layer.id, !layer.visible)}
				>
					{#if layer.visible}<Eye class="size-3.5" />{:else}<EyeOff class="size-3.5" />{/if}
				</button>
				<!-- The color of the layer: its lines on the composition. Out of the name: the name field
				     takes the same place. The name and its field have a zero base width: a long name does
				     not make the column wider (no layout shift). -->
				<span class="size-2 shrink-0 rounded-full" style:background-color={layer.color}></span>
				{#if renaming === layer.id}
					<!-- Width 0 and the same height as the name: the row does not move (no layout shift). -->
					<input
						type="text"
						aria-label="Nom du calque"
						maxlength="60"
						class="w-0 min-w-0 flex-1 rounded-sm border-0 bg-transparent px-0 py-0.5 text-xs leading-4 text-neutral-800 outline-2 outline-offset-1 outline-sky-500 focus:ring-0"
						bind:value={draft}
						{@attach focusName}
						onkeydown={(event) => {
							if (event.key === 'Enter') endRename(layer, true)
							if (event.key === 'Escape') {
								event.stopPropagation()
								endRename(layer, false)
							}
						}}
						onblur={() => endRename(layer, true)}
					/>
				{:else}
					<button
						type="button"
						class="w-0 min-w-0 flex-1 truncate py-0.5 text-left text-xs"
						aria-current={active}
						title="{layer.name} (double-clic pour renommer)"
						onclick={() => editor.setActiveLayer(layer.id)}
						ondblclick={() => startRename(layer)}
					>
						{layer.name}
					</button>
				{/if}
				<div class="w-13 shrink-0">
					<NumberField
						label="Opacité de « {layer.name} »"
						unit="%"
						value={Math.round(layer.opacity * 100)}
						min={0}
						max={100}
						step={1}
						shiftStep={10}
						oninput={(percent) => editor.setLayerOpacity(layer.id, percent / 100)}
						oncommit={() => editor.commit()}
					/>
				</div>
				<button
					type="button"
					class="{ICON_BUTTON} {layer.locked ? 'text-amber-600' : 'text-neutral-500'}"
					aria-label={layer.locked
						? `Déverrouiller « ${layer.name} »`
						: `Verrouiller « ${layer.name} »`}
					title={layer.locked
						? 'Déverrouiller : le calque réagit aux clics sur la composition'
						: 'Verrouiller : le calque ne réagit plus aux clics sur la composition'}
					aria-pressed={layer.locked}
					onclick={() => editor.setLayerLocked(layer.id, !layer.locked)}
				>
					{#if layer.locked}<Lock class="size-3.5" />{:else}<LockOpen class="size-3.5" />{/if}
				</button>
				<CardMenu
					label="Actions pour « {layer.name} »"
					firstColumn={false}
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
								startRename(layer)
							}}
						>
							<Pencil class="size-3.5 shrink-0" /> Renommer
						</button>
						<button
							type="button"
							role="menuitem"
							class={MENU_ITEM}
							disabled={layers.length >= MAX_LAYERS}
							onclick={() => {
								close()
								editor.duplicateLayer(layer.id)
							}}
						>
							<Copy class="size-3.5 shrink-0" /> Dupliquer
						</button>
						<button
							type="button"
							role="menuitem"
							class={MENU_ITEM}
							disabled={place === layers.length - 1}
							onclick={() => {
								close()
								editor.moveLayer(layer.id, place + 1)
							}}
						>
							<ArrowUp class="size-3.5 shrink-0" /> Monter
						</button>
						<button
							type="button"
							role="menuitem"
							class={MENU_ITEM}
							disabled={place === 0}
							onclick={() => {
								close()
								editor.moveLayer(layer.id, place - 1)
							}}
						>
							<ArrowDown class="size-3.5 shrink-0" /> Descendre
						</button>
						<button
							type="button"
							role="menuitem"
							class={MENU_ITEM_DANGER}
							disabled={layers.length <= 1}
							title={layers.length <= 1 ? 'Le dernier calque ne peut pas être supprimé' : undefined}
							onclick={() => {
								close()
								editor.deleteLayer(layer.id)
							}}
						>
							<Trash2 class="size-3.5 shrink-0" /> Supprimer
						</button>
					{/snippet}
				</CardMenu>
			</li>
		{/each}
	</ul>
</section>
