<template>
    <v-layout class="editor-layout">
        <v-app-bar density="compact" elevation="1">
            <v-app-bar-title>Редактор</v-app-bar-title>
            <template v-if="user">
                <v-btn :to="{name: 'editor-segments'}" exact>Сегменты</v-btn>
                <v-btn :to="{name: 'editor-students'}">Ученики</v-btn>
                <v-spacer/>
                <span class="text-medium-emphasis mr-2">{{ user.username }}</span>
                <v-btn icon="mdi-logout" title="Выйти" @click="logout"/>
            </template>
        </v-app-bar>

        <v-main class="editor-main">
            <router-view v-if="user"/>

            <v-container v-else-if="checked" class="login">
                <v-card title="Вход в редактор">
                    <v-form @submit.prevent="login">
                        <v-card-text>
                            <v-text-field v-model="username" label="Логин" autocomplete="username" autofocus/>
                            <v-text-field v-model="password" label="Пароль" type="password" autocomplete="current-password"/>
                            <v-alert v-if="error" type="error" density="compact" :text="error"/>
                        </v-card-text>
                        <v-card-actions>
                            <v-spacer/>
                            <v-btn type="submit" color="primary" :loading="busy">Войти</v-btn>
                        </v-card-actions>
                    </v-form>
                </v-card>
            </v-container>
        </v-main>
    </v-layout>
</template>

<script setup>
import {onMounted, ref} from 'vue';
import {api} from '@/helpers/api.js';

const user = ref(null);
const checked = ref(false);
const username = ref('');
const password = ref('');
const error = ref('');
const busy = ref(false);

onMounted(async () => {
    document.title = 'Редактор — SenseiAudioPlayer';
    user.value = await api('/editor/me').catch(() => null);
    checked.value = true;
});

async function login() {
    busy.value = true;
    error.value = '';
    try {
        user.value = await api('/editor/login', {method: 'POST', body: {username: username.value, password: password.value}});
        password.value = '';
    } catch (e) {
        error.value = e.status === 401 ? 'Неверный логин или пароль' : String(e);
    } finally {
        busy.value = false;
    }
}

async function logout() {
    await api('/logout', {method: 'POST'}).catch(() => null);
    user.value = null;
}
</script>

<style scoped>
/* the editor scrolls inside: the page itself never does, so the app bar stays */
.editor-layout {
    height: 100vh;
    overflow: hidden;
}

.editor-main {
    height: 100vh;
    overflow-y: auto;
}

.login {
    max-width: 420px;
    margin-top: 10vh;
}
</style>
