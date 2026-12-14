<template>
    <v-container class="d-flex flex-column h-100">
        <v-card v-if="playerStore.currentTrack" class="rounded-xl" elevation="2">
            <v-card-text>
                <KaraokeText
                    :current-index="currentPhraseIndex"
                    :phrases="track.segments"
                    v-if="track"
                ></KaraokeText>

                <v-row class="d-flex justify-left" v-if="SPEED_CONTROL_ENABLED">
                    <div class="ml-2">Скорость речи:</div>
                    <v-btn
                        v-for="rate in [0.5, 0.75, 1, 1.25]"
                        :key="rate"
                        variant="text"
                        size="s"
                        @click="playerStore.setRatePlaybackRate(rate)"
                        :color="playerStore.playbackRate === rate ? 'primary' : 'default'"
                        class="ml-1"
                    >
                        {{ rate }}x
                    </v-btn>
                </v-row>

                <v-row class="" v-if="playerStore.temporaryPlaybackRate">
                    <div class="ml-2">Временная скорость речи: {{ playerStore.temporaryPlaybackRate }}x</div>
                </v-row>

                <div class="mt-4" v-if="track">
                    <div class="d-flex justify-space-between text-caption text-medium-emphasis mb-1">
                        <span>Прогресс фрагмента</span>
                        <span>{{ currentPhraseProgressLabel }} / {{ currentPhraseDurationLabel }}</span>
                    </div>

                    <v-progress-linear
                        :key="currentPhrasePlaybackSequence"
                        :model-value="currentPhraseProgressPercent"
                        :indeterminate="playerStore.isLoading"
                        bg-color="blue-grey-lighten-4"
                        color="yellow-darken-2"
                        height="8"
                        rounded
                    />
                </div>

            </v-card-text>
        </v-card>

        <v-spacer></v-spacer>

        <v-card class="rounded-xl" elevation="2">
            <v-card-text class="text-center">
                <div class="d-flex ga-2 align-center mb-2">
                    <v-chip class="d mr-2" v-if="track">
                        {{ currentPhraseIndex }} / {{ track.segments.length }}
                    </v-chip>

                    <SectionSelector
                        :sections="playerStore.sections"
                        @select="goToSection"
                        v-if="track"
                    />
                </div>

                <div class="d-flex align-center ga-2">
                    <div class="flex-grow-1">
                        <ProgressBar
                            :duration="playerStore.totalPhrases"
                            :is-loading="playerStore.isLoading"
                            v-model="progress"
                        />
                    </div>

                    <v-btn
                        icon
                        size="44"
                        :readonly="!controlsEnabled"
                        :color="playerStore.repeatOne ? 'primary' : undefined"
                        :variant="playerStore.repeatOne ? 'flat' : 'text'"
                        @click="playerStore.setRepeatOne()"
                    >
                        <v-icon size="22">mdi-repeat-once</v-icon>
                        <v-tooltip activator="parent" location="top">
                            Повтор текущей фразы
                        </v-tooltip>
                    </v-btn>
                </div>

            </v-card-text>

        </v-card>

        <v-footer absolute inset app>
            <v-card class="pa-2 w-100" elevation="0">
                <PlaybackControls
                    :isPlaying="isPlaying"
                    :enabled="controlsEnabled"
                    @longTap="longTapPlayerAction"
                />
            </v-card>
        </v-footer>

    </v-container>
</template>

<script setup>
import {computed, onBeforeUnmount, onMounted} from 'vue';
import {useRouter} from 'vue-router';
import {usePlayerStore} from '../stores/playerStore.js';

import ProgressBar from '../components/ProgressBar.vue';
import PlaybackControls from '../components/PlaybackControls.vue';
import KaraokeText from "@/components/KaraokeText.vue";
import SectionSelector from "@/components/SectionSelector.vue";
import {toHHMMSS} from "@/helpers/DateHelpers.js";
import {SHORT_TAP_MAX_DURATION, slowdownRate} from "@/helpers/playbackSlowdown.js";

const playerStore = usePlayerStore();
const router = useRouter();

const isPlaying = computed(() => playerStore.isPlaying);

const SPEED_CONTROL_ENABLED = false;
const track = computed(() => playerStore.currentTrack);
const currentPhraseIndex = computed(() => playerStore.currentPhraseIndex);
const currentPhrasePlaybackSequence = computed(() => playerStore.currentPhrasePlaybackSequence);
const currentPhraseProgressPercent = computed(() => playerStore.currentPhraseProgressPercent);
const currentPhraseProgressLabel = computed(() => formatTime(playerStore.currentPhraseProgressMs));
const currentPhraseDurationLabel = computed(() => formatTime(playerStore.currentPhraseDurationMs));


const st = {
    scrollTimeout: null,
}

const formatTime = (valueMs) => {
    return toHHMMSS(Math.max(0, valueMs) / 1000);
}

const progress = computed({
    get: () => playerStore.currentPhraseIndex,
    set: (value) => {
        playerStore.setPhrase(Math.round(value))
        // after some time play current phrase
        if (st.scrollTimeout) {
            clearTimeout(st.scrollTimeout);
        }
        st.scrollTimeout = setTimeout(() => {
            playerStore.playCurrentPhrase()
        }, 300)
    }
});


// on mount if there is no track selected then redirect to the list
onMounted(() => {
    if (!playerStore.currentTrack) {
        router.push('/');
        return
    }

    window.addEventListener('keydown', keyDownHandler);
    playerStore.setupMediaSession()
});

onBeforeUnmount(() => {
    window.removeEventListener('keydown', keyDownHandler);
    playerStore.clearMediaSession()
});

const controlsEnabled = computed(() => {
    return !!(playerStore.currentTrack && !playerStore.isLoading)
});

const keyDownHandler = (event) => {
    // keys in a window over the player (translation, grammar) are the window's
    if (event.target instanceof HTMLElement && event.target.closest('.v-overlay')) return;
    // Пробел на кнопке обрабатывает сама кнопка через click.
    if (event.key === ' ' && event.target instanceof HTMLElement &&
        event.target.closest('button, input, textarea, select, [contenteditable="true"]')) return;

    playerStore.restorePlaybackRate()
    if (event.key === ' ') {
        playerStore.togglePlayPause()
    } else if (event.key === 'ArrowLeft') {
        playerStore.prevPhrase();
    } else if (event.key === 'ArrowRight') {
        playerStore.nextPhrase();
    }
};

const longTapPlayerAction = ({action, seconds}) => {
    if (seconds > SHORT_TAP_MAX_DURATION) {
        const newRate = slowdownRate(seconds);

        console.log(`Long tap detected: ${seconds.toFixed(2)}s, setting rate to ${newRate.toFixed(2)}x`);
        playerStore.setRatePlaybackRate(parseFloat(newRate.toFixed(2)), true);
    } else {
        playerStore.restorePlaybackRate()
    }

    switch (action) {
        case 'prev':
            playerStore.prevPhrase();
            break;
        case 'playPause':
            playerStore.togglePlayPause();
            break;
        case 'replay':
            playerStore.playCurrentPhrase();
            break;
        case 'next':
            playerStore.nextPhrase();
            break;
        case 'restart':
            playerStore.restartTrack();
            break;
    }
};

const goToSection = ({index}) => {
    playerStore.currentPhraseIndex = index;
    playerStore.playCurrentPhrase();
}

</script>

<style scoped>
</style>
