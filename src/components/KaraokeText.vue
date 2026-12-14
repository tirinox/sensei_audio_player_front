<template>
    <div class="karaoke-text pb-3">
        <div>
            <v-btn
                @click="toggleMode"
                size="small"
                variant="text"
                class="pa-0"
            >
                <span>{{ modeIcons[showTextMode] }}</span>
            </v-btn>

            <v-btn
                @click="copyButton"
                size="small"
                variant="text"
                class="pa-0">
                <v-icon>mdi-content-copy</v-icon>
            </v-btn>

            <v-btn
                @click="openHelp('translation')"
                :disabled="!currentSegment?.text"
                size="small"
                variant="text"
                class="pa-0"
            >
                <v-icon>mdi-translate</v-icon>
            </v-btn>

            <v-btn
                @click="openHelp('grammar')"
                :disabled="!currentSegment?.text"
                density="comfortable"
                variant="text"
                class="pa-0"
            >
                <v-icon>mdi-school-outline</v-icon>
            </v-btn>

        </div>

        <v-divider class="mt-2 mb-4"></v-divider>

        <p class="phrase-text mt-4 mb-2">
            <span :key="currentIndex" v-html="displayedPhrase"></span>
        </p>

        <PhraseHelpDialog v-model="helpOpen" :kind="helpKind" :segment="helpSegment"
                          :track-id="playerStore.currentTrack?.id"></PhraseHelpDialog>
    </div>
</template>

<script setup>
import {computed, ref, toRefs, watch} from 'vue';
import {usePhrases} from "@/helpers/Phrases.js";
import {usePlayerStore} from "@/stores/playerStore.js";
import PhraseHelpDialog from "@/components/PhraseHelpDialog.vue";

const textModesOrder = [
    "full",
    "kanji",
    "hiragana",
    "none"
]

const modeIcons = {
    kanji: '漢字',
    hiragana: 'かな',
    full: '字＋あ',
    none: '...'
}

// From LocalStorage or default to "full"
let initTextMode = localStorage.getItem("karaokeTextMode") || "full";

// check if initTextMode is valid
if (!textModesOrder.includes(initTextMode)) {
    initTextMode = textModesOrder[0];
}


const props = defineProps({
    phrases: {
        type: Array,
        required: true,
    },
    currentIndex: {
        type: Number,
        required: true,
    },
});

const {phrases, currentIndex} = toRefs(props);

const showTextMode = ref(initTextMode);

const {currentPhrase, displayedPhrase, extractTextWithMode} =
    usePhrases(phrases, currentIndex, showTextMode);

    const toggleMode = () => {
    const currentIndex = textModesOrder.indexOf(showTextMode.value);
    const nextIndex = (currentIndex + 1) % textModesOrder.length;
    showTextMode.value = textModesOrder[nextIndex];
    localStorage.setItem("karaokeTextMode", showTextMode.value);
}


const copyButton = () => {
    const phrase = extractTextWithMode('kanji', currentPhrase.value);
    navigator.clipboard.writeText(phrase)
        .then(() => {
            console.log("Phrase copied to clipboard:", phrase);
        })
        .catch(err => {
            console.error("Failed to copy phrase:", err);
        });
}

// AI translation and grammar of the phrase in a window; the phrase is fixed when the window opens
const playerStore = usePlayerStore();
const currentSegment = computed(() => phrases.value[currentIndex.value - 1]);
const helpOpen = ref(false);
const helpKind = ref('translation');
const helpSegment = ref(null);

const openHelp = (kind) => {
    helpKind.value = kind;
    helpSegment.value = currentSegment.value;
    helpOpen.value = true;
}

</script>

<!--suppress CssUnresolvedCustomProperty -->
<style scoped>

.phrase-text {
    font-size: 2em;
}

rt {
    color: var(--v-theme-on-surface);
    opacity: 0.6; /* optional for subtler appearance */
}

ruby {
    color: var(--v-theme-on-surface);
}

</style>
