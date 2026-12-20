<script lang="ts">
	interface Props {
		value: number
		label: string
		/** Live update while the user types. */
		oninput: (degrees: number) => void
		/** End of the edit: record one undo step. */
		oncommit: () => void
		/** Arrow keys: turn by this angle and commit. */
		onstep: (degrees: number) => void
	}

	let { value, label, oninput, oncommit, onstep }: Props = $props()

	/** Text of the field while the user types in it. */
	let draft = $state<string | null>(null)

	const format = (degrees: number) => String(Math.round(degrees * 10) / 10).replace('.', ',')

	/** Accepts "12,5", "12.5", "-3" and "12,5°". */
	function parse(text: string) {
		const number = Number(text.replace(',', '.').replace('°', '').trim())
		return text.trim() && Number.isFinite(number) ? number : null
	}
</script>

<div class="flex items-center gap-0.5">
	<input
		type="text"
		inputmode="decimal"
		autocomplete="off"
		aria-label={label}
		title="Angle en degrés. ↑ / ↓ : 1° (Maj : 0,1°)"
		value={draft ?? format(value)}
		class="w-full min-w-0 rounded border-neutral-300 px-1 py-0.5 text-right text-xs tabular-nums"
		oninput={(event) => {
			draft = event.currentTarget.value
			const degrees = parse(draft)
			if (degrees !== null) oninput(degrees)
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
				const step = event.shiftKey ? 0.1 : 1
				onstep(event.key === 'ArrowUp' ? step : -step)
			}
		}}
	/>
	<span class="text-xs text-neutral-500" aria-hidden="true">°</span>
</div>
