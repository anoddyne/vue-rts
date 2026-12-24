import { createWebHistory, createRouter } from 'vue-router'

export const ROUTES = {
  INDEX: 'INDEX',
  GAME: 'GAME',
  EDITOR: 'EDITOR',
}

// Страницы подгружаются лениво: стартовый бандл не тянет редактор и игру
const routes = [
  {
    name: ROUTES.INDEX,
    path: '/',
    component: () => import('@/components/pages/IndexPage.vue'),
  },
  {
    name: ROUTES.GAME,
    path: '/game',
    component: () => import('@/components/pages/GamePage.vue'),
  },
  {
    name: ROUTES.EDITOR,
    path: '/editor',
    component: () => import('@/components/pages/EditorPage.vue'),
  },
]

export const router = createRouter({
  history: createWebHistory('/'),
  routes,
})
