<template>
  <section class="editor-toolbar__section editor-toolbar__actions">
    <button type="button" @click="emit('save')">Сохранить сценарий</button>
    <button type="button" @click="emit('run')">Запустить</button>
    <button type="button" class="editor-toolbar__danger" @click="emit('clear')">Убрать все объекты</button>
    <RouterLink :to="{ name: ROUTES.INDEX }">В меню</RouterLink>
  </section>
</template>

<script setup>
import { ROUTES } from '@/router/index.js'

const emit = defineEmits(['save', 'run', 'clear'])
</script>

<style scoped lang="scss">
@use './editorControls.scss' as *;
</style>
