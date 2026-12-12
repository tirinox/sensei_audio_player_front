import {defineStore} from 'pinia';
import {usePlayerStore} from "@/stores/playerStore.js";
import router from "@/router/index.js";
import {useListenStatsStore} from "@/stores/listenStatsStore.js";
import {useAccess} from "@/stores/protectionStore.js";
import {api} from "@/helpers/api.js";

function matchesQuery(track, query) {
    return [track.title, track.chapterTitle, track.textbookTitle, track.digest]
        .some(text => text?.toLowerCase().includes(query));
}

export const useTrackListStore = defineStore('trackList', {
    state: () => ({
        searchQuery: '',
        library: [],  // textbooks -> chapters -> tracks, as /api/library returns them
        isLoadingPlaylist: false,
    }),
    actions: {
        async fetchLibrary() {
            try {
                this.isLoadingPlaylist = true;
                this.library = await api('/library');

                const listenStatsStore = useListenStatsStore();
                await listenStatsStore.loadForStudent(useAccess().student?.id);

                if (this.playlist.length > 0) {
                    // the player view expects some track to be there
                    const playerStore = usePlayerStore();
                    await playerStore.fetchTrack(this.playlist[0]);
                }
                console.info(`Library: ${this.playlist.length} tracks`);
            } finally {
                this.isLoadingPlaylist = false;
            }
        },

        async selectTrack(track) {
            if (!track?.id) {
                console.warn("Invalid track selected:", track);
                return;
            }

            const playerStore = usePlayerStore();
            await playerStore.selectTrack(track);
            router.push('/player');
        },

        async pickRandom() {
            if (this.playlist.length > 0) {
                const randomIndex = Math.floor(Math.random() * this.playlist.length);
                await this.selectTrack(this.playlist[randomIndex]);
            } else {
                console.warn("Playlist is empty, cannot pick a random track.");
            }
        },

    },
    getters: {
        // All tracks in order, each knowing its textbook and chapter
        playlist() {
            return this.library.flatMap(textbook => textbook.chapters.flatMap(chapter => chapter.tracks.map(track => ({
                ...track,
                textbookTitle: textbook.title,
                chapterTitle: chapter.title,
            }))));
        },

        // The library filtered by the search, with listen counts; empty chapters and textbooks are dropped
        libraryFiltered() {
            const listenStatsStore = useListenStatsStore();
            const query = (this.searchQuery || '').trim().toLowerCase();

            return this.library.map(textbook => ({
                ...textbook,
                chapters: textbook.chapters.map(chapter => ({
                    ...chapter,
                    tracks: chapter.tracks
                        .map(track => ({
                            ...track,
                            textbookTitle: textbook.title,
                            chapterTitle: chapter.title,
                            listenCount: listenStatsStore.getTrackListenCount(track.id),
                        }))
                        .filter(track => !query || matchesQuery(track, query)),
                })).filter(chapter => chapter.tracks.length > 0),
            })).filter(textbook => textbook.chapters.length > 0);
        },

        isAnyTracksMatching() {
            return this.libraryFiltered.length > 0;
        }
    },
})
