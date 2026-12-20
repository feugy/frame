<script lang="ts">
	import {
		Bold,
		CaseUpper,
		Italic,
		LetterSpacing,
		LineHeight,
		Pilcrow,
		Plus,
		ScanText,
		Strikethrough,
		TextAlignCenter,
		TextAlignEnd,
		TextAlignStart,
		Trash2,
		Type,
		Underline
	} from '@lucide/svelte'
	import type { Editor } from '#lib/client/editor.svelte.ts'
	import { FONTS, type FontKey, type SlotText, TEXT_LIMITS } from '#lib/project.ts'
	import GroupTitle from './GroupTitle.svelte'
	import NumberField from './NumberField.svelte'
	import { TOOLBAR, toolbarButton } from './toolbar.ts'

	/** The "Texte" and "Paragraphe" groups of an area. The text itself edits on the composition. */
	let { editor, index }: { editor: Editor; index: number } = $props()

	const text = $derived(editor.doc.slots[index]?.text ?? null)
	const editing = $derived(editor.editingText === index)

	/** Icon (with the label in its tooltip), slider, value. */
	const ROW =
		'grid grid-cols-[1.25rem_minmax(4rem,1fr)_4rem] items-center gap-x-2.5 gap-y-3 text-sm'

	/** Step of the size field arrow keys, in pixels. */
	const SIZE_STEP = 2

	type NumberKey = 'lineHeight' | 'letterSpacing' | 'padding'
	type Slider = {
		key: NumberKey
		label: string
		/** Accessible name of the number field. */
		field: string
		icon: typeof Type
		unit: string
		decimals: number
	}
	const textSliders: Slider[] = [
		{
			key: 'letterSpacing',
			label: 'Espacement des lettres',
			field: 'Espacement des lettres',
			icon: LetterSpacing,
			unit: 'px',
			decimals: 1
		}
	]
	const paragraphSliders: Slider[] = [
		{
			key: 'lineHeight',
			label: 'Interligne',
			field: 'Interligne du texte',
			icon: LineHeight,
			unit: '×',
			decimals: 2
		},
		{
			key: 'padding',
			label: 'Distance aux bords',
			field: 'Distance aux bords du texte',
			icon: ScanText,
			unit: 'px',
			decimals: 0
		}
	]

	const aligns = [
		{ value: 'left', label: 'Aligner les lignes à gauche', icon: TextAlignStart },
		{ value: 'center', label: 'Centrer les lignes', icon: TextAlignCenter },
		{ value: 'right', label: 'Aligner les lignes à droite', icon: TextAlignEnd }
	] as const

	/** Position of the text block: 3 x 3 points, by rows (top, middle, bottom). */
	const positions = (['top', 'middle', 'bottom'] as const).flatMap((valign) =>
		(['left', 'center', 'right'] as const).map((anchor) => ({
			valign,
			anchor,
			label:
				valign === 'middle' && anchor === 'center'
					? 'Au centre'
					: `${{ top: 'En haut', middle: 'Au milieu', bottom: 'En bas' }[valign]} ${
							{ left: 'à gauche', center: 'au centre', right: 'à droite' }[anchor]
						}`
		}))
	)

	/** A change from a button: one undo step. */
	function apply(change: Partial<SlotText>) {
		editor.setText(index, change)
		editor.commit()
	}

	/** The pointer down on the button would end the edition (blur): keep the focus in the text. */
	const keepFocus = (event: PointerEvent) => editing && event.preventDefault()
</script>

{#snippet sliders(list: Slider[], current: SlotText)}
	<div class={ROW}>
		{#each list as { key, label, field, icon: Icon, unit, decimals } (key)}
			{@const limits = TEXT_LIMITS[key]}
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
					value={current[key]}
					title={label}
					class="w-full min-w-0 accent-sky-500"
					oninput={(event) => editor.setText(index, { [key]: Number(event.currentTarget.value) })}
					onchange={() => editor.commit()}
				/>
			</label>
			<NumberField
				label={field}
				{unit}
				{decimals}
				step={limits.step}
				shiftStep={limits.step * 10}
				value={current[key]}
				min={limits.min}
				max={limits.max}
				oninput={(value) => editor.setText(index, { [key]: value })}
				oncommit={() => editor.commit()}
			/>
		{/each}
	</div>
{/snippet}

<div class="flex flex-col gap-3">
	<GroupTitle
		icon={Type}
		title="Texte"
		help="Le texte s'écrit directement sur la case : + pour l'ajouter, double-clic sur la case pour le modifier. Entrée pour aller à la ligne, Échap pour terminer. Les tailles sont en pixels pour une image de 1080 px de large."
	>
		{#snippet actions()}
			{#if text}
				<button
					type="button"
					class="flex size-6 items-center justify-center rounded-full text-neutral-400 hover:bg-red-50 hover:text-red-700"
					aria-label="Supprimer le texte"
					title="Supprimer le texte"
					onclick={() => editor.removeText(index)}
				>
					<Trash2 class="size-4" />
				</button>
			{:else}
				<button
					type="button"
					class="flex size-6 items-center justify-center rounded-full text-neutral-500 hover:bg-sky-50 hover:text-sky-700"
					aria-label="Ajouter un texte"
					title="Ajouter un texte"
					onclick={() => editor.startTextEdit(index)}
				>
					<Plus class="size-4" />
				</button>
			{/if}
		{/snippet}
	</GroupTitle>

	{#if text}
		<div class="flex items-center gap-2">
			<select
				aria-label="Police"
				class="min-w-0 flex-1 rounded border-neutral-300 bg-size-[1.25em_1.25em] bg-position-[right_0.25rem_center] py-0.5 pr-6 pl-1.5 text-xs"
				value={text.font}
				onchange={(event) => apply({ font: event.currentTarget.value as FontKey })}
			>
				{#each Object.entries(FONTS) as [key, font] (key)}
					<option value={key} style:font-family={font.family}>{font.label}</option>
				{/each}
			</select>
			<div class="w-16 shrink-0">
				<NumberField
					label="Taille du texte"
					unit="px"
					value={text.size}
					min={TEXT_LIMITS.size.min}
					max={TEXT_LIMITS.size.max}
					step={SIZE_STEP}
					shiftStep={SIZE_STEP * 5}
					positive
					oninput={(size) => editor.setText(index, { size })}
					oncommit={() => editor.commit()}
				/>
			</div>
		</div>

		<div class="flex items-center gap-2">
			<div role="toolbar" aria-label="Style du texte" class={TOOLBAR}>
				<button
					type="button"
					class="{toolbarButton(text.bold)} w-9"
					aria-pressed={text.bold}
					aria-label="Gras"
					title="Gras"
					onpointerdown={keepFocus}
					onclick={() => apply({ bold: !text.bold })}
				>
					<Bold class="size-4" />
				</button>
				<button
					type="button"
					class="{toolbarButton(text.italic)} w-9"
					aria-pressed={text.italic}
					aria-label="Italique"
					title="Italique"
					onpointerdown={keepFocus}
					onclick={() => apply({ italic: !text.italic })}
				>
					<Italic class="size-4" />
				</button>
				<button
					type="button"
					class="{toolbarButton(text.underline)} w-9"
					aria-pressed={text.underline}
					aria-label="Souligné"
					title="Souligné"
					onpointerdown={keepFocus}
					onclick={() => apply({ underline: !text.underline })}
				>
					<Underline class="size-4" />
				</button>
				<button
					type="button"
					class="{toolbarButton(text.strike)} w-9"
					aria-pressed={text.strike}
					aria-label="Barré"
					title="Barré"
					onpointerdown={keepFocus}
					onclick={() => apply({ strike: !text.strike })}
				>
					<Strikethrough class="size-4" />
				</button>
				<button
					type="button"
					class="{toolbarButton(text.uppercase)} w-9"
					aria-pressed={text.uppercase}
					aria-label="Tout en majuscules"
					title="Tout en majuscules"
					onpointerdown={keepFocus}
					onclick={() => apply({ uppercase: !text.uppercase })}
				>
					<CaseUpper class="size-4" />
				</button>
			</div>
			<label class="ml-auto flex items-center gap-2 text-sm text-neutral-700">
				Couleur
				<input
					type="color"
					aria-label="Couleur du texte"
					class="size-8 shrink-0 cursor-pointer rounded border border-neutral-300 bg-white p-0.5"
					value={text.color}
					oninput={(event) => editor.setText(index, { color: event.currentTarget.value })}
					onchange={() => editor.commit()}
				/>
			</label>
		</div>

		{@render sliders(textSliders, text)}
	{/if}
</div>

{#if text}
	<div class="flex flex-col gap-3">
		<GroupTitle
			icon={Pilcrow}
			title="Paragraphe"
			help="Les boutons d'alignement alignent les lignes entre elles. La grille de points place le bloc de texte dans la case."
		/>
		<div class="flex items-center justify-between gap-3">
			<div role="toolbar" aria-label="Alignement des lignes" class={TOOLBAR}>
				{#each aligns as { value, label, icon: Icon } (value)}
					<button
						type="button"
						class="{toolbarButton(text.align === value)} w-9"
						aria-pressed={text.align === value}
						aria-label={label}
						title={label}
						onpointerdown={keepFocus}
						onclick={() => apply({ align: value })}
					>
						<Icon class="size-4" />
					</button>
				{/each}
			</div>
			<div
				class="grid grid-cols-3 rounded-md border border-neutral-300 bg-white p-0.5"
				role="group"
				aria-label="Position du texte dans la case"
			>
				{#each positions as { valign, anchor, label } (label)}
					{@const active = text.valign === valign && text.anchor === anchor}
					<button
						type="button"
						class="group/point flex size-4 items-center justify-center rounded-sm hover:bg-sky-50"
						aria-pressed={active}
						aria-label={label}
						title={label}
						onpointerdown={keepFocus}
						onclick={() => apply({ valign, anchor })}
					>
						<span
							class={[
								'rounded-full',
								active
									? 'size-2 bg-sky-500'
									: 'size-1.5 bg-neutral-300 group-hover/point:bg-sky-400'
							]}
						></span>
					</button>
				{/each}
			</div>
		</div>
		{@render sliders(paragraphSliders, text)}
	</div>
{/if}
