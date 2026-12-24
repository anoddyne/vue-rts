<template>
  <div class="diplomacy-panel">
    <span>Дипломатия:</span>
    <div v-for="nation in otherNations" :key="nation.id" class="diplomacy-panel__nation">
      <span>{{ nation.name }} - {{ nation.isAlly ? 'Союзник' : 'Враг' }}</span>
      <button type="button" @mousedown.prevent @click="changeRelation(nation)">
        {{ nation.isAlly ? 'Объявить врагом' : 'Предложить союз' }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useStore } from 'vuex'
import { PLAYER_NATION_ID } from '@/game/nations.js'

const props = defineProps({ nations: { type: Array, required: true } })
const store = useStore()

const otherNations = computed(() =>
  props.nations
    .filter((nation) => nation.id !== PLAYER_NATION_ID)
    .map(({ id, name }) => ({
      id,
      name,
      isAlly: store.getters['game/getRelation'](PLAYER_NATION_ID, id) === 'ally',
    })),
)

const changeRelation = (nation) => {
  store.dispatch(nation.isAlly ? 'game/declareEnemy' : 'game/proposeAlliance', nation.id)
}
</script>

<style scoped lang="scss">
@use './selection' as panel;

.diplomacy-panel {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 10px;

  &__nation {
    display: flex;
    gap: 8px;
    align-items: center;

    span {
      min-width: 130px;
    }

    button {
      @include panel.action-button;
    }
  }
}
</style>
