<script setup lang="ts">
// Page d'erreur de tout le site (adresse inconnue, panne) : en français, calme,
// avec un chemin pour repartir. Jamais de rouge : une erreur n'est pas une faute.
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()
const introuvable = computed(() => props.error?.statusCode === 404)

useSeoMeta({ title: () => (introuvable.value ? 'Page introuvable · Horizon Ouvert' : 'Un souci · Horizon Ouvert') })
</script>

<template>
  <main class="page erreur">
    <h1>{{ introuvable ? 'Cette page n’existe pas.' : 'Quelque chose n’a pas fonctionné.' }}</h1>
    <p class="muted">
      {{ introuvable
        ? 'L’adresse est peut-être incomplète, ou la page a changé de place.'
        : 'Ce n’est pas de ton fait. Réessaie dans un moment.' }}
    </p>
    <div class="entrees">
      <a href="/hub/" class="button">Aller au Hub</a>
      <a href="/" @click.prevent="clearError({ redirect: '/' })">Revenir à l’accueil</a>
    </div>
  </main>
</template>

<style scoped>
.erreur { text-align: center; padding-top: 18vh; }
.entrees { display: flex; flex-wrap: wrap; gap: 12px 20px; justify-content: center; align-items: center; margin-top: 28px; }
</style>
