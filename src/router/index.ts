
import { createRouter, createWebHistory } from 'vue-router';

const routes = [
    {
      path: '/',
      name: 'index',
      redirect: "/chrismasIndex",
    },
    {
      path: '/chrismasIndex',
      name: 'chrismasIndex',
      component: () => import('@/views/chrismas/index.vue'),
    },
    
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

export default router;