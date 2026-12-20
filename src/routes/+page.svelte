<script lang="ts">
	import { goto, refreshAll } from '$app/navigation'
	import type { PageProps } from './$types'

	let { data }: PageProps = $props()

	let creating = $state(false)
	let errorMessage = $state('')

	async function create() {
		creating = true
		errorMessage = ''
		try {
			const response = await fetch('/api/projects', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: '{}'
			})
			if (!response.ok) throw new Error(`Création impossible (${response.status})`)
			const project = (await response.json()) as { id: string }
			await goto(`/p/${project.id}`)
		} catch (cause) {
			errorMessage = (cause as Error).message
		} finally {
			creating = false
		}
	}

	async function remove(id: string, name: string) {
		if (!confirm(`Supprimer définitivement « ${name} » et ses images ?`)) return
		const response = await fetch(`/api/projects/${id}`, { method: 'DELETE' })
		if (!response.ok) errorMessage = `Suppression impossible (${response.status})`
		await refreshAll()
	}

	const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
</script>

<svelte:head>
	<title>Frame</title>
</svelte:head>

<div class="min-h-dvh bg-neutral-100">
	<header class="border-b border-neutral-200 bg-white">
		<div class="mx-auto flex max-w-5xl items-center gap-4 px-4 py-4">
			<h1 class="text-xl font-bold text-neutral-900">Frame</h1>
			<div class="ml-auto flex items-center gap-3">
				{#if data.storageMode === 'local'}
					<span class="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
						Stockage local
					</span>
				{/if}
				{#if data.authEnabled}
					<form method="POST" action="/login?/logout">
						<button class="text-sm text-neutral-500 hover:text-neutral-900">Déconnexion</button>
					</form>
				{/if}
				<button
					type="button"
					class="rounded-md bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700 disabled:opacity-50"
					disabled={creating}
					onclick={create}
				>
					{creating ? 'Création…' : 'Nouveau projet'}
				</button>
			</div>
		</div>
	</header>

	<main class="mx-auto max-w-5xl px-4 py-8">
		{#if errorMessage}
			<p role="alert" class="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
				{errorMessage}
			</p>
		{/if}

		{#if data.projects.length === 0}
			<div class="rounded-xl border border-dashed border-neutral-300 bg-white p-12 text-center">
				<p class="text-neutral-600">Aucun projet pour l'instant.</p>
				<button
					type="button"
					class="mt-4 rounded-md bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500"
					onclick={create}
				>
					Créer une composition
				</button>
			</div>
		{:else}
			<ul class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
				{#each data.projects as project (project.id)}
					<li class="group relative overflow-hidden rounded-xl border border-neutral-200 bg-white">
						<a href="/p/{project.id}" class="block">
							<div class="aspect-square bg-neutral-200">
								{#if project.hasPreview}
									<img
										src="/api/files/projects/{project.id}/preview.jpg?v={encodeURIComponent(
											project.updatedAt
										)}"
										alt=""
										loading="lazy"
										class="h-full w-full object-cover"
									/>
								{/if}
							</div>
							<div class="px-3 py-2">
								<p class="truncate text-sm font-medium text-neutral-900">{project.name}</p>
								<p class="text-xs text-neutral-500">
									{dateFormat.format(new Date(project.updatedAt))}
								</p>
							</div>
						</a>
						<button
							type="button"
							aria-label="Supprimer {project.name}"
							title="Supprimer"
							class="absolute top-2 right-2 hidden size-7 items-center justify-center rounded-full bg-black/60 text-sm text-white group-hover:flex focus:flex"
							onclick={() => remove(project.id, project.name)}
						>
							×
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</main>
</div>
