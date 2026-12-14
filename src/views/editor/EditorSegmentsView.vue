<template>
    <div class="d-flex editor-columns">
        <div class="tree">
            <div class="pa-2 d-flex ga-1 align-center">
                <v-text-field v-model="query" placeholder="Поиск: 会話, かいわ, kaiwa" prepend-inner-icon="mdi-magnify"
                              density="compact" variant="outlined" hide-details clearable :loading="searching"/>
                <v-btn icon="mdi-upload" variant="tonal" color="primary" size="small" title="Загрузить записи"
                       @click="uploadOpen = true"/>
            </div>

            <v-list v-if="query?.trim()" density="compact" class="py-0">
                <template v-for="found in results" :key="found.id">
                    <v-list-item :active="found.id === Number(route.query.track)" @click="openFound(found.id)">
                        <v-list-item-title>{{ found.title }}</v-list-item-title>
                        <v-list-item-subtitle>
                            {{ found.textbook }} / {{ found.chapter }}<template v-if="found.n_matches"> · фраз: {{ found.n_matches }}</template>
                        </v-list-item-subtitle>
                    </v-list-item>
                    <v-list-item v-for="s in found.segments" :key="s.id" class="found-segment"
                                 :active="s.id === Number(route.query.seg)" @click="openFound(found.id, s.id)">
                        <span class="text-caption text-medium-emphasis mr-1">#{{ s.index }}</span>{{ stripFurigana(s.text) }}
                    </v-list-item>
                </template>
                <div v-if="!results.length && !searching" class="pa-4 text-medium-emphasis text-center">Ничего не найдено</div>
            </v-list>

            <v-treeview v-else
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
                    <v-progress-circular v-if="item.status === 'processing'" indeterminate size="14" width="2"
                                         color="primary" title="Обрабатывается"/>
                    <v-icon v-else-if="item.status === 'failed'" icon="mdi-alert-circle" color="error" size="small"
                            title="Обработка не удалась"/>
                    <v-icon v-else-if="item.status === 'draft'" icon="mdi-pencil-outline" color="warning" size="small"
                            title="Черновик: ученики не видят"/>
                    <span v-else-if="item.n_segments !== undefined" class="text-caption text-medium-emphasis">{{ item.n_segments }}</span>
                </template>
            </v-treeview>
        </div>

        <div class="segments-column flex-grow-1">
        <div class="segments pa-4">
            <div v-if="!track" class="text-medium-emphasis mt-8 text-center">Выберите трек слева</div>

            <template v-else>
                <div class="d-flex align-center flex-wrap mb-4 ga-2">
                    <div>
                        <div class="text-caption text-medium-emphasis">{{ track.textbook }} / {{ track.chapter }}</div>
                        <div class="text-h6">{{ track.title }}</div>
                    </div>
                    <v-btn icon="mdi-folder-move-outline" size="small" variant="text" title="Перенести в другую главу"
                           @click="openMove"/>
                    <v-btn icon="mdi-delete-outline" size="small" variant="text" color="error" title="Удалить трек"
                           @click="deleteDialog = true"/>
                    <v-spacer/>
                    <v-menu v-if="track.status !== 'processing'" location="bottom end">
                        <template #activator="{props}">
                            <v-btn v-bind="props" icon="mdi-dots-vertical" size="small" variant="text" title="Ещё"/>
                        </template>
                        <v-list density="compact">
                            <v-list-item v-if="track.status === 'published'" prepend-icon="mdi-eye-off-outline"
                                         title="Снять с публикации" @click="setStatus('draft')"/>
                            <v-list-item prepend-icon="mdi-refresh" title="Обработать заново с нарезки"
                                         :disabled="!track.length" @click="reprocess('split')"/>
                        </v-list>
                    </v-menu>
                </div>

                <v-alert v-if="track.status !== 'published'" class="mb-4" density="compact" variant="tonal"
                         :type="{processing: 'info', failed: 'error', draft: 'warning'}[track.status]">
                    <div class="d-flex align-center ga-2 flex-wrap">
                        <span v-if="track.status === 'processing'">Обработка: {{ STEP_LABELS[track.step] }}…</span>
                        <span v-else-if="track.status === 'failed'">Обработка остановилась на шаге «{{ STEP_LABELS[track.step] }}»</span>
                        <span v-else>Черновик: ученики его не видят. Проверьте фразы и опубликуйте.</span>
                        <v-spacer/>
                        <v-btn v-if="track.status === 'failed'" size="small" variant="flat" color="error"
                               prepend-icon="mdi-refresh" @click="reprocess(track.step)">Повторить</v-btn>
                        <v-btn v-if="track.status === 'draft'" size="small" variant="flat" color="success"
                               prepend-icon="mdi-check" @click="setStatus('published')">Опубликовать</v-btn>
                        <v-btn size="small" variant="text" @click="showLog = !showLog">{{ showLog ? 'Скрыть лог' : 'Лог' }}</v-btn>
                    </div>
                    <v-progress-linear v-if="track.status === 'processing'" indeterminate class="mt-2"/>
                    <pre v-if="showLog || track.status === 'failed'" class="log mt-2">{{ track.log }}</pre>
                </v-alert>

                <template v-for="(segment, i) in track.segments" :key="segment.id">
                    <v-card variant="outlined" class="segment" :id="`seg-${segment.id}`"
                            :class="{playing: playingId === segment.id, target: segment.id === Number(route.query.seg), dirty: dirty(segment)}">
                        <!-- the head: play, number, time on the left; the tools (dim until hover) and save on the right -->
                        <div class="head d-flex align-center ga-2">
                            <v-btn :icon="playingId === segment.id ? 'mdi-stop' : 'mdi-play'" size="small" color="primary"
                                   :variant="playingId === segment.id ? 'flat' : 'tonal'"
                                   :title="playingId === segment.id ? 'Стоп' : 'Слушать фрагмент'" @click="togglePlay(segment)"/>
                            <span class="num">#{{ i + 1 }}</span>
                            <span class="time" title="Начало – конец, длительность"
                                  :class="{moved: segment.draftStart !== segment.start_ms || segment.draftEnd !== segment.end_ms}">
                                {{ formatMs(segment.draftStart) }} – {{ formatMs(segment.draftEnd) }}
                                <span class="len">{{ ((segment.draftEnd - segment.draftStart) / 1000).toFixed(1) }} с</span>
                            </span>
                            <v-spacer/>
                            <div class="tools d-flex align-center ga-1">
                                <v-btn-toggle v-model="segment.mode" mandatory divided variant="outlined" color="primary" class="modes">
                                    <v-btn v-for="(m, key) in MODES" :key="key" :value="key" :title="m.title">{{ m.label }}</v-btn>
                                </v-btn-toggle>
                                <v-btn icon="mdi-code-brackets" size="small" :variant="segment.showRaw ? 'tonal' : 'text'"
                                       :color="segment.showRaw ? 'primary' : undefined"
                                       :title="segment.showRaw ? 'Скрыть разметку' : 'Показать разметку'"
                                       @click="segment.showRaw = !segment.showRaw"/>
                                <v-btn icon="mdi-content-cut" size="small" :variant="segment.cut ? 'tonal' : 'text'"
                                       :color="segment.cut ? 'error' : undefined"
                                       :title="segment.cut ? 'Разрезать по красной линии' : 'Разрезать: отметить паузу'"
                                       @click="split(segment, i)"/>
                                <v-menu location="bottom end">
                                    <template #activator="{props}">
                                        <v-btn v-bind="props" icon="mdi-dots-vertical" size="small" variant="text" title="Ещё"/>
                                    </template>
                                    <v-list density="compact">
                                        <v-list-item prepend-icon="mdi-delete-outline" base-color="error" title="Удалить сегмент…"
                                                     @click="deleteSegment(segment, i)"/>
                                    </v-list>
                                </v-menu>
                            </div>
                            <!-- a fixed slot: the tools do not jump when save appears -->
                            <div class="save-slot d-flex justify-end ga-1">
                                <template v-if="dirty(segment)">
                                    <v-btn icon="mdi-undo" size="small" variant="text" title="Отменить правки"
                                           @click="resetDraft(segment)"/>
                                    <v-btn color="primary" variant="flat" prepend-icon="mdi-content-save" class="text-none"
                                           title="Сохранить (⌘/Ctrl+Enter)" :loading="segment.saving" @click="save(segment)">
                                        Сохранить
                                    </v-btn>
                                </template>
                            </div>
                        </div>

                        <SegmentWaveform :peaks="peaks" class="wave"
                                         v-model:start="segment.draftStart" v-model:end="segment.draftEnd"
                                         :view-start="Math.max(0, segment.start_ms - pad(segment))"
                                         :view-end="segment.end_ms + pad(segment)"
                                         :min="track.segments[i - 1]?.draftEnd ?? 0"
                                         :max="track.segments[i + 1]?.draftStart ?? trackEndMs"
                                         :playhead="playingId === segment.id ? playhead : null"
                                         :cut="segment.cut" @cut="ms => segment.cut = pickCut(peaks, segment.start_ms, segment.end_ms, ms)"/>

                        <div v-if="segment.cut" class="cut-hint d-flex align-center ga-2">
                            <v-icon icon="mdi-content-cut" size="small" color="error"/>
                            <span>
                                Разрез на {{ formatMs(segment.cut.at) }}. Клик по волне — переставить,
                                клик в тексте — где делить текст.
                            </span>
                            <v-spacer/>
                            <v-btn size="small" variant="text" class="text-none" @click="segment.cut = null">Отмена</v-btn>
                            <v-btn size="small" color="error" variant="flat" class="text-none" @click="split(segment, i)">Разрезать</v-btn>
                        </div>

                        <FuriganaText v-if="segment.mode === 'full'" v-model="segment.draft"
                                      class="preview" @caret="c => segment.caret = c"/>
                        <div v-else class="preview" v-html="render(segment.draft, segment.mode)"></div>

                        <div v-if="segment.showRaw" class="raw">
                            <v-textarea v-model="segment.draft" rows="1" auto-grow density="compact" hide-details
                                        variant="outlined" class="jp" label="Разметка"
                                        @keydown.meta.enter="save(segment)" @keydown.ctrl.enter="save(segment)"
                                        @click="rememberCaret(segment, $event)" @keyup="rememberCaret(segment, $event)"/>
                            <div class="d-flex text-caption text-medium-emphasis mt-1 ga-4">
                                <span v-if="segment.raw_text && segment.raw_text !== stripFurigana(segment.draft)"
                                      title="Исходная расшифровка">Расшифровка: {{ segment.raw_text }}</span>
                                <v-spacer/>
                                <span class="text-no-wrap">⌘/Ctrl+Enter — сохранить</span>
                            </div>
                        </div>
                    </v-card>

                    <div v-if="i < track.segments.length - 1" class="merge-gap">
                        <v-btn icon="mdi-link-variant" size="x-small" variant="tonal"
                               :title="`Склеить #${i + 1} и #${i + 2}`" @click="mergeNext(segment, i)"/>
                    </div>
                </template>
            </template>
        </div>

        </div>

        <v-dialog v-model="moveDialog" max-width="520">
            <v-card title="Перенести трек">
                <v-card-text>
                    <div class="mb-3 text-medium-emphasis">Сейчас: {{ track?.textbook }} / {{ track?.chapter }}</div>
                    <v-autocomplete v-model="moveTo" :items="chapterItems" label="Куда: учебник / глава" autofocus/>
                </v-card-text>
                <v-card-actions>
                    <v-spacer/>
                    <v-btn @click="moveDialog = false">Отмена</v-btn>
                    <v-btn color="primary" :disabled="!moveTo || moveTo === track?.chapter_id" @click="moveTrack">Перенести</v-btn>
                </v-card-actions>
            </v-card>
        </v-dialog>

        <v-dialog v-model="deleteDialog" max-width="520">
            <v-card v-if="track" title="Удалить трек?">
                <v-card-text>
                    «{{ track.title }}» ({{ track.textbook }} / {{ track.chapter }}), сегментов: {{ track.segments.length }}.
                    Трек пропадёт у учеников и из редактора, вернуть его можно будет только вручную.
                </v-card-text>
                <v-card-actions>
                    <v-spacer/>
                    <v-btn @click="deleteDialog = false">Отмена</v-btn>
                    <v-btn color="error" variant="flat" @click="deleteTrack">Удалить</v-btn>
                </v-card-actions>
            </v-card>
        </v-dialog>

        <UploadDialog v-model="uploadOpen" :textbooks="textbooks" :chapter="track?.chapter_id ?? null"
                      @uploaded="onUploaded"/>

        <v-snackbar v-model="snackbar" :color="snackbarColor" timeout="3000">{{ snackbarText }}</v-snackbar>
    </div>
</template>

<script setup>
import {computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch} from 'vue';
import {useRoute, useRouter} from 'vue-router';
import {api} from '@/helpers/api.js';
import {extractFurigana, parenthesesToRuby, stripFurigana} from '@/helpers/Nihongo.js';
import SegmentWaveform from '@/components/SegmentWaveform.vue';
import FuriganaText from '@/components/FuriganaText.vue';
import UploadDialog from '@/components/UploadDialog.vue';
import {computePeaks, pickCut, splitText} from '@/helpers/waveform.js';

const route = useRoute();
const router = useRouter();

const tree = ref([]);
const opened = ref([]);
const track = ref(null);
// How each segment's text is shown; picked per segment in its head
const MODES = {
    full: {label: '字＋あ', title: 'Фуригана (клик по чтению — изменить)'},
    hiragana: {label: 'かな', title: 'Только хирагана'},
    kanji: {label: '漢字', title: 'Без чтений'},
};

const activated = computed(() => route.query.track ? [Number(route.query.track)] : []);

const snackbar = ref(false);
const snackbarText = ref('');
const snackbarColor = ref('success');

function notify(text, color = 'success') {
    snackbarText.value = text;
    snackbarColor.value = color;
    snackbar.value = true;
}

const textbooks = ref([]);
const chapterItems = computed(() => textbooks.value.flatMap(book =>
    book.chapters.map(chapter => ({value: chapter.id, title: `${book.title} / ${chapter.title}`}))));

onMounted(loadTree);

async function loadTree() {
    textbooks.value = await api('/editor/tree');
    const trackId = Number(route.query.track);
    // tracks keep their numeric id as the key; textbooks and chapters get prefixed keys so they never clash
    tree.value = textbooks.value.map(book => ({
        key: `b${book.id}`, title: book.title,
        children: book.chapters.map(chapter => ({
            key: `c${chapter.id}`, title: chapter.title,
            children: chapter.tracks.map(t => ({key: t.id, title: t.title, n_segments: t.n_segments, status: t.status})),
        })),
    }));
    // on reload, unfold the tree down to the open track
    const book = textbooks.value.find(b => b.chapters.some(c => c.tracks.some(t => t.id === trackId)));
    const chapter = book?.chapters.find(c => c.tracks.some(t => t.id === trackId));
    if (chapter) {
        opened.value = [...new Set([...opened.value, `b${book.id}`, `c${chapter.id}`])];
    }
}

// Search by title and phrases on the server: kanji, kana or romaji
const query = ref('');
const results = ref([]);
const searching = ref(false);
let searchTimer = null;

watch(query, q => {
    clearTimeout(searchTimer);
    if (!q?.trim()) {
        results.value = [];
        return;
    }
    searchTimer = setTimeout(async () => {
        searching.value = true;
        try {
            const found = await api(`/editor/search?q=${encodeURIComponent(q.trim())}`);
            if (q === query.value) {  // an older answer must not replace a newer one
                results.value = found;
            }
        } catch (e) {
            notify(`Поиск не удался: ${e.message}`, 'error');
        } finally {
            searching.value = false;
        }
    }, 250);
});

function openFound(trackId, segmentId) {
    router.replace({query: segmentId ? {track: trackId, seg: segmentId} : {track: trackId}});
}

// a phrase found by the search: scroll to it once its track is shown
watch(() => [route.query.seg, track.value?.id], async ([seg]) => {
    await nextTick();
    // after the auto-grow textareas settle: they change the heights right after the render
    setTimeout(() => document.getElementById(`seg-${seg}`)?.scrollIntoView({block: 'center'}), 150);
});

function selectTrack(keys) {
    const id = keys.find(key => typeof key === 'number');
    if (id && id !== Number(route.query.track)) {
        router.replace({query: {track: id}});
    }
}

function resetDraft(s) {
    s.cut = null;
    s.caret = null;
    s.draft = s.text;
    s.draftStart = s.start_ms;
    s.draftEnd = s.end_ms;
}

const dirty = s => s.draft !== s.text || s.draftStart !== s.start_ms || s.draftEnd !== s.end_ms;

function withDrafts(data) {
    data.segments.forEach(s => {
        resetDraft(s);
        s.mode = 'full';
        s.showRaw = false;
    });
    return data;
}

// a new version of the track from the server; unsaved edits of the segments still there are kept
function applyTrack(updated) {
    const old = Object.fromEntries(track.value.segments.map(s => [s.id, s]));
    withDrafts(updated).segments.forEach(s => {
        const was = old[s.id];
        if (was) {
            Object.assign(s, {mode: was.mode, showRaw: was.showRaw});
        }
        if (was && dirty(was)) {
            Object.assign(s, {draft: was.draft, draftStart: was.draftStart, draftEnd: was.draftEnd});
        }
    });
    track.value = updated;
    updateTreeCount(updated.id, updated.segments.length);
}

const trackEndMs = computed(() => track.value?.length ? track.value.length * 1000 : peaksEndMs.value);
// the waveform shows the saved segment and some of its surroundings
const pad = s => Math.max(600, (s.end_ms - s.start_ms) * 0.25);

function render(text, mode) {
    switch (mode) {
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
    if (!dirty(segment)) {
        return;
    }
    segment.saving = true;
    try {
        const body = {text: segment.draft, start_ms: segment.draftStart, end_ms: segment.draftEnd};
        const saved = await api(`/editor/segments/${segment.id}`, {method: 'PATCH', body});
        Object.assign(segment, {text: saved.text, start_ms: saved.start_ms, end_ms: saved.end_ms});
        resetDraft(segment);
        notify('Сохранено');
    } catch (e) {
        notify(e.status === 400 ? 'Сегмент заходит на соседний: сначала сохраните соседа' : `Не сохранилось: ${e.message}`, 'error');
    } finally {
        segment.saving = false;
    }
}

async function mergeNext(segment, i) {
    const next = track.value.segments[i + 1];
    if ([segment, next].some(dirty)) {
        notify('Сначала сохраните или отмените правки в этих сегментах', 'warning');
        return;
    }
    if (!confirm(`Склеить #${i + 1} и #${i + 2}?\n\n${stripFurigana(segment.text)}\n+\n${stripFurigana(next.text)}`)) {
        return;
    }
    try {
        applyTrack(await api(`/editor/segments/${segment.id}/merge-next`, {method: 'POST'}));
        notify('Склеено');
    } catch (e) {
        notify(`Не склеилось: ${e.message}`, 'error');
    }
}

function rememberCaret(segment, event) {
    segment.caret = event.target.selectionStart ?? null;
}

async function split(segment, i) {
    if (dirty(segment)) {
        notify('Сначала сохраните или отмените правки в этом сегменте', 'warning');
        return;
    }
    if (!segment.cut) {
        segment.cut = pickCut(peaks.value, segment.start_ms, segment.end_ms);  // the card shows what to do next
        return;
    }
    const {at, resume} = segment.cut;
    const [first, second] = splitText(segment.text, segment.caret, (at - segment.start_ms) / (segment.end_ms - segment.start_ms));
    if (!confirm(`Разрезать #${i + 1} на ${formatMs(at)}?\n\n1) ${stripFurigana(first) || '(пусто)'}\n2) ${stripFurigana(second) || '(пусто)'}\n\nТекст делится по месту последнего клика в тексте.`)) {
        return;
    }
    try {
        stop();
        applyTrack(await api(`/editor/segments/${segment.id}/split`, {
            method: 'POST', body: {at_ms: at, resume_ms: resume, text_first: first, text_second: second},
        }));
        notify('Разрезано');
    } catch (e) {
        notify(`Не разрезалось: ${e.message}`, 'error');
    }
}

async function deleteSegment(segment, i) {
    if (!confirm(`Удалить сегмент #${i + 1}?\n\n${stripFurigana(segment.text)}`)) {
        return;
    }
    try {
        stop();
        applyTrack(await api(`/editor/segments/${segment.id}`, {method: 'DELETE'}));
        notify('Сегмент удалён');
    } catch (e) {
        notify(`Не удалилось: ${e.message}`, 'error');
    }
}

const moveDialog = ref(false);
const moveTo = ref(null);
const deleteDialog = ref(false);

function openMove() {
    moveTo.value = null;
    moveDialog.value = true;
}

async function moveTrack() {
    try {
        const moved = await api(`/editor/tracks/${track.value.id}`, {method: 'PATCH', body: {chapter_id: moveTo.value}});
        Object.assign(track.value, {textbook: moved.textbook, chapter: moved.chapter, chapter_id: moved.chapter_id});
        moveDialog.value = false;
        await loadTree();
        notify(`Перенесено в ${moved.textbook} / ${moved.chapter}`);
    } catch (e) {
        notify(`Не перенеслось: ${e.message}`, 'error');
    }
}

async function deleteTrack() {
    try {
        stop();
        await api(`/editor/tracks/${track.value.id}`, {method: 'DELETE'});
        deleteDialog.value = false;
        notify(`Трек «${track.value.title}» удалён`);
        await router.replace({query: {}});
        await loadTree();
    } catch (e) {
        notify(`Не удалилось: ${e.message}`, 'error');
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
const playhead = ref(null);
let stopAt = 0;

function tick() {
    if (!playingId.value) {
        return;
    }
    playhead.value = audio.currentTime * 1000;
    if (playhead.value >= stopAt) {
        stop();
    } else {
        requestAnimationFrame(tick);
    }
}

function stop() {
    audio.pause();
    playingId.value = null;
    playhead.value = null;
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
    audio.currentTime = segment.draftStart / 1000;
    stopAt = segment.draftEnd;
    playingId.value = segment.id;
    try {
        await audio.play();
        requestAnimationFrame(tick);
    } catch (e) {
        playingId.value = null;
        notify(`Аудио не играет: ${e.message}`, 'error');
    }
}

// after the audio setup: the immediate watch calls stop()
// The waveform of the whole track: the max amplitude per 10 ms, decoded in the browser
const peaks = shallowRef(null);
const peaksEndMs = computed(() => peaks.value ? peaks.value.length * 10 : Infinity);

async function loadPeaks(url) {
    peaks.value = null;
    const result = await computePeaks(await fetch(url).then(r => r.arrayBuffer()));
    if (track.value?.audio_url === url) {
        peaks.value = result;
    }
}

async function openTrack(id) {
    stop();
    track.value = id ? withDrafts(await api(`/editor/tracks/${id}`)) : null;
    if (track.value?.length) {  // has audio: converted
        loadPeaks(track.value.audio_url).catch(e => notify(`Нет вейвформы: ${e.message}`, 'warning'));
    }
}

watch(() => route.query.track, openTrack, {immediate: true});

// Processing: its progress comes by polling
const STEP_LABELS = {convert: 'конвертация', split: 'нарезка', transcribe: 'распознавание', correct: 'коррекция', furigana: 'фуригана'};
const showLog = ref(false);
const uploadOpen = ref(false);
let ticks = 0;

const poll = setInterval(async () => {
    ticks++;
    if (track.value?.status === 'processing') {
        const fresh = await api(`/editor/tracks/${track.value.id}`).catch(() => null);
        if (fresh && fresh.status !== 'processing') {
            await openTrack(fresh.id);  // done (or failed): the segments are new
            await loadTree();
        } else if (fresh) {
            Object.assign(track.value, {step: fresh.step, log: fresh.log, length: fresh.length});
        }
    } else if (ticks % 3 === 0 && tree.value.some(b => b.children.some(c => c.children.some(t => t.status === 'processing')))) {
        await loadTree();  // other tracks in processing
    }
}, 2000);

async function onUploaded(created) {
    await loadTree();
    await router.replace({query: {track: created[0].id}});
    notify(`Загружено: ${created.length}. Обработка идёт на сервере`);
}

async function setStatus(status) {
    try {
        const updated = await api(`/editor/tracks/${track.value.id}`, {method: 'PATCH', body: {status}});
        track.value.status = updated.status;
        await loadTree();
        notify(status === 'published' ? 'Опубликовано: ученики видят трек' : 'Снято с публикации');
    } catch (e) {
        notify(`Не получилось: ${e.message}`, 'error');
    }
}

async function reprocess(step) {
    if (step === 'split' && !confirm('Нарезать трек заново? Все фразы и правки в них будут заменены новой обработкой.')) {
        return;
    }
    try {
        stop();
        const updated = await api(`/editor/tracks/${track.value.id}/process`, {method: 'POST', body: {step}});
        Object.assign(track.value, {status: updated.status, step: updated.step, log: updated.log});
        await loadTree();
    } catch (e) {
        notify(`Не запустилось: ${e.message}`, 'error');
    }
}

onUnmounted(() => {
    stop();
    clearInterval(poll);
});
</script>

<style scoped>
.log {
    white-space: pre-wrap;
    font-size: 0.75em;
    max-height: 240px;
    overflow-y: auto;
}

/* the tree and the segments scroll each on its own */
.editor-columns {
    height: 100%;
}

.tree {
    width: 320px;
    flex-shrink: 0;
    overflow-y: auto;
    border-right: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.segments-column {
    overflow-y: auto;
}

.segments {
    max-width: 900px;
}

.found-segment {
    padding-left: 28px !important;
    font-size: 0.9em;
}

/* Segment card: head, waveform, text (the main thing), markup on demand */
.segment {
    padding: 8px 12px 10px;
    border-radius: 10px;
    transition: border-color 0.15s, box-shadow 0.15s, background-color 0.15s;
}

.segment:hover {
    border-color: rgba(var(--v-theme-on-surface), 0.32);
}

.segment.playing {
    border-color: rgb(var(--v-theme-primary));
    background: rgba(var(--v-theme-primary), 0.03);
}

.segment.target {
    box-shadow: 0 0 0 2px rgb(var(--v-theme-warning));
}

/* unsaved edits: an amber bar on the left */
.segment.dirty {
    box-shadow: inset 3px 0 0 rgb(var(--v-theme-warning));
}

.segment.target.dirty {
    box-shadow: 0 0 0 2px rgb(var(--v-theme-warning)), inset 3px 0 0 rgb(var(--v-theme-warning));
}

.head {
    min-height: 36px;
}

.num {
    font-weight: 600;
    color: rgba(var(--v-theme-on-surface), 0.7);
}

.time {
    font-size: 0.8rem;
    font-variant-numeric: tabular-nums;
    color: rgba(var(--v-theme-on-surface), 0.55);
}

.time.moved {
    color: rgb(var(--v-theme-warning));
}

.len {
    margin-left: 6px;
    opacity: 0.75;
}

/* the secondary tools stay quiet until the card is hovered or focused */
.tools {
    opacity: 0.4;
    transition: opacity 0.15s;
}

.segment:hover .tools, .segment:focus-within .tools, .segment.dirty .tools {
    opacity: 1;
}

.modes {
    height: 28px;
}

.modes .v-btn {
    min-width: 0;
    padding: 0 8px;
    font-size: 0.8rem;
    letter-spacing: 0;
}

.save-slot {
    min-width: 184px;
}

.wave {
    margin: 4px 0 2px;
}

.cut-hint {
    font-size: 0.8rem;
    padding: 4px 4px 4px 8px;
    margin-bottom: 2px;
    border-radius: 6px;
    background: rgba(229, 57, 53, 0.07);
}

.preview {
    font-size: 1.6em;
    line-height: 2.1;
    min-height: 2.1em;
    padding: 0 2px;
}

.raw {
    margin-top: 6px;
    padding-top: 8px;
    border-top: 1px dashed rgba(var(--v-border-color), var(--v-border-opacity));
}

/* between cards: a quiet link to merge the neighbours */
.merge-gap {
    position: relative;
    height: 28px;
    display: flex;
    justify-content: center;
    align-items: center;
}

.merge-gap::before {
    content: '';
    position: absolute;
    left: 15%;
    right: 15%;
    top: 50%;
    border-top: 1px dashed transparent;
    transition: border-color 0.15s;
}

.merge-gap:hover::before {
    border-color: rgba(var(--v-theme-primary), 0.5);
}

.merge-gap .v-btn {
    opacity: 0.35;
    transition: opacity 0.15s;
}

.merge-gap:hover .v-btn, .merge-gap .v-btn:focus-visible {
    opacity: 1;
}

.preview :deep(rt) {
    opacity: 0.6;
}

.jp :deep(textarea) {
    font-size: 0.95em;
}
</style>
