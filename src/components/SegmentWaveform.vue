<template>
    <canvas ref="canvas" class="waveform" :style="{cursor}"
            @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up"/>
</template>

<script setup>
// The segment's piece of the track waveform; its start and end are dragged by the handles,
// a click inside the segment picks where to cut it
import {onMounted, onUnmounted, ref, watch} from 'vue';
import {PEAK_MS} from '@/helpers/waveform.js';

const props = defineProps({
    peaks: {type: Float32Array, default: null},  // max amplitude per PEAK_MS, 0..1
    start: {type: Number, required: true},  // the draft bounds, ms
    end: {type: Number, required: true},
    viewStart: {type: Number, required: true},  // the visible window, ms
    viewEnd: {type: Number, required: true},
    min: {type: Number, default: 0},  // the handles cannot leave min..max (the neighbours)
    max: {type: Number, default: Infinity},
    playhead: {type: Number, default: null},
    cut: {type: Object, default: null},  // {at, resume}, ms
});
const emit = defineEmits(['update:start', 'update:end', 'cut']);
const HANDLE_PX = 8;
const MIN_LENGTH_MS = 100;

const canvas = ref(null);
const cursor = ref('default');
let dragging = null;  // 'start' | 'end'

const msToX = ms => (ms - props.viewStart) / (props.viewEnd - props.viewStart) * canvas.value.clientWidth;
const xToMs = x => props.viewStart + x / canvas.value.clientWidth * (props.viewEnd - props.viewStart);

function draw() {
    const el = canvas.value;
    if (!el) {
        return;
    }
    const dpr = window.devicePixelRatio || 1;
    const width = el.clientWidth, height = el.clientHeight;
    el.width = width * dpr;
    el.height = height * dpr;
    const ctx = el.getContext('2d');
    ctx.scale(dpr, dpr);

    const style = getComputedStyle(el);
    const primary = `rgb(${style.getPropertyValue('--v-theme-primary')})`;

    // out of reach: the neighbours' time
    ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
    ctx.fillRect(0, 0, Math.max(0, msToX(props.min)), height);
    ctx.fillRect(msToX(props.max), 0, width, height);

    if (props.peaks) {
        const mid = height / 2;
        for (let x = 0; x < width; x++) {
            const from = Math.floor(xToMs(x) / PEAK_MS), to = Math.max(from + 1, Math.floor(xToMs(x + 1) / PEAK_MS));
            let peak = 0;
            for (let i = Math.max(0, from); i < Math.min(to, props.peaks.length); i++) {
                peak = Math.max(peak, props.peaks[i]);
            }
            const ms = xToMs(x + 0.5);
            ctx.fillStyle = ms >= props.start && ms <= props.end ? primary : '#b0b0b0';
            const h = Math.max(1, peak * (height - 4));
            ctx.fillRect(x, mid - h / 2, 1, h);
        }
    }

    ctx.fillStyle = primary;
    for (const ms of [props.start, props.end]) {
        const x = msToX(ms);
        ctx.fillRect(x - 1, 0, 2, height);
        ctx.fillRect(x - 4, 0, 8, 6);
        ctx.fillRect(x - 4, height - 6, 8, 6);
    }

    if (props.cut) {
        // the dropped pause between the parts, and the cut line
        const x = msToX(props.cut.at);
        ctx.fillStyle = 'rgba(229, 57, 53, 0.15)';
        ctx.fillRect(x, 0, msToX(props.cut.resume) - x, height);
        ctx.fillStyle = '#e53935';
        for (let y = 0; y < height; y += 6) {
            ctx.fillRect(x - 1, y, 2, 3);
        }
    }

    if (props.playhead !== null) {
        ctx.fillStyle = '#e53935';
        ctx.fillRect(msToX(props.playhead), 0, 1, height);
    }
}

function handleAt(x) {
    if (Math.abs(x - msToX(props.start)) <= HANDLE_PX) {
        return 'start';
    }
    return Math.abs(x - msToX(props.end)) <= HANDLE_PX ? 'end' : null;
}

function down(event) {
    dragging = handleAt(event.offsetX);
    if (dragging) {
        canvas.value.setPointerCapture(event.pointerId);
        return;
    }
    const ms = xToMs(event.offsetX);
    if (ms > props.start && ms < props.end) {
        emit('cut', ms);
    }
}

function move(event) {
    if (!dragging) {
        const ms = xToMs(event.offsetX);
        cursor.value = handleAt(event.offsetX) ? 'ew-resize' : ms > props.start && ms < props.end ? 'crosshair' : 'default';
        return;
    }
    const ms = Math.round(xToMs(event.offsetX));
    const low = Math.max(props.min, props.viewStart), high = Math.min(props.max, props.viewEnd);
    if (dragging === 'start') {
        emit('update:start', Math.min(Math.max(ms, low), props.end - MIN_LENGTH_MS));
    } else {
        emit('update:end', Math.max(Math.min(ms, high), props.start + MIN_LENGTH_MS));
    }
}

function up() {
    dragging = null;
}

watch(() => [props.peaks, props.start, props.end, props.viewStart, props.viewEnd, props.min, props.max, props.playhead, props.cut], draw);

const resize = new ResizeObserver(draw);
onMounted(() => resize.observe(canvas.value));
onUnmounted(() => resize.disconnect());
</script>

<style scoped>
.waveform {
    width: 100%;
    height: 56px;
    display: block;
    touch-action: none;
}
</style>
