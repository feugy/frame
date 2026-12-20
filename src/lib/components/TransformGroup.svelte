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

<div class="flex flex-col gap-3">
	<GroupTitle icon={Wand} title="Transformation" {help} />
	<div class="grid grid-cols-2 gap-2 text-xs">
		<button
			type="button"
			class="btn"
			title="Tourner {target} de 90° vers la gauche"
			onclick={() => onrotate(-90)}
		>
			<RotateCcw class="size-4" /> −90°
		</button>
		<button
			type="button"
			class="btn"
			title="Tourner {target} de 90° vers la droite"
			onclick={() => onrotate(90)}
		>
			<RotateCw class="size-4" /> +90°
		</button>
		<button
			type="button"
			class={['btn', flipped?.horizontal && 'btn-on']}
			aria-pressed={flipped?.horizontal}
			title="Miroir horizontal : la gauche et la droite changent de place"
			onclick={() => onflip('horizontal')}
		>
			<CaretsToAxisDashedVertical class="size-4" /> Miroir horizontal
		</button>
		<button
			type="button"
			class={['btn', flipped?.vertical && 'btn-on']}
			aria-pressed={flipped?.vertical}
			title="Miroir vertical : le haut et le bas changent de place"
			onclick={() => onflip('vertical')}
		>
			<CaretsToAxisDashedHorizontal class="size-4" /> Miroir vertical
		</button>
	</div>
	<div class="grid grid-cols-3 gap-2 text-xs">
		<button
			type="button"
			class="btn"
			title="{target[0].toUpperCase()}{target.slice(1)} couvre toute {container}"
			onclick={oncover}
		>
			<Expand class="size-4" /> Couvrir
		</button>
		<button
			type="button"
			class="btn"
			title="{target[0].toUpperCase()}{target.slice(1)} est entièrement visible dans {container}"
			onclick={onfit}
		>
			<Shrink class="size-4" /> Ajuster
		</button>
		<button
			type="button"
			class="btn"
			title="Remettre {target} au centre, sans changer le zoom"
			disabled={centered}
			onclick={oncenter}
		>
			<Crosshair class="size-4" /> Centrer
		</button>
	</div>
</div>
