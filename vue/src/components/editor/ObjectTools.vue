<template>
  <section class="editor-toolbar__section">
    <h4>Юниты</h4>
    <div class="editor-toolbar__grid">
      <button
        v-for="(type, key) in UNIT_TYPES"
        :key="key"
        type="button"
        :class="{ 'editor-toolbar__active': isActive('unit', key) }"
        @click="setTool({ kind: 'unit', value: key })"
      >
        {{ type.name }}
      </button>
    </div>

    <h4>Здания</h4>
    <div class="editor-toolbar__grid editor-toolbar__buildings">
      <button
        v-for="(type, key) in BUILDING_TYPES"
        :key="key"
        type="button"
        class="editor-toolbar__building"
        :class="{ 'editor-toolbar__active': isActive('building', key) }"
        :title="type.name"
        @click="setTool({ kind: 'building', value: key })"
      >
        <BuildingPreview :type="type" :type-key="key" />
        <span class="editor-toolbar__building-name">{{ type.name }}</span>
        <span class="editor-toolbar__building-size">{{ type.size / gridSize }}×{{ type.size / gridSize }}</span>
      </button>
    </div>

    <h4>Объекты ресурсов</h4>
    <div class="editor-toolbar__grid">
      <button
        v-for="(type, key) in RESOURCE_TYPES"
        :key="key"
        type="button"
        :class="{ 'editor-toolbar__active': isActive('resource', key) }"
        @click="setTool({ kind: 'resource', value: key })"
      >
        {{ type.name }}
      </button>
    </div>
    <div v-if="tool.kind === 'resource'" class="editor-toolbar__row">
      <label for="editor-stock">Запас месторождения:</label>
      <input
        id="editor-stock"
        type="number"
        min="1"
        :value="resourceStock ?? ''"
        :placeholder="defaultStock"
        @input="onStockChange"
      />
      <span class="editor-toolbar__note">пусто — {{ defaultStock }}</span>
    </div>

    <div class="editor-toolbar__row editor-toolbar__group">
      <label for="editor-group">Группа:</label>
      <input
        id="editor-group"
        type="number"
        min="1"
        max="8"
        :value="tool.group"
        :disabled="!placesWithGroup"
        @input="onGroupChange"
      />
      <button
        type="button"
        :class="{ 'editor-toolbar__active': tool.kind === 'erase' }"
        @click="setTool({ kind: 'erase' })"
      >
        Ластик
      </button>
    </div>
    <p class="editor-toolbar__note">Группа 1 — своя, остальные — вражеские.</p>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { UNIT_TYPES, BUILDING_TYPES, RESOURCE_TYPES } from '@/game/objects.js'
import BuildingPreview from '@/components/editor/BuildingPreview.vue'

const props = defineProps({
  tool: { type: Object, required: true },
  gridSize: { type: Number, required: true },
  resourceStock: { type: Number, default: null },
})
const emit = defineEmits(['update:tool', 'update:resourceStock'])

const isActive = (kind, value) => props.tool.kind === kind && props.tool.value === value
const setTool = (patch) => emit('update:tool', { ...props.tool, ...patch })

// Запас выбранного месторождения по умолчанию: подсказка в пустом поле ввода
const defaultStock = computed(() => RESOURCE_TYPES[props.tool.value]?.stock ?? 0)

const onStockChange = (event) => {
  const value = Math.floor(Number(event.target.value))
  emit('update:resourceStock', value > 0 ? value : null)
}

// Группа выбирается только для инструментов, которые её ставят
const placesWithGroup = computed(() => props.tool.kind === 'unit' || props.tool.kind === 'building')

const onGroupChange = (event) => {
  const group = Math.max(1, Math.min(8, Number(event.target.value) || 1))
  event.target.value = group
  setTool({ group })
}
</script>

<style scoped lang="scss">
@use './editorControls.scss' as *;
</style>
