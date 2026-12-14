// Waveform helpers of the editor: peaks of a track and where to cut a segment
export const PEAK_MS = 10;
const QUIET = 0.06;  // peaks under this (of the loudest) are a pause
const PAD_MS = 100;  // speech keeps this much of the pause on each side of a cut
const SNAP_MS = 150;
const FURIGANA = /\[[^\]]+\]\([^)]+\)/g;

// The max amplitude per PEAK_MS, normalized to the loudest one
export async function computePeaks(arrayBuffer) {
    const buffer = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(arrayBuffer);
    const samples = buffer.getChannelData(0);
    const bucket = Math.round(buffer.sampleRate * PEAK_MS / 1000);
    const peaks = new Float32Array(Math.ceil(samples.length / bucket));
    let loudest = 0;
    for (let i = 0; i < peaks.length; i++) {
        let peak = 0;
        for (let j = i * bucket, end = Math.min(j + bucket, samples.length); j < end; j++) {
            peak = Math.max(peak, Math.abs(samples[j]));
        }
        peaks[i] = peak;
        loudest = Math.max(loudest, peak);
    }
    return loudest ? peaks.map(v => v / loudest) : peaks;
}

// Pauses inside start..end (ms), longest first
function pauses(peaks, start, end) {
    const found = [];
    let runStart = null;
    const from = Math.ceil(start / PEAK_MS), to = Math.floor(end / PEAK_MS);
    for (let i = from; i <= to; i++) {
        const quiet = i < to && peaks[i] < QUIET;
        if (quiet && runStart === null) {
            runStart = i;
        } else if (!quiet && runStart !== null) {
            // a pause touching the segment's edge is its padding, not a place to cut
            if (runStart > from && i < to) {
                found.push([runStart * PEAK_MS, i * PEAK_MS]);
            }
            runStart = null;
        }
    }
    return found.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));
}

function aroundPause([pauseStart, pauseEnd]) {
    const at = Math.min(pauseStart + PAD_MS, (pauseStart + pauseEnd) >> 1);
    return {at, resume: Math.max(pauseEnd - PAD_MS, at)};
}

/**
 * Where to cut the segment: without atMs at its longest pause; with atMs at the pause under it (within SNAP_MS),
 * otherwise exactly there. Returns {at, resume} (ms): the first part ends at `at`, the second starts at `resume`.
 */
export function pickCut(peaks, start, end, atMs = null) {
    const found = peaks ? pauses(peaks, start, end) : [];
    if (atMs === null) {
        return found.length ? aroundPause(found[0]) : {at: Math.round((start + end) / 2), resume: Math.round((start + end) / 2)};
    }
    const pause = found.find(([s, e]) => s - SNAP_MS <= atMs && atMs <= e + SNAP_MS);
    return pause ? aroundPause(pause) : {at: Math.round(atMs), resume: Math.round(atMs)};
}

/**
 * Split the text at the caret, never inside [漢字](かんじ). Without a caret: near `fraction` of the text,
 * after the closest punctuation mark.
 */
export function splitText(text, caret = null, fraction = 0.5) {
    if (caret === null) {
        const guess = Math.round(text.length * fraction);
        const marks = [...text.matchAll(/[。、？！?!,.\s]/g)].map(m => m.index + 1).filter(i => i < text.length);
        caret = marks.length ? marks.reduce((a, b) => Math.abs(b - guess) < Math.abs(a - guess) ? b : a) : guess;
    }
    for (const m of text.matchAll(FURIGANA)) {
        if (m.index < caret && caret < m.index + m[0].length) {
            caret = m.index + m[0].length;
        }
    }
    return [text.slice(0, caret), text.slice(caret)];
}
