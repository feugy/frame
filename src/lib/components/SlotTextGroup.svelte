<script lang="ts">
	import {
		AlignVerticalJustifyCenter,
		AlignVerticalJustifyEnd,
		AlignVerticalJustifyStart,
		Bold,
		Italic,
		TextAlignCenter,
		TextAlignEnd,
		TextAlignStart,
		Trash2,
		Type
	} from '@lucide/svelte'
	import type { Editor } from '#lib/client/editor.svelte.ts'
	import { FONTS, type FontKey, type SlotText, TEXT_LIMITS } from '#lib/project.ts'
	import GroupTitle from './GroupTitle.svelte'
	import NumberField from './NumberField.svelte'

	/** The text of an area: content, font, alignments and spacing. */
	let { editor, index }: { editor: Editor; index: number } = $props()

	const text = $derived(editor.doc.slots[index]?.text ?? null)

	/** Label, slider, value. */
	const ROW =
		'grid grid-cols-[minmax(0,6.5rem)_minmax(4rem,1fr)_4rem] items-center gap-x-3 gap-y-3 text-sm'

	type NumberKey = 'size' | 'lineHeight' | 'letterSpacing' | 'padding'
	const sliders: { key: NumberKey; label: string; unit: string; decimals: number }[] = [
		{ key: 'size', label: 'Taille', unit: 'px', decimals: 0 },
		{ key: 'lineHeight', label: 'Interlignage', unit: '×', decimals: 2 },
		{ key: 'letterSpacing', label: 'Espacement', unit: 'px', decimals: 1 },
		{ key: 'padding', label: 'Marge interne', unit: 'px', decimals: 0 }
	]

	const aligns = [
		{ value: 'left', label: 'Aligner à gauche', icon: TextAlignStart },
		{ value: 'center', label: 'Centrer', icon: TextAlignCenter },
		{ value: 'right', label: 'Aligner à droite', icon: TextAlignEnd }
	] as const

	const valigns = [
		{ value: 'top', label: 'En haut', icon: AlignVerticalJustifyStart },
		{ value: 'middle', label: 'Au milieu', icon: AlignVerticalJustifyCenter },
		{ value: 'bottom', label: 'En bas', icon: AlignVerticalJustifyEnd }
	] as const

	/** A change from a button: one undo step. */
	function apply(change: Partial<SlotText>) {
		editor.setText(index, change)
		editor.commit()
	}
</script>

<div class="flex flex-col gap-3">
	<GroupTitle
		icon={Type}
		title="Texte"
		help="Le texte s'affiche au-dessus de la photo. Entrée pour aller à la ligne. Les tailles sont en pixels pour une image de 1080 px de large."
	/>
	<textarea
		rows="3"
		maxlength={TEXT_LIMITS.content}
		placeholder="Ajouter un texte…"
		aria-label="Texte de la case"
		class="w-full resize-y rounded-md border-neutral-300 text-sm"
		value={text?.content ?? ''}
		oninput={(event) => editor.setText(index, { content: event.currentTarget.value })}
		onchange={() => editor.commit()}></textarea>

	{#if text}
		<div class="flex items-center gap-2">
			<select
				aria-label="Police"
				class="min-w-0 flex-1 rounded-md border-neutral-300 py-1.5 text-sm"
				value={text.font}
				onchange={(event) => apply({ font: event.currentTarget.value as FontKey })}
			>
				{#each Object.entries(FONTS) as [key, font] (key)}
					<option value={key} style:font-family={font.family}>{font.label}</option>
				{/each}
			</select>
			<input
				type="color"
				aria-label="Couleur du texte"
				title="Couleur du texte"
				class="size-8 shrink-0 cursor-pointer rounded border border-neutral-300 bg-white p-0.5"
				value={text.color}
				oninput={(event) => editor.setText(index, { color: event.currentTarget.value })}
				onchange={() => editor.commit()}
			/>
		</div>

		<!-- Three groups on one line: style, horizontal alignment, vertical alignment. -->
		<div class="flex items-center justify-between gap-2">
			<div class="flex gap-0.5">
				<button
					type="button"
					class={['btn px-1.5 py-1', text.bold && 'btn-on']}
					aria-pressed={text.bold}
					aria-label="Gras"
					title="Gras"
					onclick={() => apply({ bold: !text.bold })}
				>
					<Bold class="size-4" />
				</button>
				<button
					type="button"
					class={['btn px-1.5 py-1', text.italic && 'btn-on']}
					aria-pressed={text.italic}
					aria-label="Italique"
					title="Italique"
					onclick={() => apply({ italic: !text.italic })}
				>
					<Italic class="size-4" />
				</button>
			</div>
			<div class="flex gap-0.5">
				{#each aligns as { value, label, icon: Icon } (value)}
					<button
						type="button"
						class={['btn px-1.5 py-1', text.align === value && 'btn-on']}
						aria-pressed={text.align === value}
						aria-label={label}
						title={label}
						onclick={() => apply({ align: value })}
					>
						<Icon class="size-4" />
					</button>
				{/each}
			</div>
			<div class="flex gap-0.5">
				{#each valigns as { value, label, icon: Icon } (value)}
					<button
						type="button"
						class={['btn px-1.5 py-1', text.valign === value && 'btn-on']}
						aria-pressed={text.valign === value}
						aria-label={label}
						title={label}
						onclick={() => apply({ valign: value })}
					>
						<Icon class="size-4" />
					</button>
				{/each}
			</div>
		</div>

		<div class={ROW}>
			{#each sliders as { key, label, unit, decimals } (key)}
				{@const limits = TEXT_LIMITS[key]}
				<label class="contents">
					<span class="text-neutral-700">{label}</span>
					<input
						type="range"
						min={limits.min}
						max={limits.max}
						step={limits.step}
						value={text[key]}
						class="w-full min-w-0 accent-sky-500"
						oninput={(event) => editor.setText(index, { [key]: Number(event.currentTarget.value) })}
						onchange={() => editor.commit()}
					/>
				</label>
				<NumberField
					label="{label} du texte"
					{unit}
					{decimals}
					step={limits.step}
					shiftStep={limits.step * 10}
					value={text[key]}
					min={limits.min}
					max={limits.max}
					oninput={(value) => editor.setText(index, { [key]: value })}
					oncommit={() => editor.commit()}
				/>
			{/each}
		</div>

		<button
			type="button"
			class="btn self-start text-xs hover:border-red-300 hover:bg-red-50 hover:text-red-700"
			onclick={() => editor.removeText(index)}
		>
			<Trash2 class="size-4" /> Supprimer le texte
		</button>
	{/if}
</div>
