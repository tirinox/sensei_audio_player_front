<template>
    <v-container>
        <div class="d-flex align-center mb-4">
            <div class="text-h6">Ученики</div>
            <v-spacer/>
            <v-btn color="primary" prepend-icon="mdi-plus" @click="edit(null)">Добавить</v-btn>
        </div>

        <v-data-table :headers="headers" :items="students" item-value="id" density="compact" hover
                      @click:row="(_, {item}) => edit(item)">
            <template #item.code="{item}">
                <code>{{ item.code }}</code>
                <v-btn icon="mdi-content-copy" size="x-small" variant="text" title="Копировать"
                       @click.stop="copy(item.code)"/>
            </template>
            <template #item.is_active="{item}">
                <v-chip :color="item.is_active ? 'success' : 'grey'" size="small">
                    {{ item.is_active ? 'активен' : 'отключён' }}
                </v-chip>
            </template>
            <template #item.access="{item}">
                {{ item.textbook_ids.map(id => textbookTitles[id]).join(', ') }}
                <span v-if="item.track_ids.length" class="text-medium-emphasis">
                    + треков: {{ item.track_ids.length }}
                </span>
            </template>
        </v-data-table>

        <v-dialog v-model="dialog" max-width="640">
            <v-card :title="form.id ? 'Ученик' : 'Новый ученик'">
                <v-form @submit.prevent="save">
                    <v-card-text>
                        <v-text-field v-model="form.name" label="Имя" autofocus :rules="[v => !!v.trim() || 'Нужно имя']"/>
                        <v-text-field v-model="form.code" label="Код доступа" class="code"
                                      :hint="form.code ? '' : 'Будет сгенерирован при сохранении'" persistent-hint>
                            <template #append-inner>
                                <v-btn icon="mdi-refresh" size="small" variant="text" title="Новый код"
                                       @click="form.code = ''"/>
                            </template>
                        </v-text-field>
                        <v-switch v-model="form.is_active" label="Активен" color="success" hide-details/>
                        <v-select v-model="form.textbook_ids" :items="textbooks" item-title="title" item-value="id"
                                  label="Учебники целиком" multiple chips closable-chips/>
                        <v-autocomplete v-model="form.track_ids" :items="tracks" item-title="title" item-value="id"
                                        label="Отдельные треки" multiple chips closable-chips/>
                        <v-textarea v-model="form.comment" label="Комментарий" rows="2" auto-grow/>
                        <v-alert v-if="error" type="error" density="compact" :text="error"/>
                    </v-card-text>
                    <v-card-actions>
                        <v-spacer/>
                        <v-btn @click="dialog = false">Отмена</v-btn>
                        <v-btn type="submit" color="primary" :loading="busy">Сохранить</v-btn>
                    </v-card-actions>
                </v-form>
            </v-card>
        </v-dialog>

        <v-snackbar v-model="snackbar" timeout="2000">{{ snackbarText }}</v-snackbar>
    </v-container>
</template>

<script setup>
import {computed, onMounted, ref} from 'vue';
import {api} from '@/helpers/api.js';

const headers = [
    {title: 'Имя', key: 'name'},
    {title: 'Код', key: 'code'},
    {title: 'Статус', key: 'is_active'},
    {title: 'Доступ', key: 'access', sortable: false},
    {title: 'Комментарий', key: 'comment', sortable: false},
];

const students = ref([]);
const textbooks = ref([]);
const tracks = computed(() => textbooks.value.flatMap(book => book.chapters.flatMap(chapter =>
    chapter.tracks.map(t => ({id: t.id, title: `${book.title} / ${chapter.title} / ${t.title}`})))));
const textbookTitles = computed(() => Object.fromEntries(textbooks.value.map(b => [b.id, b.title])));

const dialog = ref(false);
const form = ref({});
const error = ref('');
const busy = ref(false);
const snackbar = ref(false);
const snackbarText = ref('');

onMounted(async () => {
    [students.value, textbooks.value] = await Promise.all([api('/editor/students'), api('/editor/tree')]);
});

function edit(student) {
    form.value = student ? structuredClone(student)
        : {name: '', code: '', is_active: true, comment: '', textbook_ids: [], track_ids: []};
    error.value = '';
    dialog.value = true;
}

async function save() {
    if (!form.value.name.trim()) {
        return;
    }
    busy.value = true;
    error.value = '';
    try {
        const {id, ...body} = form.value;
        const saved = await api(id ? `/editor/students/${id}` : '/editor/students', {method: id ? 'PUT' : 'POST', body});
        const index = students.value.findIndex(s => s.id === saved.id);
        if (index >= 0) {
            students.value[index] = saved;
        } else {
            students.value.push(saved);
        }
        dialog.value = false;
        snackbarText.value = `Сохранено, код ${saved.code}`;
        snackbar.value = true;
    } catch (e) {
        error.value = e.status === 409 ? 'Этот код уже занят другим учеником' : String(e);
    } finally {
        busy.value = false;
    }
}

async function copy(code) {
    await navigator.clipboard.writeText(code);
    snackbarText.value = `Скопировано: ${code}`;
    snackbar.value = true;
}
</script>

<style scoped>
.code :deep(input) {
    font-family: monospace;
    text-transform: uppercase;
}
</style>
