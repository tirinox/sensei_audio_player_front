<template>
    <v-dialog v-model="open" max-width="640" :persistent="busy">
        <v-card title="Загрузить записи">
            <v-card-text>
                <template v-if="!newChapter">
                    <v-autocomplete v-model="chapterId" :items="chapterItems" label="Учебник / глава"
                                    :disabled="busy" hide-details class="mb-1"/>
                    <v-btn variant="text" size="small" prepend-icon="mdi-plus" class="mb-4" :disabled="busy"
                           @click="newChapter = true">Новая глава</v-btn>
                </template>
                <div v-else class="d-flex ga-2 align-start mb-4">
                    <v-select v-model="textbookId" :items="textbooks" item-title="title" item-value="id" label="Учебник"
                              :disabled="busy" hide-details/>
                    <v-text-field v-model="chapterTitle" label="Новая глава" :disabled="busy" hide-details autofocus/>
                    <v-btn icon="mdi-close" variant="text" title="Выбрать существующую главу" :disabled="busy"
                           @click="newChapter = false"/>
                </div>

                <v-file-input v-if="!files.length" label="Файлы MP3" accept="audio/*" multiple show-size
                              prepend-icon="mdi-music-note" @update:model-value="pick"/>

                <div v-for="item in files" :key="item.key" class="mb-3">
                    <v-text-field v-model="item.title" :label="item.file.name" density="compact" hide-details
                                  :disabled="busy"/>
                    <v-progress-linear :model-value="item.sent / item.file.size * 100"
                                       :color="item.error ? 'error' : item.done ? 'success' : 'primary'" height="4"/>
                    <div v-if="item.error" class="text-caption text-error">{{ item.error }}</div>
                </div>
                <div v-if="files.length" class="text-caption text-medium-emphasis">
                    После загрузки записи обрабатываются на сервере (нарезка, распознавание, фуригана) и становятся
                    черновиками: ученики увидят их после публикации.
                </div>
            </v-card-text>
            <v-card-actions>
                <v-btn v-if="files.length && !busy" variant="text" @click="files = []">Другие файлы</v-btn>
                <v-spacer/>
                <v-btn :disabled="busy" @click="open = false">Отмена</v-btn>
                <v-btn color="primary" variant="flat" :loading="busy" :disabled="!ready" @click="upload">Загрузить</v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script setup>
// Upload of new recordings: in pieces under 1 MB (the shared nginx in front keeps its default request size limit)
import {computed, ref, watch} from 'vue';
import {api, apiUpload} from '@/helpers/api.js';

const open = defineModel({type: Boolean});
const props = defineProps({
    textbooks: {type: Array, required: true},  // the tree from /editor/tree
    chapter: {type: Number, default: null},  // preselected
});
const emit = defineEmits(['uploaded']);  // the created tracks

const CHUNK = 768 * 1024;

const chapterItems = computed(() => props.textbooks.flatMap(book =>
    book.chapters.map(chapter => ({value: chapter.id, title: `${book.title} / ${chapter.title}`}))));

const chapterId = ref(null);
const newChapter = ref(false);
const textbookId = ref(null);
const chapterTitle = ref('');
const files = ref([]);
const busy = ref(false);

watch(open, isOpen => {
    if (isOpen) {
        chapterId.value = props.chapter;
        newChapter.value = false;
        textbookId.value = props.textbooks[0]?.id ?? null;
        chapterTitle.value = '';
        files.value = [];
    }
});

const ready = computed(() => files.value.length && !files.value.every(f => f.done) &&
    (newChapter.value ? textbookId.value && chapterTitle.value.trim() : chapterId.value));

function pick(picked) {
    files.value = [].concat(picked || []).map((file, i) => ({
        key: `${i}-${file.name}`, file, title: file.name.replace(/\.[^.]+$/, ''), sent: 0, done: false, error: '',
    }));
}

async function upload() {
    busy.value = true;
    const created = [];
    try {
        if (newChapter.value) {
            const chapter = await api('/editor/chapters', {method: 'POST', body: {textbook_id: textbookId.value, title: chapterTitle.value}});
            chapterId.value = chapter.id;
            newChapter.value = false;
        }
        for (const item of files.value.filter(f => !f.done)) {
            item.error = '';
            try {
                const id = crypto.randomUUID().replaceAll('-', '');
                for (item.sent = 0; item.sent < item.file.size;) {
                    item.sent = (await apiUpload(`/editor/uploads/${id}?offset=${item.sent}`,
                        item.file.slice(item.sent, item.sent + CHUNK))).size;
                }
                created.push(await api('/editor/tracks', {method: 'POST', body: {
                    upload_id: id, filename: item.file.name, title: item.title, chapter_id: chapterId.value,
                }}));
                item.done = true;
            } catch (e) {
                item.error = `Не загрузилось: ${e.message}`;
            }
        }
    } finally {
        busy.value = false;
    }
    if (created.length) {
        emit('uploaded', created);
    }
    if (files.value.every(f => f.done)) {
        open.value = false;
    }
}
</script>
