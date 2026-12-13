import { fileURLToPath, URL } from 'node:url'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'

const packageJson = JSON.parse(
    readFileSync(new URL('./package.json', import.meta.url), 'utf-8')
)

// https://vitejs.dev/config/
export default defineConfig({
    define: {
        'import.meta.env.VITE_APP_VERSION': JSON.stringify(packageJson.version),
    },
    plugins: [
        vue(),
        VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'logo.png'],
            manifest: {
                name: 'Japanese Player',
                short_name: 'JapPlayer',
                description: 'A simple phrase player for learning Japanese',
                start_url: '/',
                scope: '/',
                display: 'standalone',
                orientation: 'portrait',
                icons: [
                    {
                        src: '/icon-192.png',
                        sizes: '192x192',
                        type: 'image/png'
                    },
                    {
                        src: '/logo.png',
                        sizes: '512x512',
                        type: 'image/png',
                        purpose: 'any maskable'
                    }
                ],
                "apple-mobile-web-app-capable": "yes",
                "apple-mobile-web-app-status-bar-style": "black-translucent"
            },
            workbox: {
                clientsClaim: true,
                skipWaiting: true,
                // the API and the Django admin are not part of the app shell
                navigateFallbackDenylist: [/^\/api\//, /^\/admin\//],
            },
            devOptions: {
                enabled: true
            }
        })
    ],
    server: {
        proxy: {
            // Django dev server: DEBUG=1 uv run python manage.py runserver 8411
            // keep the browser's Host: Django checks the Origin of writes (CSRF) against it
            '/api': {target: process.env.API_PROXY || 'http://127.0.0.1:8411', changeOrigin: false},
        },
    },
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url))
        }
    }
})
