<script setup lang="ts">
import {useRouter} from "vue-router";
import {usePlayerStore} from "@/stores/playerStore.js";
import {useTrackListStore} from "@/stores/trackListStore.js";

const router = useRouter();
const playerStore = usePlayerStore();
const trackListStore = useTrackListStore();

const goBack = () => {
    playerStore.stop()
    router.push('/');
};


</script>

<template>
    <v-btn icon @click="goBack">
        <v-icon>mdi-arrow-left</v-icon>
    </v-btn>
    <v-toolbar-title>{{ playerStore.title }}
    </v-toolbar-title>
    <v-btn
        v-if="playerStore.currentTrack"
        icon
        :color="trackListStore.isFavorite(playerStore.currentTrack.id) ? 'amber-darken-2' : undefined"
        :aria-label="trackListStore.isFavorite(playerStore.currentTrack.id) ? 'Убрать из избранного' : 'В избранное'"
        @click="trackListStore.toggleFavorite(playerStore.currentTrack.id)"
    >
        <v-icon>{{ trackListStore.isFavorite(playerStore.currentTrack.id) ? 'mdi-star' : 'mdi-star-outline' }}</v-icon>
    </v-btn>
</template>

<style scoped>

</style>