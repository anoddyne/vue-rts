<template>
  <button class="purchase-button" type="button" :disabled="!canBuy" @mousedown.prevent @click="emit('buy')">
    <span>{{ label }}</span>
    <span class="purchase-button__cost">{{ price }}</span>
    <span v-if="!canBuy" class="purchase-button__missing">Не хватает: {{ missing }}</span>
  </button>
</template>

<script setup>
import { computed } from 'vue'
import { useStore } from 'vuex'
import { PLAYER_NATION_ID } from '@/game/nations.js'
import { RESOURCE_TYPES } from '@/game/objects.js'

const props = defineProps({
  label: { type: String, required: true },
  cost: { type: Object, required: true },
})
const store = useStore()
const emit = defineEmits(['buy'])

// Стоимость и нехватка считаются только по известным видам ресурсов:
// устаревший ключ из старого сохранения не должен ронять панель.
const formatCost = (available = {}) =>
  Object.entries(props.cost)
    .filter(([key, amount]) => RESOURCE_TYPES[key] && amount > (available[key] ?? 0))
    .map(([key, amount]) => `${RESOURCE_TYPES[key].material}: ${amount - (available[key] ?? 0)}`)
    .join(' · ')

const canBuy = computed(() => store.getters['game/canAfford'](PLAYER_NATION_ID, props.cost))
const price = computed(() => formatCost())
const missing = computed(() => formatCost(store.getters['game/getNationResources'](PLAYER_NATION_ID)))
</script>

<style scoped lang="scss">
@use './selection' as panel;

.purchase-button {
  @include panel.action-button;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 4px 6px;
  font-size: 12px;
  flex: 1;
  min-width: 0;

  &:disabled {
    background: #293128;
    border-color: #485545;
    color: #929b8c;
    cursor: not-allowed;
  }

  &__cost {
    font-size: 10px;
    color: panel.$panel-muted;
  }

  &__missing {
    font-size: 10px;
    color: #e99898;
  }
}
</style>
