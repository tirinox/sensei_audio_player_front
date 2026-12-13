<template>
    <v-list-item
        @click="trackListStore.selectTrack(track)"
        :subtitle="subtitle"
    >
        <template v-slot:prepend>
            <v-avatar :color="!isDark ? 'grey-lighten-1' : 'grey-darken-3'">
                <v-icon color="white">{{ track.listenCount > 0 ? 'mdi-check' : 'mdi-volume-high' }}</v-icon>
            </v-avatar>
        </template>

        <span class="text-primary">{{ track.title }}</span>

        <template v-slot:append>
            <span class="text-caption mr-1">{{ toHHMMSS(track.length) }}</span>
            <v-btn
                icon
                variant="text"
                size="small"
                :color="track.favorite ? 'amber-darken-2' : undefined"
                :aria-label="track.favorite ? 'Убрать из избранного' : 'В избранное'"
                @click.stop="trackListStore.toggleFavorite(track.id)"
            >
                <v-icon>{{ track.favorite ? 'mdi-star' : 'mdi-star-outline' }}</v-icon>
            </v-btn>
        </template>
    </v-list-item>
</template>

<script setup>
import {computed} from "vue";
import {toHHMMSS} from "@/helpers/DateHelpers.js";
import {useTrackListStore} from "@/stores/trackListStore.js";
import {useIsDark} from "@/helpers/Themes.js";

const props = defineProps({
    track: {type: Object, required: true},
    showChapter: Boolean,  // in flat lists (favorites), say where the track is from
});

const trackListStore = useTrackListStore();
const isDark = useIsDark();
const listenCountFormatter = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 2});

const subtitle = computed(() => {
    const parts = [
        `${props.track.n_segments} фраз.`,
        `Прослушано: ${listenCountFormatter.format(props.track.listenCount || 0)}`,
    ];
    if (props.showChapter) {
        parts.unshift(`${props.track.textbookTitle} · ${props.track.chapterTitle}`);
    }
    return parts.join(' · ');
});
</script>
