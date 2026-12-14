<template>
    <v-container>
        <v-text-field
            v-model="trackListStore.searchQuery"
            label="Поиск: название, фраза, кана или ромадзи"
            append-icon="mdi-magnify"
            :loading="trackListStore.isSearching"
            clearable
            hide-details
            class="mb-2"
        />

        <v-btn
            size="small"
            @click="trackListStore.pickRandom"
            class="mb-2"
        >
            <v-icon>mdi-shuffle-variant</v-icon>
            Случайная
        </v-btn>

        <v-pull-to-refresh
            :pull-down-threshold="64"
            @load="pullToRefresh"
        >
            <!-- Search: matches from all textbooks at once -->
            <v-list v-if="trackListStore.query" lines="two">
                <template v-for="textbook in trackListStore.libraryFiltered" :key="`t${textbook.id}`">
                    <v-list-subheader class="text-h6 textbook-header">{{ textbook.title }}</v-list-subheader>
                    <template v-for="chapter in textbook.chapters" :key="`c${chapter.id}`">
                        <v-list-subheader>{{ chapter.title }}</v-list-subheader>
                        <template v-for="track in chapter.tracks" :key="track.id">
                            <TrackItem :track="track"/>
                            <!-- phrases found in it: a click plays the track from that phrase -->
                            <v-list-item
                                v-for="segment in track.found?.segments"
                                :key="`s${segment.id}`"
                                density="compact"
                                class="found-phrase"
                                @click="trackListStore.selectTrack(track, segment.index)"
                            >
                                <span class="text-medium-emphasis mr-2">#{{ segment.index }}</span>{{ stripFurigana(segment.text) }}
                            </v-list-item>
                            <v-list-item
                                v-if="track.found && track.found.n_matches > track.found.segments.length"
                                density="compact"
                                class="found-phrase text-medium-emphasis"
                            >
                                и ещё {{ track.found.n_matches - track.found.segments.length }}
                            </v-list-item>
                        </template>
                    </template>
                </template>

                <v-list-item v-if="!trackListStore.isAnyTracksMatching">
                    <v-list-item-title>Нет записей</v-list-item-title>
                </v-list-item>
            </v-list>

            <!-- Browsing: a tab per textbook plus favorites -->
            <template v-else>
                <v-tabs
                    :model-value="trackListStore.currentTab"
                    @update:model-value="trackListStore.setTab"
                    show-arrows
                    color="primary"
                    class="mb-2"
                >
                    <v-tab :value="FAVORITES_TAB" prepend-icon="mdi-star">
                        Избранное ({{ trackListStore.favorites.length }})
                    </v-tab>
                    <v-tab
                        v-for="textbook in trackListStore.library"
                        :key="textbook.id"
                        :value="String(textbook.id)"
                    >
                        {{ textbook.title }}
                    </v-tab>
                </v-tabs>

                <v-list v-if="trackListStore.currentTab === FAVORITES_TAB" lines="two">
                    <TrackItem
                        v-for="track in trackListStore.favorites"
                        :key="track.id"
                        :track="track"
                        show-chapter
                    />
                    <v-list-item v-if="!trackListStore.favorites.length">
                        <v-list-item-title>Пока пусто</v-list-item-title>
                        <v-list-item-subtitle>Нажмите ☆ у записи, чтобы добавить её сюда</v-list-item-subtitle>
                    </v-list-item>
                </v-list>

                <v-expansion-panels
                    v-else-if="trackListStore.currentTextbook"
                    v-model="trackListStore.openChapters"
                    multiple
                    variant="accordion"
                >
                    <v-expansion-panel
                        v-for="chapter in trackListStore.currentTextbook.chapters"
                        :key="chapter.id"
                        :value="chapter.id"
                    >
                        <v-expansion-panel-title>
                            <span class="flex-grow-1">{{ chapter.title }}</span>
                            <v-chip size="small" class="mr-2" :color="listened(chapter) === chapter.tracks.length ? 'success' : undefined">
                                {{ listened(chapter) }} / {{ chapter.tracks.length }}
                            </v-chip>
                        </v-expansion-panel-title>
                        <v-expansion-panel-text class="chapter-tracks">
                            <v-list lines="two">
                                <TrackItem v-for="track in chapter.tracks" :key="track.id" :track="track"/>
                            </v-list>
                        </v-expansion-panel-text>
                    </v-expansion-panel>
                </v-expansion-panels>
            </template>
        </v-pull-to-refresh>
    </v-container>
</template>

<script setup>
import {watch} from "vue";
import {stripFurigana} from "@/helpers/Nihongo.js";
import {useAccess} from "@/stores/protectionStore.js";
import {FAVORITES_TAB, useTrackListStore} from "@/stores/trackListStore.js";
import TrackItem from "@/components/TrackItem.vue";

const accessStore = useAccess()
const trackListStore = useTrackListStore();

// tracks of the chapter listened at least once
const listened = (chapter) => chapter.tracks.filter(t => t.listenCount > 0).length;

watch(() => trackListStore.query, () => trackListStore.search(), {immediate: true});

const pullToRefresh = async ({done}) => {
    accessStore.loadOnStart().then(() => done());
};
</script>

<style>
.textbook-header {
    font-weight: 600;
}

.found-phrase {
    padding-inline-start: 72px !important;
    min-height: 32px !important;
}

.chapter-tracks .v-expansion-panel-text__wrapper {
    padding: 0;
}

.appbar {
    padding-top: env(safe-area-inset-top);
}
</style>
