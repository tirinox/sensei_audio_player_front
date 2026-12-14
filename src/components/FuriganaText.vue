<template>
    <div ref="root" class="furigana-text" @mousedown="plus = null" @mouseup="checkSelection" @keyup="checkSelection">
        <template v-for="token in tokens" :key="token.start"><span v-if="!token.reading" :data-start="token.start">{{ token.text }}</span><ruby
            v-else class="furi" :class="{editing: open && edit.start === token.start}" title="Изменить фуригану"
            @click="editRuby(token, $event)">{{ token.text }}<rt>{{ token.reading }}</rt></ruby></template>

        <v-btn v-if="plus" ref="plusButton" class="plus" icon="mdi-plus" size="x-small" color="primary"
               title="Добавить фуригану" :style="{left: `${plus.x}px`, top: `${plus.y}px`}"
               @mousedown.stop.prevent @click="addRuby"/>

        <v-menu v-model="open" :target="edit.target" location="bottom" :close-on-content-click="false">
            <v-card min-width="260">
                <v-card-text class="pb-0">
                    <div class="base mb-2">{{ edit.text }}</div>
                    <v-text-field ref="readingField" v-model="edit.reading" label="Чтение (хираганой)" density="compact"
                                  hide-details @keydown.enter.prevent="apply"/>
                </v-card-text>
                <v-card-actions>
                    <v-btn v-if="!edit.isNew" color="error" @click="remove">Убрать фуригану</v-btn>
                    <v-spacer/>
                    <v-btn color="primary" @click="apply">Готово</v-btn>
                </v-card-actions>
            </v-card>
        </v-menu>
    </div>
</template>

<script setup>
// Text with [漢字](かんじ) furigana: click a reading to change or remove it, select plain text to add one.
// Changes go to v-model (the segment's draft), saved with the segment.
import {computed, ref, watch} from 'vue';

const model = defineModel({type: String, required: true});
const emit = defineEmits(['caret']);  // a click in plain text: its offset in the text (where to split the segment)

const FURIGANA = /\[([^\]]+)\]\(([^)]+)\)/g;

const tokens = computed(() => {
    const result = [];
    let last = 0;
    for (const m of model.value.matchAll(FURIGANA)) {
        if (m.index > last) {
            result.push({start: last, end: m.index, text: model.value.slice(last, m.index)});
        }
        result.push({start: m.index, end: m.index + m[0].length, text: m[1], reading: m[2]});
        last = m.index + m[0].length;
    }
    if (last < model.value.length) {
        result.push({start: last, end: model.value.length, text: model.value.slice(last)});
    }
    return result;
});

const root = ref(null);
const plusButton = ref(null);
const plus = ref(null);  // {x, y, start, end}: the selection waiting for a reading
const open = ref(false);
const edit = ref({});
const readingField = ref(null);

// the menu's content stays mounted, so autofocus would work only the first time;
// the reading is selected: typing replaces it
watch(open, isOpen => isOpen && setTimeout(() => readingField.value?.$el.querySelector('input')?.select(), 50));

function editRuby(token, event) {
    edit.value = {...token, isNew: false, target: event.currentTarget};
    open.value = true;
}

// The selection inside one plain-text piece: its offsets in the text, and where to show the plus
function checkSelection() {
    const selection = window.getSelection();
    plus.value = null;
    const span = selection.anchorNode?.parentElement;
    if (selection.isCollapsed && span?.dataset.start) {
        emit('caret', Number(span.dataset.start) + selection.anchorOffset);
    }
    if (!selection.rangeCount || selection.isCollapsed) {
        return;
    }
    if (!span?.dataset.start || selection.focusNode?.parentElement !== span) {
        return;  // empty, or crossing a reading
    }
    const offset = Number(span.dataset.start);
    let start = Math.min(selection.anchorOffset, selection.focusOffset);
    let end = Math.max(selection.anchorOffset, selection.focusOffset);
    const text = span.textContent;
    while (start < end && /\s/.test(text[start])) start++;
    while (end > start && /\s/.test(text[end - 1])) end--;
    if (start === end) {
        return;
    }
    const rect = selection.getRangeAt(0).getBoundingClientRect(), box = root.value.getBoundingClientRect();
    plus.value = {x: rect.right - box.left + 2, y: rect.top - box.top - 26, start: offset + start, end: offset + end};
}

function addRuby() {
    const {start, end} = plus.value;
    edit.value = {start, end, text: model.value.slice(start, end), reading: '', isNew: true, target: plusButton.value.$el};
    open.value = true;
}

function replace(text) {
    model.value = model.value.slice(0, edit.value.start) + text + model.value.slice(edit.value.end);
    open.value = false;
    plus.value = null;
}

function apply() {
    const reading = (edit.value.reading || '').replace(/[[\]()]/g, '').trim();
    replace(reading ? `[${edit.value.text}](${reading})` : edit.value.text);  // no reading: plain text
}

function remove() {
    replace(edit.value.text);
}
</script>

<style scoped>
.furigana-text {
    position: relative;
}

.furi {
    cursor: pointer;
    border-radius: 4px;
}

.furi:hover, .furi.editing {
    background: rgba(var(--v-theme-primary), 0.12);
}

.furi rt {
    opacity: 0.6;
}

.plus {
    position: absolute;
    z-index: 1;
}

.base {
    font-size: 1.4em;
}
</style>
