import {createRouter, createWebHistory} from 'vue-router'
import ListAudioView from '../views/ListAudioView.vue'
import PlayerView from '../views/PlayerView.vue'
import LoginView from '../views/LoginView.vue'
import {useAccess} from "@/stores/protectionStore.js";

const router = createRouter({
    history: createWebHistory(import.meta.env.BASE_URL),
    routes: [
        {
            path: '',
            name: 'login',
            component: LoginView
        },
        {
            path: '/playlist',
            name: 'playlist',
            component: ListAudioView,
        },
        {
            path: '/player',
            name: 'player',
            component: PlayerView
        },
        {
            // the teacher's editor: own login (Django staff user), loaded only when opened
            path: '/editor',
            component: () => import('../views/editor/EditorView.vue'),
            children: [
                {path: '', name: 'editor-segments', component: () => import('../views/editor/EditorSegmentsView.vue')},
                {path: 'students', name: 'editor-students', component: () => import('../views/editor/EditorStudentsView.vue')},
            ],
        },
    ]
})

// Redirect to loading page if data isn't loaded yet
router.beforeEach((to, from, next) => {
    const accessStore = useAccess()

    if (accessStore.isLoading && to.name !== 'login' && !to.path.startsWith('/editor')) {
        next({name: 'login'})
    } else {
        next()
    }
})

export default router
