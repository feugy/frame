<script lang="ts">
	import {
		BookmarkPlus,
		Combine,
		Crosshair,
		Expand,
		Grid2x2,
		Grid3x3,
		Info,
		LayoutTemplate,
		MousePointerClick,
		Minus,
		Palette,
		Plus,
		RectangleVertical,
		Save,
		Square,
		Trash2
	} from '@lucide/svelte'
	import type { Editor } from '#lib/client/editor.svelte.ts'
	import { canResizeArea } from '#lib/grid.ts'
	import {
		FORMATS,
		type Format,
		LAYOUT_LIMITS,
		MAX_GRID,
		type StyleKey,
		type Template
	} from '#lib/project.ts'
	import AngleField from './AngleField.svelte'
	import LayoutPreview from './LayoutPreview.svelte'

	let { editor }: { editor: Editor } = $props()

	const layout = $derived(editor.doc.layout)
	const current = $derived(editor.template)
	const selectedArea = $derived(editor.selectedArea)
	const area = $derived(selectedArea === null ? undefined : layout.areas[selectedArea])

	/** True, or the reason why the area cannot take this size. */
	function canGrow(index: number, cols: number, rows: number): true | string {
		const target = layout.areas[index]
		if (!target) return 'Aucune case'
		if (target.col + cols > layout.columns || target.row + rows > layout.rows)
			return 'Bord de la grille'
		return canResizeArea(layout.areas, index, cols, rows, layout.columns, layout.rows)
			? true
			: 'Une case fusionnée voisine bloque. Réduisez-la, ou glissez sur les cases pour les fusionner.'
	}

	const ROW =
		'grid grid-cols-[minmax(0,7.5rem)_minmax(5rem,1fr)_3.5rem] items-center gap-x-3 gap-y-3 text-sm'

	const sliders: { key: StyleKey; label: string }[] = [
		{ key: 'gap', label: 'Espacement' },
		{ key: 'padding', label: 'Marge extérieure' },
		{ key: 'borderWidth', label: 'Bordure' },
		{ key: 'radius', label: 'Arrondi' }
	]

	const colors = [
		{ key: 'background', label: 'Fond' },
		{ key: 'borderColor', label: 'Bordure' }
	] as const

	const formats: { key: Format; icon: typeof Square }[] = [
		{ key: 'square', icon: Square },
		{ key: 'portrait', icon: RectangleVertical }
	]

	function saveAs() {
		const name = prompt(
			'Nom du nouveau modèle :',
			current && !current.builtin ? `${current.name} (copie)` : ''
		)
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

{#snippet title(Icon: typeof Square, text: string)}
	<h3
		class="mb-3 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-neutral-500 uppercase"
	>
		<Icon class="size-4" />
		{text}
	</h3>
{/snippet}

{#snippet span(
	label: string,
	value: number,
	grow: true | string,
	onchange: (value: number) => void
)}
	<div class="flex items-center justify-between gap-2 text-sm">
		<span class="text-neutral-700">{label}</span>
		<div class="flex items-center gap-1">
			<button
				type="button"
				class="btn px-1.5 py-1"
				aria-label="{label} : une case de moins"
				disabled={value <= 1}
				onclick={() => onchange(value - 1)}
			>
				<Minus class="size-3.5" />
			</button>
			<span class="w-14 text-center text-xs tabular-nums">{value} case{value > 1 ? 's' : ''}</span>
			<button
				type="button"
				class="btn px-1.5 py-1"
				aria-label="{label} : une case de plus"
				title={grow === true ? undefined : grow}
				disabled={grow !== true}
				onclick={() => onchange(value + 1)}
			>
				<Plus class="size-3.5" />
			</button>
		</div>
	</div>
{/snippet}

{#snippet stepper(label: string, value: number, onchange: (value: number) => void)}
	<div class="flex items-center justify-between gap-2 text-sm">
		<span class="text-neutral-700">{label}</span>
		<div class="flex items-center gap-1">
			<button
				type="button"
				class="btn px-1.5 py-1"
				aria-label="{label} : moins"
				disabled={value <= 1}
				onclick={() => onchange(value - 1)}
			>
				<Minus class="size-3.5" />
			</button>
			<span class="w-5 text-center tabular-nums">{value}</span>
			<button
				type="button"
				class="btn px-1.5 py-1"
				aria-label="{label} : plus"
				disabled={value >= MAX_GRID}
				onclick={() => onchange(value + 1)}
			>
				<Plus class="size-3.5" />
			</button>
		</div>
	</div>
{/snippet}

<div class="flex flex-col gap-6">
	<section>
		{@render title(LayoutTemplate, 'Modèles')}
		<ul class="grid grid-cols-3 gap-2">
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
					{#if !template.builtin}
						<button
							type="button"
							aria-label="Supprimer le modèle {template.name}"
							title="Supprimer le modèle"
							class="absolute -top-1.5 -right-1.5 hidden size-5 items-center justify-center rounded-full bg-neutral-800 text-white group-hover:flex focus:flex"
							onclick={() => remove(template)}
						>
							<Trash2 class="size-3" />
						</button>
					{/if}
				</li>
			{/each}
		</ul>
		<div class="mt-2 grid grid-cols-2 gap-2 text-xs">
			<button type="button" class="btn" onclick={saveAs}>
				<BookmarkPlus class="size-4" /> Nouveau modèle
			</button>
			<button
				type="button"
				class="btn"
				title={current && !current.builtin
					? `Enregistrer la mise en page dans « ${current.name} »`
					: 'Les modèles intégrés ne changent pas'}
				disabled={!current || current.builtin || !editor.layoutChanged}
				onclick={() => current && overwrite(current)}
			>
				<Save class="size-4" />
				<span class="truncate">
					Écraser {current && !current.builtin ? `« ${current.name} »` : ''}
				</span>
			</button>
		</div>
	</section>

	<section>
		{@render title(Grid3x3, 'Grille')}
		<div class="flex flex-col gap-3">
			<div class="flex items-center justify-between gap-2 text-sm">
				<span class="text-neutral-700">Format</span>
				<div class="flex gap-1">
					{#each formats as { key, icon: Icon } (key)}
						<button
							type="button"
							class={['btn px-2 py-1 text-xs', layout.format === key && 'btn-on']}
							aria-pressed={layout.format === key}
							onclick={() => editor.setFormat(key)}
						>
							<Icon class="size-3.5" />
							{FORMATS[key].label}
						</button>
					{/each}
				</div>
			</div>
			{@render stepper('Colonnes', layout.columns, (value) =>
				editor.setGridSize(value, layout.rows)
			)}
			{@render stepper('Lignes', layout.rows, (value) => editor.setGridSize(layout.columns, value))}
			<div class="flex flex-col gap-2">
				{#if area && selectedArea !== null}
					{@const index = selectedArea}
					<p
						class="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-neutral-500 uppercase"
					>
						<Combine class="size-4" /> Case sélectionnée
					</p>
					{@render span('Largeur', area.cols, canGrow(index, area.cols + 1, area.rows), (value) =>
						editor.setSpan(index, value, area.rows)
					)}
					{@render span('Hauteur', area.rows, canGrow(index, area.cols, area.rows + 1), (value) =>
						editor.setSpan(index, area.cols, value)
					)}
					<button
						type="button"
						class="btn text-xs"
						disabled={area.cols === 1 && area.rows === 1}
						onclick={() => editor.split(index)}
					>
						<Grid2x2 class="size-4" /> Séparer en cases simples
					</button>
				{:else}
					<p class="flex gap-1.5 text-xs text-neutral-600">
						<MousePointerClick class="mt-px size-3.5 shrink-0" />
						<span>
							Cliquez sur une case pour changer sa taille. Glissez d'une case à une autre pour les
							fusionner.
						</span>
					</p>
				{/if}
				<p class="text-xs text-neutral-500">
					Les images des cases couvertes retournent dans la liste.
				</p>
			</div>
			<button type="button" class="btn text-xs" onclick={() => editor.splitAll()}>
				<Grid3x3 class="size-4" /> Tout séparer
			</button>

			<div class={ROW}>
				<label class="contents">
					<span class="text-neutral-700">Rotation</span>
					<input
						type="range"
						min="-180"
						max="180"
						step="0.1"
						value={layout.rotation}
						title="Double-clic pour revenir à 0°"
						class="w-full min-w-0 accent-sky-500"
						oninput={(event) =>
							editor.setTransform({ rotation: Number(event.currentTarget.value) })}
						onchange={() => editor.commit()}
						ondblclick={() => {
							editor.setTransform({ rotation: 0 })
							editor.commit()
						}}
					/>
				</label>
				<AngleField
					label="Rotation de la grille, en degrés"
					value={layout.rotation}
					oninput={(rotation) => editor.setTransform({ rotation })}
					oncommit={() => editor.commit()}
					onstep={(step) => {
						editor.setTransform({ rotation: layout.rotation + step })
						editor.commit()
					}}
				/>
				<label class="contents">
					<span class="text-neutral-700">Zoom</span>
					<input
						type="range"
						min={Math.log(LAYOUT_LIMITS.zoom.min)}
						max={Math.log(LAYOUT_LIMITS.zoom.max)}
						step="0.01"
						value={Math.log(layout.zoom)}
						title="Double-clic pour revenir à 100 %"
						class="w-full min-w-0 accent-sky-500"
						oninput={(event) =>
							editor.setTransform({ zoom: Math.exp(Number(event.currentTarget.value)) })}
						onchange={() => editor.commit()}
						ondblclick={() => {
							editor.setTransform({ zoom: 1 })
							editor.commit()
						}}
					/>
					<span class="text-right text-xs text-neutral-500 tabular-nums">
						{Math.round(layout.zoom * 100)}%
					</span>
				</label>
			</div>
			<div class="grid grid-cols-2 gap-2 text-xs">
				<button
					type="button"
					class="btn"
					title="Plus petit zoom où la grille remplit toute l'image"
					onclick={() => editor.coverGrid()}
				>
					<Expand class="size-4" /> Couvrir
				</button>
				<button
					type="button"
					class="btn"
					title="Remettre la grille au centre"
					disabled={layout.x === 0 && layout.y === 0}
					onclick={() => editor.centerGrid()}
				>
					<Crosshair class="size-4" /> Centrer
				</button>
			</div>
			<p class="flex gap-1.5 text-xs text-neutral-500">
				<Info class="mt-px size-3.5 shrink-0" />
				<span>⌥ ou Espace + glisser pour déplacer la grille. ⌥ + molette pour la zoomer.</span>
			</p>
		</div>
	</section>

	<section>
		{@render title(Palette, 'Style')}
		<div class="flex flex-col gap-3">
			<div class={ROW}>
				{#each sliders as { key, label } (key)}
					{@const limits = LAYOUT_LIMITS[key]}
					<label class="contents">
						<span class="text-neutral-700">{label}</span>
						<input
							type="range"
							min={limits.min}
							max={limits.max}
							step={limits.step}
							value={layout[key]}
							class="w-full min-w-0 accent-sky-500"
							oninput={(event) => editor.setLayout(key, Number(event.currentTarget.value))}
							onchange={() => editor.commit()}
						/>
						<span class="text-right text-xs text-neutral-500 tabular-nums">{layout[key]}</span>
					</label>
				{/each}
			</div>
			<div class="flex gap-4">
				{#each colors as { key, label } (key)}
					<label class="flex items-center gap-2 text-sm text-neutral-700">
						<input
							type="color"
							value={layout[key]}
							class="size-8 cursor-pointer rounded border border-neutral-300 bg-white p-0.5"
							oninput={(event) => editor.setLayout(key, event.currentTarget.value)}
							onchange={() => editor.commit()}
						/>
						{label}
					</label>
				{/each}
			</div>
			<p class="text-xs text-neutral-500">Valeurs en pixels pour une image de 1080 px de large.</p>
		</div>
	</section>
</div>
