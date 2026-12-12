<template>
    <!-- Toolbar -->


    <v-container>

        <!-- Text field for filtering -->
        <v-text-field
            v-model="trackListStore.searchQuery"
            label="Поиск по записям..."
            append-icon="mdi-magnify"
            clearable
        >
        </v-text-field>

        <v-btn
            size="small"
            @click="trackListStore.pickRandom"
            class="mb-1"
        >
            <v-icon>mdi-shuffle-variant</v-icon>
            Случайная
        </v-btn>

        <v-pull-to-refresh
            :pull-down-threshold="64"
            @load="pullToRefresh"
        >

            <v-list
                lines="two"
                item-props
            >
                <template v-for="textbook in trackListStore.libraryFiltered" :key="`t${textbook.id}`">
                    <v-list-subheader class="text-h6 textbook-header">{{ textbook.title }}</v-list-subheader>

                    <template v-for="chapter in textbook.chapters" :key="`c${chapter.id}`">
                        <v-list-subheader>{{ chapter.title }}</v-list-subheader>

                        <v-list-item
                            v-for="track in chapter.tracks"
                            :key="track.id"
                            @click="trackListStore.selectTrack(track)"
                            :subtitle="`${track.n_segments} фраз. · Прослушано: ${formatListenCount(track.listenCount)}`"
                        >
                            <template v-slot:prepend>
                                <v-avatar :color="!isDark ? 'grey-lighten-1' : 'grey-darken-3'">
                                    <v-icon :color="'white'">mdi-volume-high</v-icon>
                                </v-avatar>
                            </template>

                            <span class="text-primary">{{ track.title }}</span>
                            <template v-slot:append>
                                {{ toHHMMSS(track.length) }}
                            </template>
                        </v-list-item>
                    </template>
                </template>

                <v-list-item v-if="!trackListStore.isAnyTracksMatching">
                    <v-list-item-title>Нет записей</v-list-item-title>
                </v-list-item>

            </v-list>
        </v-pull-to-refresh>
    </v-container>


</template>

<script setup>
import {toHHMMSS} from "@/helpers/DateHelpers.js";
import {useAccess} from "@/stores/protectionStore.js";
import {useTrackListStore} from "@/stores/trackListStore.js";
import MainMenu from "@/components/MainMenu.vue";
import {useIsDark} from "@/helpers/Themes.js";

const accessStore = useAccess()
const trackListStore = useTrackListStore();
const isDark = useIsDark()
const listenCountFormatter = new Intl.NumberFormat('ru-RU', {
    maximumFractionDigits: 2,
});

const formatListenCount = (value) => {
    return listenCountFormatter.format(Number.isFinite(value) ? value : 0);
}

const pullToRefresh = async ({done}) => {
    accessStore.loadOnStart().then(() => done());
};

</script>

<style>
.textbook-header {
    font-weight: 600;
}

.appbar {
    padding-top: env(safe-area-inset-top);
}
</style>