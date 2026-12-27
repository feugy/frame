<script lang="ts">
	import {
		Crop,
		GapHorizontal,
		Grid3x3,
		Minus,
		PaintBucket,
		Palette,
		Plus,
		RectangleVertical,
		RotateCw,
		Square,
		SquarePadding,
		SquareRoundCorner,
		ZoomIn
	} from '@lucide/svelte'
	import type { Editor } from '#lib/client/editor.svelte.ts'
	import { FORMATS, type Format, LAYOUT_LIMITS, MAX_GRID, type StyleKey } from '#lib/project.ts'
	import ColorField from './ColorField.svelte'
	import GroupTitle from './GroupTitle.svelte'
	import NumberField from './NumberField.svelte'
	import TransformGroup from './TransformGroup.svelte'

	let { editor }: { editor: Editor } = $props()

	const layout = $derived(editor.layer.layout)

	/** Icon, slider, value. */
	const ICON_ROW =
		'grid grid-cols-[1.25rem_minmax(5rem,1fr)_4rem] items-center gap-x-2.5 gap-y-3 text-sm'

	/** Style sliders: an icon, with the label in its tooltip. */
	const sliders: { key: StyleKey; label: string; icon: typeof Square }[] = [
		{ key: 'gap', label: 'Espacement', icon: GapHorizontal },
		{ key: 'padding', label: 'Marge', icon: SquarePadding },
		{ key: 'borderWidth', label: 'Bordure', icon: Square },
		{ key: 'radius', label: 'Arrondi', icon: SquareRoundCorner }
	]

	const colors = [
		{ key: 'background', label: 'Fond', name: 'Couleur du fond de la page' },
		{ key: 'borderColor', label: 'Bordure', name: 'Couleur de la bordure des cases' }
	] as const

	const formats: { key: Format; icon: typeof Square }[] = [
		{ key: 'square', icon: Square },
		{ key: 'portrait', icon: RectangleVertical }
	]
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
		<GroupTitle
			icon={Grid3x3}
			title="Grille"
			help="Cliquez sur un emplacement de l'aperçu. Les flèches sur ses côtés l'étendent ou le réduisent d'une case dans cette direction."
		/>
		<div class="flex flex-col gap-3">
			<div class="flex items-center justify-between gap-2 text-sm">
				<span class="text-neutral-700">Format</span>
				<div class="flex gap-1">
					{#each formats as { key, icon: Icon } (key)}
						<button
							type="button"
							class={['btn px-2 py-1 text-xs', editor.doc.format === key && 'btn-on']}
							aria-pressed={editor.doc.format === key}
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
			help="Zoom et rotation de toute la grille. Les bords de l'image coupent la grille. Sur l'aperçu : glissez pour déplacer la grille, molette ou pincement pour la zoomer, deux doigts pour la tourner. Double-clic sur un curseur pour le remettre à zéro."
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
		<div class={ICON_ROW}>
			{#each sliders as { key, label, icon: Icon } (key)}
				{@const limits = LAYOUT_LIMITS[key]}
				<label class="contents">
					<span class="flex justify-center text-neutral-500" title={label}>
						<Icon class="size-4" />
						<span class="sr-only">{label}</span>
					</span>
					<input
						type="range"
						min={limits.min}
						max={limits.max}
						step={limits.step}
						value={layout[key]}
						title={label}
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
		<div class="flex flex-col gap-2">
			{#each colors as { key, label, name } (key)}
				<div class="flex items-center gap-2 text-sm text-neutral-700">
					<span class="min-w-0 flex-1">{label}</span>
					<ColorField
						value={layout[key]}
						label={name}
						oninput={(value) => editor.setLayout(key, value)}
						oncommit={() => editor.commit()}
					/>
				</div>
			{/each}
		</div>
	</section>
</div>
