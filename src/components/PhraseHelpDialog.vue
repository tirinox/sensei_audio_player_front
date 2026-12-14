<template>
    <v-dialog v-model="open" max-width="640" scrollable>
        <v-card class="rounded-xl">
            <v-card-title class="d-flex align-center">
                <v-icon class="mr-2">{{ kind === 'grammar' ? 'mdi-school-outline' : 'mdi-translate' }}</v-icon>
                {{ kind === 'grammar' ? 'Грамматика' : 'Перевод' }}
                <v-spacer></v-spacer>
                <v-btn icon="mdi-close" variant="text" size="small" @click="open = false"></v-btn>
            </v-card-title>
            <v-card-text>
                <p class="phrase mb-4">{{ phrase }}</p>
                <div v-if="loading" class="d-flex align-center text-medium-emphasis">
                    <v-progress-circular indeterminate size="20" width="2" class="mr-3"></v-progress-circular>
                    {{ kind === 'grammar' ? 'Разбираю фразу…' : 'Перевожу…' }}
                </div>
                <v-alert v-else-if="error" type="warning" variant="tonal" density="compact">
                    {{ error }}
                    <template #append>
                        <v-btn variant="text" size="small" @click="load">Ещё раз</v-btn>
                    </template>
                </v-alert>
                <div v-else-if="kind === 'grammar'" class="answer" v-html="answerHtml"></div>
                <p v-else class="translation">{{ answer }}</p>
            </v-card-text>
        </v-card>
    </v-dialog>
</template>

<script setup>
import {computed, ref, watch} from 'vue';
import {api} from '@/helpers/api.js';
import {markdownToHtml} from '@/helpers/markdown.js';
import {stripFurigana} from '@/helpers/Nihongo.js';

// AI help for one phrase: its translation or grammar, from the server (which keeps the answers for everyone)
const props = defineProps({
    kind: {type: String, required: true},  // 'translation' | 'grammar'
    trackId: {type: Number, default: null},
    segment: {type: Object, default: null},  // {segment_id, text}
});
const open = defineModel({type: Boolean});

// answers of this visit, so reopening the window is instant
const translations = new Map();  // track id -> Promise of {segment_id: text}
const grammar = new Map();  // segment id -> markdown
let lastRequest = 0;  // an answer for a window closed and opened again for another phrase is dropped

const loading = ref(false);
const error = ref('');
const answer = ref('');
const phrase = computed(() => stripFurigana(props.segment?.text || ''));
const answerHtml = computed(() => markdownToHtml(answer.value));

function translationsOf(trackId) {
    if (!translations.has(trackId)) {
        const request = api(`/tracks/${trackId}/translation`)
            .then(rows => Object.fromEntries(rows.map(r => [r.segment_id, r.text])));
        request.catch(() => translations.delete(trackId));  // a failure is not kept: the next try asks again
        translations.set(trackId, request);
    }
    return translations.get(trackId);
}

async function load() {
    const id = props.segment?.segment_id;
    error.value = '';
    answer.value = '';
    if (!id) {
        error.value = 'Обновите трек: у этой фразы нет данных для ИИ.';
        return;
    }
    const request = ++lastRequest;
    loading.value = true;
    try {
        let text;
        if (props.kind === 'grammar') {
            if (!grammar.has(id)) grammar.set(id, (await api(`/segments/${id}/grammar`)).text);
            text = grammar.get(id);
        } else {
            text = (await translationsOf(props.trackId))[id] || '';
        }
        if (request === lastRequest) answer.value = text;
    } catch (e) {
        if (request === lastRequest) {
            error.value = e.status === 502 ? 'ИИ сейчас недоступен, попробуйте позже.' : 'Не удалось получить ответ.';
        }
    } finally {
        if (request === lastRequest) loading.value = false;
    }
}

watch(open, (isOpen) => isOpen && load());
</script>

<style scoped>
.phrase {
    font-size: 1.4em;
    line-height: 1.5;
}

.translation {
    font-size: 1.15em;
    line-height: 1.5;
}

.answer :deep(p), .answer :deep(ul), .answer :deep(ol) {
    margin-bottom: 0.75em;
}

.answer :deep(ul), .answer :deep(ol) {
    padding-left: 1.4em;
}

.answer :deep(h4), .answer :deep(h5), .answer :deep(h6) {
    margin: 0.75em 0 0.35em;
}

.answer {
    line-height: 1.55;
}
</style>
