import {defineStore} from 'pinia';
import {usePlayerStore} from "@/stores/playerStore.js";
import router from "@/router/index.js";
import {useListenStatsStore} from "@/stores/listenStatsStore.js";
import {useAccess} from "@/stores/protectionStore.js";
import {api} from "@/helpers/api.js";

const TAB_KEY = 'libraryTab';
export const FAVORITES_TAB = 'favorites';
let searchTimer = null;

function matchesQuery(track, query) {
    return [track.title, track.chapterTitle, track.textbookTitle, track.digest]
        .some(text => text?.toLowerCase().includes(query));
}

export const useTrackListStore = defineStore('trackList', {
    state: () => ({
        searchQuery: '',
        found: {query: '', tracks: {}},  // the server's search: track id -> {segments: [{index, text}], n_matches}
        isSearching: false,
        library: [],  // textbooks -> chapters -> tracks, as /api/library returns them
        isLoadingPlaylist: false,
        tab: localStorage.getItem(TAB_KEY) || '',  // FAVORITES_TAB or a textbook id
        openChapters: [],  // chapter ids expanded in the list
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

        async selectTrack(track, phraseIndex = 1) {
            if (!track?.id) {
                console.warn("Invalid track selected:", track);
                return;
            }

            const playerStore = usePlayerStore();
            await playerStore.selectTrack(track, phraseIndex);
            router.push('/player');
        },

        // Titles and phrases on the server: kanji, kana or romaji ("kaiwa" finds 会話)
        search() {
            clearTimeout(searchTimer);
            const query = this.query;
            if (!query) {
                this.isSearching = false;
                return;
            }
            searchTimer = setTimeout(async () => {
                this.isSearching = true;
                try {
                    const tracks = await api(`/search?q=${encodeURIComponent(query)}`);
                    if (query === this.query) {  // an older answer must not replace a newer one
                        this.found = {query, tracks: Object.fromEntries(tracks.map(t => [t.id, t]))};
                    }
                } catch (error) {
                    console.error('Search failed:', error);
                } finally {
                    if (query === this.query) this.isSearching = false;
                }
            }, 250);
        },

        setTab(tab) {
            this.tab = String(tab);
            localStorage.setItem(TAB_KEY, this.tab);
        },

        // Optimistic: the star flips at once and flips back if the server refuses
        async toggleFavorite(trackId) {
            const track = this.library.flatMap(t => t.chapters.flatMap(c => c.tracks)).find(t => t.id === trackId);
            if (!track) return;
            track.favorite = !track.favorite;
            try {
                await api(`/favorites/${trackId}`, {method: track.favorite ? 'PUT' : 'DELETE'});
            } catch (error) {
                track.favorite = !track.favorite;
                console.error('Favorite not saved:', error);
            }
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

        // The library with listen counts, each track knowing its textbook and chapter
        libraryDecorated() {
            const listenStatsStore = useListenStatsStore();
            return this.library.map(textbook => ({
                ...textbook,
                chapters: textbook.chapters.map(chapter => ({
                    ...chapter,
                    tracks: chapter.tracks.map(track => ({
                        ...track,
                        textbookTitle: textbook.title,
                        chapterTitle: chapter.title,
                        listenCount: listenStatsStore.getTrackListenCount(track.id),
                    })),
                })),
            }));
        },

        query() {
            return (this.searchQuery || '').trim().toLowerCase();
        },

        // The library filtered by the search (the server's answer plus a plain match of titles here, so
        // chapter names count too); found phrases go with their track; empty chapters and textbooks are dropped
        libraryFiltered() {
            const found = this.found.query === this.query ? this.found.tracks : {};
            return this.libraryDecorated.map(textbook => ({
                ...textbook,
                chapters: textbook.chapters.map(chapter => ({
                    ...chapter,
                    tracks: chapter.tracks
                        .filter(track => !this.query || found[track.id] || matchesQuery(track, this.query))
                        .map(track => ({...track, found: found[track.id]})),
                })).filter(chapter => chapter.tracks.length > 0),
            })).filter(textbook => textbook.chapters.length > 0);
        },

        favorites() {
            return this.libraryDecorated.flatMap(t => t.chapters.flatMap(c => c.tracks)).filter(t => t.favorite);
        },

        isFavorite() {
            return (trackId) => this.playlist.some(t => t.id === trackId && t.favorite);
        },

        // The saved tab if it still exists, else the first textbook
        currentTab() {
            const tabs = [FAVORITES_TAB, ...this.library.map(t => String(t.id))];
            return tabs.includes(this.tab) ? this.tab : String(this.library[0]?.id ?? FAVORITES_TAB);
        },

        currentTextbook() {
            return this.libraryDecorated.find(t => String(t.id) === this.currentTab);
        },

        isAnyTracksMatching() {
            return this.libraryFiltered.length > 0;
        }
    },
})
