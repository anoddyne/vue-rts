<template>
  <section class="editor-toolbar__section">
    <h3>Начальные ресурсы</h3>
    <div v-for="group in groups" :key="group" class="editor-toolbar__resources">
      <span class="editor-toolbar__dot" :style="{ background: getGroupColor(group) }">Группа {{ group }}</span>
      <div class="editor-toolbar__resource-grid">
        <label v-for="(type, key) in RESOURCE_TYPES" :key="key" class="editor-toolbar__resource">
          {{ type.material }}
          <input
            type="number"
            min="0"
            :value="resources[group]?.[key] ?? 0"
            @input="emit('resource-change', { group, key, value: Math.max(0, Number($event.target.value) || 0) })"
          />
        </label>
      </div>
    </div>
  </section>
</template>

<script setup>
import { RESOURCE_TYPES, getGroupColor } from '@/game/objects.js'

defineProps({
  groups: { type: Array, required: true },
  resources: { type: Object, required: true },
})
const emit = defineEmits(['resource-change'])
</script>

<style scoped lang="scss">
@use './editorControls.scss' as *;
</style>
