<template>
    <div class="d-flex fill-height">
        <div class="tree">
            <v-treeview
                :items="tree"
                item-value="key"
                item-title="title"
                activatable
                active-strategy="single-leaf"
                open-on-click
                density="compact"
                :activated="activated"
                v-model:opened="opened"
                @update:activated="selectTrack"
            >
                <template #append="{item}">
                    <span v-if="item.n_segments !== undefined" class="text-caption text-medium-emphasis">{{ item.n_segments }}</span>
                </template>
            </v-treeview>
        </div>

        <div class="segments flex-grow-1 pa-4">
            <div v-if="!track" class="text-medium-emphasis mt-8 text-center">Выберите трек слева</div>

            <template v-else>
                <div class="d-flex align-center flex-wrap mb-4 ga-2">
                    <div>
                        <div class="text-caption text-medium-emphasis">{{ track.textbook }} / {{ track.chapter }}</div>
                        <div class="text-h6">{{ track.title }}</div>
                    </div>
                    <v-spacer/>
                    <v-btn-toggle v-model="mode" mandatory density="compact" variant="outlined" divided>
                        <v-btn value="full" title="Фуригана">字＋あ</v-btn>
                        <v-btn value="hiragana" title="Только хирагана">かな</v-btn>
                        <v-btn value="kanji" title="Без чтений">漢字</v-btn>
                    </v-btn-toggle>
                </div>

                <template v-for="(segment, i) in track.segments" :key="segment.id">
                    <v-card variant="outlined" class="segment" :class="{playing: playingId === segment.id}">
                        <div class="d-flex align-start pa-2 ga-2">
                            <div class="side">
                                <div class="text-caption text-medium-emphasis">#{{ i + 1 }}</div>
                                <v-btn :icon="playingId === segment.id ? 'mdi-stop' : 'mdi-play'" size="small" variant="tonal"
                                       @click="togglePlay(segment)"/>
                                <div class="text-caption text-medium-emphasis mt-1">
                                    {{ formatMs(segment.start_ms) }}<br>{{ formatMs(segment.end_ms) }}
                                </div>
                            </div>
                            <div class="flex-grow-1">
                                <div class="preview mb-1" v-html="render(segment.draft)"></div>
                                <v-textarea v-model="segment.draft" rows="1" auto-grow density="compact" hide-details
                                            variant="outlined" class="jp" @keydown.meta.enter="save(segment)"
                                            @keydown.ctrl.enter="save(segment)"/>
                                <div v-if="segment.raw_text && segment.raw_text !== stripFurigana(segment.draft)"
                                     class="text-caption text-medium-emphasis mt-1" title="Исходная расшифровка">
                                    raw: {{ segment.raw_text }}
                                </div>
                            </div>
                            <v-btn icon="mdi-content-save" size="small" color="primary" title="Сохранить (⌘/Ctrl+Enter)"
                                   :disabled="segment.draft === segment.text" :loading="segment.saving" @click="save(segment)"/>
                        </div>
                    </v-card>

                    <div v-if="i < track.segments.length - 1" class="text-center">
                        <v-btn size="x-small" variant="text" prepend-icon="mdi-link-variant" @click="mergeNext(segment, i)">
                            склеить #{{ i + 1 }} и #{{ i + 2 }}
                        </v-btn>
                    </div>
                </template>
            </template>
        </div>

        <v-snackbar v-model="snackbar" :color="snackbarColor" timeout="3000">{{ snackbarText }}</v-snackbar>
    </div>
</template>

<script setup>
import {computed, onMounted, onUnmounted, ref, watch} from 'vue';
import {useRoute, useRouter} from 'vue-router';
import {api} from '@/helpers/api.js';
import {extractFurigana, parenthesesToRuby, stripFurigana} from '@/helpers/Nihongo.js';

const route = useRoute();
const router = useRouter();

const tree = ref([]);
const opened = ref([]);
const track = ref(null);
const mode = ref(localStorage.getItem('editorTextMode') || 'full');
watch(mode, value => localStorage.setItem('editorTextMode', value));

const activated = computed(() => route.query.track ? [Number(route.query.track)] : []);

const snackbar = ref(false);
const snackbarText = ref('');
const snackbarColor = ref('success');

function notify(text, color = 'success') {
    snackbarText.value = text;
    snackbarColor.value = color;
    snackbar.value = true;
}

onMounted(async () => {
    const textbooks = await api('/editor/tree');
    // tracks keep their numeric id as the key; textbooks and chapters get prefixed keys so they never clash
    tree.value = textbooks.map(book => ({
        key: `b${book.id}`, title: book.title,
        children: book.chapters.map(chapter => ({
            key: `c${chapter.id}`, title: chapter.title,
            children: chapter.tracks.map(t => ({key: t.id, title: t.title, n_segments: t.n_segments})),
        })),
    }));
    // on reload, unfold the tree down to the open track
    const book = textbooks.find(b => b.chapters.some(c => c.tracks.some(t => t.id === Number(route.query.track))));
    const chapter = book?.chapters.find(c => c.tracks.some(t => t.id === Number(route.query.track)));
    opened.value = chapter ? [`b${book.id}`, `c${chapter.id}`] : [];
});

function selectTrack(keys) {
    const id = keys.find(key => typeof key === 'number');
    if (id && id !== Number(route.query.track)) {
        router.replace({query: {track: id}});
    }
}

function withDrafts(data) {
    data.segments.forEach(s => s.draft = s.text);
    return data;
}

function render(text) {
    switch (mode.value) {
        case 'hiragana':
            return extractFurigana(text);
        case 'kanji':
            return stripFurigana(text);
        default:
            return parenthesesToRuby(text);
    }
}

function formatMs(ms) {
    const s = ms / 1000;
    return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
}

async function save(segment) {
    if (segment.draft === segment.text) {
        return;
    }
    segment.saving = true;
    try {
        const saved = await api(`/editor/segments/${segment.id}`, {method: 'PATCH', body: {text: segment.draft}});
        segment.text = segment.draft = saved.text;
        notify('Сохранено');
    } catch (e) {
        notify(`Не сохранилось: ${e.message}`, 'error');
    } finally {
        segment.saving = false;
    }
}

async function mergeNext(segment, i) {
    const next = track.value.segments[i + 1];
    if ([segment, next].some(s => s.draft !== s.text)) {
        notify('Сначала сохраните или отмените правки в этих сегментах', 'warning');
        return;
    }
    if (!confirm(`Склеить #${i + 1} и #${i + 2}?\n\n${stripFurigana(segment.text)}\n+\n${stripFurigana(next.text)}`)) {
        return;
    }
    try {
        const updated = withDrafts(await api(`/editor/segments/${segment.id}/merge-next`, {method: 'POST'}));
        // keep unsaved edits of the other segments
        const drafts = Object.fromEntries(track.value.segments.filter(s => s.draft !== s.text).map(s => [s.id, s.draft]));
        updated.segments.forEach(s => s.draft = drafts[s.id] ?? s.text);
        track.value = updated;
        updateTreeCount(updated.id, updated.segments.length);
        notify('Склеено');
    } catch (e) {
        notify(`Не склеилось: ${e.message}`, 'error');
    }
}

function updateTreeCount(trackId, count) {
    for (const book of tree.value) {
        for (const chapter of book.children) {
            const leaf = chapter.children.find(t => t.key === trackId);
            if (leaf) {
                leaf.n_segments = count;
            }
        }
    }
}

// Playing one segment: seek to its start, stop at its end
const audio = new Audio();
const playingId = ref(null);
let stopAt = 0;

audio.addEventListener('timeupdate', () => {
    // ponytail: timeupdate fires ~4 times a second, so it may overrun the end by up to ~250 ms
    if (playingId.value && audio.currentTime * 1000 >= stopAt) {
        stop();
    }
});

function stop() {
    audio.pause();
    playingId.value = null;
}

async function togglePlay(segment) {
    if (playingId.value === segment.id) {
        stop();
        return;
    }
    const url = new URL(track.value.audio_url, location.origin).href;
    if (audio.src !== url) {
        audio.src = url;
    }
    audio.currentTime = segment.start_ms / 1000;
    stopAt = segment.end_ms;
    playingId.value = segment.id;
    await audio.play().catch(e => {
        playingId.value = null;
        notify(`Аудио не играет: ${e.message}`, 'error');
    });
}

// after the audio setup: the immediate watch calls stop()
watch(() => route.query.track, async id => {
    stop();
    track.value = id ? withDrafts(await api(`/editor/tracks/${id}`)) : null;
}, {immediate: true});

onUnmounted(stop);
</script>

<style scoped>
.tree {
    width: 320px;
    flex-shrink: 0;
    overflow-y: auto;
    border-right: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
    height: calc(100vh - 48px);
    position: sticky;
    top: 48px;
}

.segments {
    max-width: 900px;
}

.segment.playing {
    border-color: rgb(var(--v-theme-primary));
}

.side {
    width: 56px;
    text-align: center;
    flex-shrink: 0;
}

.preview {
    font-size: 1.4em;
    line-height: 2;
    min-height: 2em;
}

.preview :deep(rt) {
    opacity: 0.6;
}

.jp :deep(textarea) {
    font-size: 0.95em;
}
</style>
