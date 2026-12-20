<script lang="ts">
	import {
		BookmarkPlus,
		Crop,
		Grid3x3,
		LayoutTemplate,
		Minus,
		Palette,
		PaintBucket,
		Plus,
		RectangleVertical,
		RotateCw,
		Save,
		Square,
		Trash2,
		ZoomIn
	} from '@lucide/svelte'
	import type { Editor } from '#lib/client/editor.svelte.ts'
	import {
		FORMATS,
		type Format,
		LAYOUT_LIMITS,
		MAX_GRID,
		type StyleKey,
		type Template
	} from '#lib/project.ts'
	import GroupTitle from './GroupTitle.svelte'
	import LayoutPreview from './LayoutPreview.svelte'
	import NumberField from './NumberField.svelte'
	import TransformGroup from './TransformGroup.svelte'

	let { editor }: { editor: Editor } = $props()

	const layout = $derived(editor.doc.layout)
	const current = $derived(editor.template)

	/** Icon, slider, value. */
	const ICON_ROW =
		'grid grid-cols-[1.25rem_minmax(5rem,1fr)_4rem] items-center gap-x-2.5 gap-y-3 text-sm'
	/** Label, slider, value. */
	const LABEL_ROW =
		'grid grid-cols-[minmax(0,7.5rem)_minmax(5rem,1fr)_4rem] items-center gap-x-3 gap-y-3 text-sm'

	const sliders: { key: StyleKey; label: string }[] = [
		{ key: 'gap', label: 'Marge intérieure' },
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

<div class="flex flex-col gap-7">
	<section class="flex flex-col gap-3">
		<GroupTitle icon={LayoutTemplate} title="Modèle" />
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
		<div class="grid grid-cols-2 gap-2 text-xs">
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

	<section class="flex flex-col gap-3">
		<GroupTitle
			icon={Grid3x3}
			title="Grille"
			help="Glissez d'une case à une autre, sur l'aperçu, pour les fusionner."
		/>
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
		</div>
	</section>

	<section class="flex flex-col gap-3">
		<GroupTitle
			icon={Crop}
			title="Cadrage"
			help="Zoom et rotation de toute la grille. Les bords de l'image coupent la grille. Sur l'aperçu : ⌥ ou Espace + glisser pour déplacer la grille, ⌥ + molette pour la zoomer. Double-clic sur un curseur pour le remettre à zéro."
		/>
		<div class="flex flex-col gap-3">
			<div class={ICON_ROW}>
				<label class="contents">
					<span class="flex justify-center text-neutral-500" title="Zoom">
						<ZoomIn class="size-4" />
						<span class="sr-only">Zoom de la grille</span>
					</span>
					<input
						type="range"
						min={Math.log(LAYOUT_LIMITS.zoom.min)}
						max={Math.log(LAYOUT_LIMITS.zoom.max)}
						step="0.01"
						value={Math.log(layout.zoom)}
						title="Zoom de la grille. Double-clic pour revenir à 100 %"
						class="w-full min-w-0 accent-sky-500"
						oninput={(event) =>
							editor.setTransform({ zoom: Math.exp(Number(event.currentTarget.value)) })}
						onchange={() => editor.commit()}
						ondblclick={() => {
							editor.setTransform({ zoom: 1 })
							editor.commit()
						}}
					/>
				</label>
				<NumberField
					label="Zoom de la grille"
					unit="%"
					value={layout.zoom * 100}
					min={LAYOUT_LIMITS.zoom.min * 100}
					max={LAYOUT_LIMITS.zoom.max * 100}
					oninput={(percent) => editor.setTransform({ zoom: percent / 100 })}
					oncommit={() => editor.commit()}
				/>
				<label class="contents">
					<span class="flex justify-center text-neutral-500" title="Rotation">
						<RotateCw class="size-4" />
						<span class="sr-only">Rotation de la grille</span>
					</span>
					<input
						type="range"
						min="-180"
						max="180"
						step="0.1"
						value={layout.rotation}
						title="Rotation de la grille. Double-clic pour revenir à 0°"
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
				<NumberField
					label="Rotation de la grille"
					unit="°"
					decimals={1}
					step={1}
					shiftStep={0.1}
					value={layout.rotation}
					oninput={(rotation) => editor.setTransform({ rotation })}
					oncommit={() => editor.commit()}
				/>
			</div>
		</div>
	</section>

	<TransformGroup
		target="la grille"
		container="l'image"
		help="Les miroirs retournent la disposition des cases : chaque photo suit sa case, sans être retournée. « Couvrir » choisit le plus petit zoom où la grille remplit l'image, « Ajuster » le plus grand zoom où toute la grille reste visible."
		centered={layout.x === 0 && layout.y === 0}
		onrotate={(degrees) => editor.rotateGridBy(degrees)}
		onflip={(axis) => editor.mirrorGrid(axis)}
		oncover={() => editor.coverGrid()}
		onfit={() => editor.fitGrid()}
		oncenter={() => editor.centerGrid()}
	/>

	<section class="flex flex-col gap-3">
		<GroupTitle
			icon={Palette}
			title="Style"
			help="Valeurs en pixels pour une image de 1080 px de large. À l'export, elles suivent la taille choisie."
		/>
		<div class={LABEL_ROW}>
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
				</label>
				<NumberField
					{label}
					unit="px"
					value={layout[key]}
					min={limits.min}
					max={limits.max}
					oninput={(value) => editor.setLayout(key, value)}
					oncommit={() => editor.commit()}
				/>
			{/each}
		</div>
	</section>

	<section class="flex flex-col gap-3">
		<GroupTitle icon={PaintBucket} title="Couleur" />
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
	</section>
</div>
