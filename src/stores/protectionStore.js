import {defineStore} from 'pinia';
import router from "@/router/index.js";
import {useTrackListStore} from "@/stores/trackListStore.js";
import {api, normalizeCode} from "@/helpers/api.js";


const CURRENT_ACCESS_CODE_KEY = 'userAccessCode';
const RECENT_ACCESS_CODES_KEY = 'recentAccessCodes';
const RECENT_ACCESS_CODES_LIMIT = 5;

function readRecentAccessCodes() {
    const rawValue = window.localStorage.getItem(RECENT_ACCESS_CODES_KEY);

    if (!rawValue) {
        return [];
    }

    try {
        const parsedValue = JSON.parse(rawValue);
        if (!Array.isArray(parsedValue)) {
            return [];
        }

        return parsedValue.filter(item => {
            return typeof item?.accessCode === 'string'
                && item.accessCode
                && typeof item.trackCount === 'number';
        });
    } catch (error) {
        console.error('Error reading recent access codes:', error);
        return [];
    }
}

export const useAccess = defineStore('userAccess', {
    state: () => ({
        accessCode: window.localStorage.getItem(CURRENT_ACCESS_CODE_KEY) || '',
        recentAccessCodes: readRecentAccessCodes(),
        student: null,  // {id, name} from the server
        accessGranted: false,
        isLoading: true,
        appVersion: import.meta.env.VITE_APP_VERSION || 'unknown',
    }),
    actions: {
        _saveAccessCode(accessCode) {
            this.accessCode = accessCode;
            // save to local storage
            window.localStorage.setItem(CURRENT_ACCESS_CODE_KEY, accessCode);
        },

        _saveRecentAccessCode(accessCode, trackCount) {
            const nextRecentAccessCodes = [
                {
                    accessCode,
                    trackCount,
                },
                ...this.recentAccessCodes.filter(item => item.accessCode !== accessCode),
            ].slice(0, RECENT_ACCESS_CODES_LIMIT);

            this.recentAccessCodes = nextRecentAccessCodes;
            window.localStorage.setItem(RECENT_ACCESS_CODES_KEY, JSON.stringify(nextRecentAccessCodes));
        },

        // The session is there: load the library and open it
        async _enter(student) {
            this.student = student;
            const trackListStore = useTrackListStore();
            await trackListStore.fetchLibrary();
            this.accessGranted = true;
            if (this.accessCode) {
                this._saveRecentAccessCode(this.accessCode, trackListStore.playlist.length);
            }
            this.isLoading = false;  // before navigating: the router guard sends everyone to login while loading
            router.replace({name: 'playlist'});
        },

        async submitAccessCode(accessCode) {
            this.isLoading = true;
            accessCode = normalizeCode(accessCode);
            try {
                const student = await api('/login', {method: 'POST', body: {code: accessCode}});
                this._saveAccessCode(accessCode);
                await this._enter(student);
                return true;
            } catch (error) {
                console.error('Login failed:', error);
                this.accessGranted = false;
                return false;
            } finally {
                this.isLoading = false;
            }
        },

        async loadOnStart() {
            const routeQuery = router.currentRoute?.value?.query || {};
            const queryCode = (routeQuery.accessCode || routeQuery.code || '').toString();
            if (queryCode) {
                await this.submitAccessCode(queryCode);
                return;
            }

            this.isLoading = true;
            try {
                // The session cookie lives a year: usually no need to send the code again
                await this._enter(await api('/me'));
            } catch {
                if (this.accessCode) {
                    await this.submitAccessCode(this.accessCode);
                } else {
                    this.accessGranted = false;
                }
            } finally {
                this.isLoading = false;
            }
        },

        async exit() {
            await api('/logout', {method: 'POST'}).catch(error => console.error('Logout failed:', error));
            this._saveAccessCode('');
            this.student = null;
            this.accessGranted = false;
            router.replace({name: 'login'});
        }
    },
    getters: {
        accessRequired() {
            return !this.accessGranted;
        },
        loginWindowVisible() {
            return this.accessRequired && !this.isLoading;
        },
    },
})
