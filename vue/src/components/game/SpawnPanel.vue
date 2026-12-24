<template>
  <div class="spawn-panel">
    <PurchaseButton
      v-for="key in building.type.spawns"
      :key="key"
      :label="UNIT_TYPES[key].name"
      :cost="UNIT_TYPES[key].cost"
      @buy="emit('spawn', { buildingId: building.id, unitType: key })"
    />
  </div>
</template>

<script setup>
import PurchaseButton from './PurchaseButton.vue'
import { UNIT_TYPES } from '@/game/objects.js'

defineProps({ building: { type: Object, required: true } })
const emit = defineEmits(['spawn'])
</script>

<style scoped lang="scss">
@use './selection' as panel;

.spawn-panel {
  @include panel.purchase-row;
  margin-top: 6px;
}
</style>
