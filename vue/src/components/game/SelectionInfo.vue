<template>
  <div class="selection-info">
    <b>{{ element.type.name }}</b>
    <div v-if="isResource(element)">{{ element.type.material }}: {{ element.stock }} ед.</div>
    <template v-else>
      <div v-if="nationName">{{ nationName }}</div>
      <div>Здоровье: {{ element.health }} / {{ element.type.maxHealth }}</div>
      <template v-if="element.type.canGather">
        <div>Вместимость: {{ element.type.carryCapacity }} ед.</div>
        <div>
          Груз: {{ element.cargo }} / {{ element.type.carryCapacity }}
          <span v-if="cargoName">({{ cargoName }})</span>
        </div>
        <div>Скорость добычи: {{ gatherSpeed }} ед./с</div>
        <div>Ресурсы: {{ gatherMaterials }}</div>
      </template>
      <div v-else-if="element.type.speed">Скорость: {{ element.type.speed }}</div>
      <div v-if="attack">
        {{ attack.mode === 'ranged' ? 'Дальний бой' : 'Ближний бой' }}: {{ attack.damage }} урона раз в
        {{ attack.interval }} с · Дальность: {{ attack.range }}
      </div>
      <div v-if="isUnit(element)">Сила: {{ element.type.strength }}</div>
      <div v-if="!element.type.canGather">Позиция: {{ Math.round(element.x) }}, {{ Math.round(element.y) }}</div>
      <div v-if="element.type.storesResources">
        <b>Содержимое склада:</b>
        <div v-for="(amount, key) in storedResources" :key="key">
          {{ RESOURCE_TYPES[key].material }}: {{ amount }} ед.
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { RESOURCE_TYPES, isResource, isUnit } from '@/game/objects.js'

const props = defineProps({
  element: { type: Object, required: true },
  nations: { type: Array, required: true },
})

const nationName = computed(() => props.nations.find((nation) => nation.id === props.element.group)?.name)
const attack = computed(() => props.element.type.attack)
const cargoName = computed(() => RESOURCE_TYPES[props.element.cargoType]?.material)
const gatherSpeed = computed(() => props.element.type.gatherAmount / props.element.type.gatherInterval)
const gatherMaterials = computed(() =>
  props.element.type.gatherResources
    .map((key) => RESOURCE_TYPES[key]?.material.toLowerCase())
    .filter(Boolean)
    .join(', '),
)
// В старых сохранениях на складе могут лежать устаревшие виды ресурсов — показываем только известные
const storedResources = computed(() =>
  Object.fromEntries(Object.entries(props.element.storedResources ?? {}).filter(([key]) => RESOURCE_TYPES[key])),
)
</script>
