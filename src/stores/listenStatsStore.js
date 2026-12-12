import {defineStore} from 'pinia';
import {getListenStatsByCode, incrementListenStat} from "@/helpers/listenStatsDb.js";

// ponytail: stats stay in this browser (IndexedDB) until they move to the server.
// Scope = the student, key = track id. Stats of the old app (per course code and file name) are not carried over.
function scopeOf(studentId) {
    return studentId ? `student:${studentId}` : '';
}

export const useListenStatsStore = defineStore('listenStats', {
    state: () => ({
        scope: '',
        stats: {},  // track id -> listen count
    }),
    actions: {
        async loadForStudent(studentId) {
            this.scope = scopeOf(studentId);
            this.stats = this.scope ? await getListenStatsByCode(this.scope) : {};
            return this.stats;
        },

        async addTrackListen({trackId, amount}) {
            if (!this.scope) {
                throw new Error('No student to update listen stats for');
            }
            if (!trackId) {
                throw new Error('Track id is required to update listen stats');
            }

            const numericAmount = Number(amount);
            if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
                throw new Error(`Listen amount must be a positive number, received: ${amount}`);
            }

            const nextCount = await incrementListenStat(this.scope, String(trackId), numericAmount);
            this.stats = {...this.stats, [trackId]: nextCount};
            return nextCount;
        },
    },
    getters: {
        getTrackListenCount() {
            return (trackId) => this.stats[trackId] || 0;
        },
    },
})
