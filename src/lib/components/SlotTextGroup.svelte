<script lang="ts">
	import {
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
		'grid grid-cols-[minmax(0,8.5rem)_minmax(4rem,1fr)_4rem] items-center gap-x-3 gap-y-3 text-sm'

	type NumberKey = 'size' | 'lineHeight' | 'letterSpacing' | 'padding'
	const sliders: { key: NumberKey; label: string; unit: string; decimals: number }[] = [
		{ key: 'size', label: 'Taille', unit: 'px', decimals: 0 },
		{ key: 'lineHeight', label: 'Interlignage', unit: '×', decimals: 2 },
		{ key: 'letterSpacing', label: 'Espacement', unit: 'px', decimals: 1 },
		{ key: 'padding', label: 'Distance aux bords', unit: 'px', decimals: 0 }
	]

	const aligns = [
		{ value: 'left', label: 'Aligner à gauche', icon: TextAlignStart },
		{ value: 'center', label: 'Centrer', icon: TextAlignCenter },
		{ value: 'right', label: 'Aligner à droite', icon: TextAlignEnd }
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
</script>

<div class="flex flex-col gap-3">
	<GroupTitle
		icon={Type}
		title="Texte"
		help="Le texte s'affiche au-dessus de la photo. Entrée pour aller à la ligne. « Paragraphe » aligne les lignes entre elles, « Position » place le bloc de texte dans la case. Les tailles sont en pixels pour une image de 1080 px de large."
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
			{/if}
		{/snippet}
	</GroupTitle>
	<textarea
		rows="2"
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

		<div class="flex items-start justify-between gap-3">
			<div class="flex flex-col gap-1.5">
				<span class="text-xs text-neutral-500">Paragraphe</span>
				<div class="flex gap-2">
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
				</div>
			</div>
			<div class="flex flex-col items-center gap-1.5">
				<span class="text-xs text-neutral-500">Position</span>
				<div
					class="grid grid-cols-3 gap-0.5 rounded-md border border-neutral-300 bg-white p-0.5"
					role="group"
					aria-label="Position du texte dans la case"
				>
					{#each positions as { valign, anchor, label } (label)}
						{@const active = text.valign === valign && text.anchor === anchor}
						<button
							type="button"
							class="group/point flex size-5 items-center justify-center rounded-sm hover:bg-sky-50"
							aria-pressed={active}
							aria-label={label}
							title={label}
							onclick={() => apply({ valign, anchor })}
						>
							<span
								class={[
									'rounded-full',
									active
										? 'size-2.5 bg-sky-500'
										: 'size-1.5 bg-neutral-300 group-hover/point:bg-sky-400'
								]}
							></span>
						</button>
					{/each}
				</div>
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
	{/if}
</div>
