<script lang="ts">
	interface Props {
		/** Value in the unit of the field (for example percent, not a ratio). */
		value: number
		unit: string
		label: string
		decimals?: number
		min?: number
		max?: number
		/** Arrow keys step, and step with Shift. */
		step?: number
		shiftStep?: number
		/** Only accept numbers above 0: other keys are blocked, 0 is ignored. */
		positive?: boolean
		/** Live update while the user types or uses the arrows. */
		oninput: (value: number) => void
		/** End of the edit: record one undo step. */
		oncommit: () => void
	}

	let {
		value,
		unit,
		label,
		decimals = 0,
		min = -Infinity,
		max = Infinity,
		step = 1,
		shiftStep = step * 10,
		positive = false,
		oninput,
		oncommit
	}: Props = $props()

	/** Text of the field while the user types in it. */
	let draft = $state<string | null>(null)

	const factor = $derived(10 ** decimals)
	const format = (number: number) => String(Math.round(number * factor) / factor).replace('.', ',')
	const clamp = (number: number) => Math.min(max, Math.max(min, number))

	/** Accepts "12,5", "12.5", "-3" and "12,5 px". */
	function parse(text: string) {
		const number = Number(text.replace(',', '.').replace(unit, '').trim())
		if (!text.trim() || !Number.isFinite(number) || (positive && number <= 0)) return null
		return clamp(number)
	}
</script>

<div class="flex min-w-0 items-center gap-0.5">
	<input
		type="text"
		inputmode="decimal"
		autocomplete="off"
		aria-label="{label} ({unit})"
		title="↑ / ↓ : {format(step)} {unit} (Maj : {format(shiftStep)} {unit})"
		value={draft ?? format(value)}
		class="w-full min-w-0 rounded border-neutral-300 px-1 py-0.5 text-right text-xs tabular-nums"
		oninput={(event) => {
			draft = event.currentTarget.value
			const number = parse(draft)
			if (number !== null) oninput(number)
		}}
		onbeforeinput={(event) => {
			// Digits and decimal separators only: no sign.
			if (positive && event.data && /[^\d.,]/.test(event.data)) event.preventDefault()
		}}
		onchange={() => {
			draft = null
			oncommit()
		}}
		onblur={() => (draft = null)}
		onkeydown={(event) => {
			if (event.key === 'Enter') event.currentTarget.blur()
			if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
				event.preventDefault()
				draft = null
				const delta = (event.shiftKey ? shiftStep : step) * (event.key === 'ArrowUp' ? 1 : -1)
				oninput(clamp(Math.round((value + delta) * factor) / factor))
				oncommit()
			}
		}}
	/>
	<span class="w-4 shrink-0 text-xs text-neutral-500" aria-hidden="true">{unit}</span>
</div>
