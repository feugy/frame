<script lang="ts">
	import {
		CaretsToAxisDashedHorizontal,
		CaretsToAxisDashedVertical,
		Crosshair,
		Expand,
		RotateCcw,
		RotateCw,
		Shrink,
		Wand
	} from '@lucide/svelte'
	import GroupTitle from './GroupTitle.svelte'

	/** The same actions for an image and for the grid. */
	interface Props {
		/** "l'image" or "la grille", for the tooltips. */
		target: string
		/** Where the target fits: "la case" or "l'image". */
		container: string
		help?: string
		/** Current mirrors, when they are states (image). Without it, a mirror is an action. */
		flipped?: { horizontal: boolean; vertical: boolean }
		centered: boolean
		onrotate: (degrees: number) => void
		onflip: (axis: 'horizontal' | 'vertical') => void
		oncover: () => void
		onfit: () => void
		oncenter: () => void
	}

	let {
		target,
		container,
		help,
		flipped,
		centered,
		onrotate,
		onflip,
		oncover,
		onfit,
		oncenter
	}: Props = $props()
</script>

<!-- One bar of icon buttons; the name of each action is in its tooltip. -->
{#snippet action(
	Icon: typeof Expand,
	label: string,
	title: string,
	onclick: () => void,
	options: { pressed?: boolean; disabled?: boolean } = {}
)}
	<button
		type="button"
		class={[
			'flex flex-1 items-center justify-center py-1.5 hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent',
			options.pressed ? 'bg-sky-50 text-sky-700 hover:bg-sky-100' : 'text-neutral-800'
		]}
		aria-label={label}
		aria-pressed={options.pressed}
		{title}
		disabled={options.disabled}
		{onclick}
	>
		<Icon class="size-4" />
	</button>
{/snippet}

<div class="flex flex-col gap-3">
	<GroupTitle icon={Wand} title="Transformation" {help} />
	<div
		role="toolbar"
		aria-label="Transformation"
		class="flex divide-x divide-neutral-300 overflow-hidden rounded-md border border-neutral-300 bg-white"
	>
		{@render action(RotateCcw, '−90°', `Tourner ${target} de 90° vers la gauche`, () =>
			onrotate(-90)
		)}
		{@render action(RotateCw, '+90°', `Tourner ${target} de 90° vers la droite`, () =>
			onrotate(90)
		)}
		{@render action(
			CaretsToAxisDashedVertical,
			'Miroir horizontal',
			'Miroir horizontal : la gauche et la droite changent de place',
			() => onflip('horizontal'),
			{ pressed: flipped?.horizontal }
		)}
		{@render action(
			CaretsToAxisDashedHorizontal,
			'Miroir vertical',
			'Miroir vertical : le haut et le bas changent de place',
			() => onflip('vertical'),
			{ pressed: flipped?.vertical }
		)}
		{@render action(Expand, 'Couvrir', `Couvrir : ${target} couvre toute ${container}`, oncover)}
		{@render action(
			Shrink,
			'Ajuster',
			`Ajuster : ${target} est entièrement visible dans ${container}`,
			onfit
		)}
		{@render action(
			Crosshair,
			'Centrer',
			`Centrer : remettre ${target} au centre, sans changer le zoom`,
			oncenter,
			{
				disabled: centered
			}
		)}
	</div>
</div>
