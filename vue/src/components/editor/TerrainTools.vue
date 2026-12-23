<template>
  <section class="editor-toolbar__section">
    <h3>Инструменты</h3>

    <h4>Местность</h4>
    <div class="editor-toolbar__row">
      <button
        v-for="type in TERRAIN_TYPES"
        :key="type"
        type="button"
        :class="{ 'editor-toolbar__active': isActive('terrain', type) }"
        @click="setTerrain(type)"
      >
        {{ TERRAIN_LABELS[type] }}
      </button>
    </div>
    <div class="editor-toolbar__row editor-toolbar__brush">
      <span>Кисть:</span>
      <button
        v-for="brush in BRUSHES"
        :key="brush"
        type="button"
        :class="{ 'editor-toolbar__active': tool.kind === 'terrain' && tool.brush === brush }"
        @click="setBrush(brush)"
      >
        {{ brush }}×{{ brush }}
      </button>
    </div>
  </section>
</template>

<script setup>
import { TERRAIN_TYPES } from '@/game/terrain.js'

const BRUSHES = [1, 2, 3]
const TERRAIN_LABELS = {
  [TERRAIN_TYPES.GRASS]: 'Трава',
  [TERRAIN_TYPES.WATER]: 'Вода',
}

const props = defineProps({
  tool: { type: Object, required: true },
})
const emit = defineEmits(['update:tool'])

const isActive = (kind, value) => props.tool.kind === kind && props.tool.value === value
const isTerrainValue = (value) => value === TERRAIN_TYPES.GRASS || value === TERRAIN_TYPES.WATER

// При переходе в местность из другого инструмента чиним значение и кисть:
// иначе после выбора юнита кисть могла остаться с несуществующим value.
const updateTerrain = (patch) => {
  const tool = { ...props.tool, kind: 'terrain', ...patch }
  if (!isTerrainValue(tool.value)) tool.value = TERRAIN_TYPES.WATER
  if (!BRUSHES.includes(tool.brush)) tool.brush = 1
  emit('update:tool', tool)
}

const setTerrain = (value) => updateTerrain({ value })
const setBrush = (brush) => updateTerrain({ brush })
</script>

<style scoped lang="scss">
@use './editorControls.scss' as *;
</style>
