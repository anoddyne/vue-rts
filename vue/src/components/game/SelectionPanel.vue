<template>
  <div class="selection-panel">
    <div class="selection-panel__info">
      <template v-if="!objects.length">
        <div>Ничего не выбрано</div>
        <BuildPanel :grid-size="gridSize" @start-build="emit('start-build', $event)" />
        <DiplomacyPanel :nations="nations" />
      </template>
      <template v-else-if="selected">
        <SelectionInfo :element="selected" :nations="nations" />
        <SpawnPanel v-if="canSpawn" :building="selected" @spawn="emit('spawn', $event)" />
        <button v-if="canDestroy" class="selection-panel__destroy" type="button" @click="confirmDestruction">
          Самоуничтожиться
        </button>
        <MarketPanel
          v-if="isOwnBuilding && selected.type.tradesResources"
          :key="selected.id"
          :building-id="selected.id"
        />
      </template>
      <template v-else>
        <b>Выбрано: {{ objects.length }}</b>
        <div v-for="(count, name) in counts" :key="name">{{ name }} × {{ count }}</div>
      </template>
    </div>
    <div class="selection-panel__hint">
      ЛКМ — выбрать, Shift+ЛКМ — добавить/убрать из выбора<br />
      Рамка — выбрать группу, Shift+рамка — добавить группу к выбору<br />
      ПКМ — идти (всем выбранным), ПКМ по чужой группе — атаковать, Shift+ПКМ — в очередь, Esc — снять выбор<br />
      ПКМ по источнику ресурса выбранным крестьянином — начать добычу<br />
      Пробел — пауза. Камера: WASD / стрелки / курсор у края / зажатое колесо, масштаб — колесо мыши<br />
      <RouterLink :to="{ name: ROUTES.INDEX }">В меню</RouterLink>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useStore } from 'vuex'
import { ROUTES } from '@/router/index.js'
import BuildPanel from './BuildPanel.vue'
import DiplomacyPanel from './DiplomacyPanel.vue'
import MarketPanel from './MarketPanel.vue'
import SelectionInfo from './SelectionInfo.vue'
import SpawnPanel from './SpawnPanel.vue'
import { PLAYER_NATION_ID } from '@/game/nations.js'
import { isBuilding, isUnit } from '@/game/objects.js'

const props = defineProps({
  objects: { type: Array, required: true },
  nations: { type: Array, default: () => [] },
  gridSize: { type: Number, required: true },
})

const store = useStore()
const emit = defineEmits(['spawn', 'start-build'])

const selected = computed(() => (props.objects.length === 1 ? props.objects[0] : null))
const isOwn = computed(() => selected.value?.group === PLAYER_NATION_ID)
const isOwnBuilding = computed(() => isOwn.value && isBuilding(selected.value))
const canSpawn = computed(() => isOwnBuilding.value && selected.value.type.spawns?.length > 0)
const canDestroy = computed(() => isOwn.value && isUnit(selected.value))

const counts = computed(() =>
  props.objects.reduce((result, object) => {
    result[object.type.name] = (result[object.type.name] || 0) + 1
    return result
  }, {}),
)

const confirmDestruction = () => {
  // Спрашиваем подтверждение, чтобы случайно не убить юнита
  if (canDestroy.value && confirm('Вы уверены, что хотите уничтожить юнита?')) {
    store.dispatch('game/destroyObject', selected.value.id)
  }
}
</script>

<style scoped lang="scss">
@use './selection' as panel;

.selection-panel {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  // Постоянная высота: при смене выбора карта над панелью не меняет размер
  flex-shrink: 0;
  box-sizing: border-box;
  height: 176px;
  padding: 8px 16px;
  border-top: 1px solid panel.$panel-border;
  background: panel.$panel-background;
  color: panel.$panel-text;

  &__info {
    flex: 0 0 48%;
    min-width: 0;
    overflow-y: auto;
  }

  &__hint {
    color: panel.$panel-muted;
    text-align: right;
    font-size: 12px;
    line-height: 1.4;
    flex: 1;
    min-width: 0;
    overflow-y: auto;
  }

  // Стили для красной кнопки самоуничтожения
  &__destroy {
    margin-top: 8px;
    padding: 4px 12px;
    background: #d6453a; // Красный цвет (опасность/удаление)
    color: white;
    border: 1px solid #ff6b5a;
    cursor: pointer;
    border-radius: 4px;

    // Эффект при наведении мыши
    &:hover {
      background: #b0352b;
    }
  }
}
</style>
