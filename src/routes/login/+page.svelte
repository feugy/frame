<script lang="ts">
	import { CircleAlert, Lock, LogIn } from '@lucide/svelte'
	import logo from '#lib/assets/favicon.svg'
	import type { PageProps } from './$types'

	import { page } from '$app/state'

	let { form }: PageProps = $props()

	const next = $derived(page.url.searchParams.get('next') ?? '/')
</script>

<svelte:head>
	<title>Connexion - Frame</title>
</svelte:head>

<main class="flex min-h-dvh items-center justify-center bg-neutral-100 p-4">
	<form
		method="POST"
		action="?{new URLSearchParams({ next })}&/login"
		class="w-full max-w-xs rounded-xl border border-neutral-200 bg-white p-6"
	>
		<h1 class="mb-4 flex items-center gap-2 text-lg font-bold text-neutral-900">
			<img src={logo} alt="" class="size-6" />
			Frame
		</h1>
		<label class="flex flex-col gap-1 text-sm text-neutral-700">
			<span class="inline-flex items-center gap-1.5"><Lock class="size-3.5" /> Mot de passe</span>
			<!-- svelte-ignore a11y_autofocus -->
			<input
				id="password"
				name="password"
				type="password"
				required
				autofocus
				autocomplete="current-password"
				class="rounded-md border-neutral-300"
			/>
		</label>
		{#if form?.invalid}
			<p role="alert" class="mt-2 flex items-center gap-1.5 text-sm text-red-600">
				<CircleAlert class="size-4 shrink-0" />
				Mot de passe incorrect.
			</p>
		{/if}
		<button
			class="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700"
		>
			<LogIn class="size-4" />
			Se connecter
		</button>
	</form>
</main>
