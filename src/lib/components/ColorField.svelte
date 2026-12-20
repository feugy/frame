<script lang="ts">
	import { joinColor, splitColor } from '#lib/color.ts'
	import NumberField from './NumberField.svelte'

	/**
	 * A color with its opacity: a swatch (it opens the native picker, which has no opacity in
	 * Chrome and Firefox) and an opacity field, 0 to 100 %. 0 % is transparent.
	 */
	interface Props {
		/** "#rrggbb" or "#rrggbbaa". */
		value: string
		/** Name of the color, for the tooltip and the accessible names. */
		label: string
		/** Size of the swatch. */
		size?: 'sm' | 'md'
		/** Live update. */
		oninput: (value: string) => void
		/** End of the change: one undo step. */
		oncommit: () => void
	}

	let { value, label, size = 'md', oninput, oncommit }: Props = $props()

	const parts = $derived(splitColor(value))
	const percent = $derived(Math.round(parts.alpha * 100))
</script>

<div class="flex shrink-0 items-center gap-1.5">
	<label
		class={[
			'relative shrink-0 cursor-pointer overflow-hidden rounded border border-neutral-300 bg-[repeating-conic-gradient(#d4d4d4_0_25%,#ffffff_0_50%)] bg-size-[8px_8px]',
			size === 'sm' ? 'size-6' : 'size-8'
		]}
		title={label}
	>
		<span class="absolute inset-0" style:background-color={value}></span>
		<!-- The native picker sets the color, and keeps the opacity (a transparent color becomes
		     opaque: the picked color shows). -->
		<input
			type="color"
			aria-label={label}
			class="absolute inset-0 size-full cursor-pointer opacity-0"
			value={parts.rgb}
			oninput={(event) => oninput(joinColor(event.currentTarget.value, parts.alpha || 1))}
			onchange={oncommit}
		/>
	</label>
	<div class="w-14">
		<NumberField
			label="Opacité : {label}"
			unit="%"
			value={percent}
			min={0}
			max={100}
			step={1}
			shiftStep={10}
			oninput={(next) => oninput(joinColor(parts.rgb, next / 100))}
			{oncommit}
		/>
	</div>
</div>
