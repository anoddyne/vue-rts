<template>
  <div class="build-panel">
    <span>Строительство:</span>
    <PurchaseButton
      v-for="option in buildOptions"
      :key="option.key"
      :label="option.label"
      :cost="option.cost"
      @buy="emit('start-build', option.key)"
    />
  </div>
</template>

<script setup>
import { computed } from 'vue'
import PurchaseButton from './PurchaseButton.vue'
import { BUILDING_TYPES } from '@/game/objects.js'

const props = defineProps({ gridSize: { type: Number, required: true } })
const emit = defineEmits(['start-build'])

const BUILD_KEYS = ['HOUSE', 'TOWER', 'WAREHOUSE', 'MARKET']
// Сетка может прийти позже монтирования, поэтому размеры зданий считаем в computed
const buildOptions = computed(() =>
  BUILD_KEYS.map((key) => {
    const { name, size, cost } = BUILDING_TYPES[key]
    const sections = size / props.gridSize
    return { key, cost, label: `${name} (${sections}×${sections})` }
  }),
)
</script>

<style scoped lang="scss">
@use './selection' as panel;

.build-panel {
  @include panel.purchase-row;
  margin-top: 10px;
}
</style>
