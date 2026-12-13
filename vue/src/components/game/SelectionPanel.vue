<template>
  <div class="selection-panel">
    <div class="selection-panel__info">
      <template v-if="!objects.length">
        <div>Ничего не выбрано</div>
        <div class="selection-panel__build">
          <span>Строительство:</span>
          <button v-for="option in buildOptions" :key="option.key" type="button"
            :disabled="!canBuy(PLAYER_NATION_ID, BUILDING_TYPES[option.key].cost)" @mousedown.prevent
            @click="emit('start-build', option.key)">
            <span>{{ option.label }}</span>
            <span class="purchase-cost">
              {{ formatCost(BUILDING_TYPES[option.key].cost) }}
            </span>
            <span v-if="!canBuy(PLAYER_NATION_ID, BUILDING_TYPES[option.key].cost)" class="purchase-missing">
              Не хватает:
              {{ missingResources(PLAYER_NATION_ID, BUILDING_TYPES[option.key].cost) }}
            </span>
          </button>
        </div>
        <div class="selection-panel__diplomacy">
          <span>Дипломатия:</span>
          <div v-for="nation in otherNations" :key="nation.id" class="selection-panel__nation">
            <span>{{ nation.name }} - {{ relationLabel(nation.id) }}</span>
            <button @mousedown.prevent @click="diplomacyAction(nation.id)">
              {{ relationWith(nation.id) === 'ally' ? 'Объявить врагом' : 'Предложить союз' }}
            </button>
          </div>
        </div>
      </template>
      <template v-else-if="objects.length === 1 && isResource(objects[0])">
        <b>{{ objects[0].type.name }}</b>
        <div>{{ objects[0].type.material }}: {{ objects[0].stock }} ед.</div>
      </template>
      <template v-else-if="objects.length === 1">
        <b>{{ objects[0].type.name }}</b>
        <div v-if="nationName">{{ nationName }}</div>
        <div>Здоровье: {{ objects[0].health }} / {{ objects[0].type.maxHealth }}</div>
        <div v-if="objects[0].type.spawns?.length" class="selection-panel__spawn">
          <button v-for="key in objects[0].type.spawns" :key="key" type="button"
            :disabled="!canBuy(objects[0].group, UNIT_TYPES[key].cost)" @mousedown.prevent @click="emit('spawn', {
              buildingId: objects[0].id,
              unitType: key
            })">
            <span>{{ UNIT_TYPES[key].name }}</span>
            <span class="purchase-cost">
              {{ formatCost(UNIT_TYPES[key].cost) }}
            </span>
            <span v-if="!canBuy(objects[0].group, UNIT_TYPES[key].cost)" class="purchase-missing">
              Не хватает:
              {{ missingResources(objects[0].group, UNIT_TYPES[key].cost) }}
            </span>
          </button>
        </div>

        <!-- Характеристики персонажа-добытчика -->
        <template v-if="objects[0].type.canGather">
          <div>
            Вместимость: {{ objects[0].type.carryCapacity }} ед.
          </div>

          <div>
            Груз: {{ objects[0].cargo }} / {{ objects[0].type.carryCapacity }}
            <span v-if="objects[0].cargoType">
              ({{ RESOURCE_TYPES[objects[0].cargoType].material }})
            </span>
          </div>

          <div>
            Скорость добычи:
            {{ objects[0].type.gatherAmount / objects[0].type.gatherInterval }} ед./с
          </div>

          <div>
            Ресурсы:
            {{objects[0].type.gatherResources
              .map(key => RESOURCE_TYPES[key].material.toLowerCase())
              .join(', ')}}
          </div>
        </template>

        <!-- Скорость передвижения остальных персонажей -->
        <div v-if="objects[0].type.speed && !objects[0].type.canGather">
          Скорость: {{ objects[0].type.speed }}
        </div>

        <!-- Характеристики атаки -->
        <div v-if="objects[0].type.attack">
          {{ objects[0].type.attack.mode === 'ranged' ? 'Дальний бой' : 'Ближний бой' }}:
          {{ objects[0].type.attack.damage }} урона раз в
          {{ objects[0].type.attack.interval }} с
          · Дальность: {{ objects[0].type.attack.range }}
        </div>

        <!-- Сила персонажа -->
        <div v-if="objects[0].kind === 'unit'">
          Сила: {{ objects[0].type.strength }}
        </div>

        <!-- Координаты остальных объектов -->
        <div v-if="!objects[0].type.canGather">
          Позиция: {{ Math.round(objects[0].x) }}, {{ Math.round(objects[0].y) }}
        </div>

        <!-- Кнопка самоуничтожения. Показывается только для юнитов. -->
        <button v-if="objects[0].kind === 'unit'" class="btn-destroy" @click="handleSelfDestruct(objects[0].id)">
          Самоуничтожиться
        </button>
        <div v-if="objects[0].type.storesResources">
          <b>Содержимое склада:</b>
          <div v-for="(amount, key) in objects[0].storedResources" :key="key">
            {{ RESOURCE_TYPES[key].material }}: {{ amount }} ед.
          </div>
        </div>
        <MarketPanel v-if="objects[0].type.tradesResources && objects[0].group === PLAYER_NATION_ID" :key="objects[0].id" :building-id="objects[0].id" />
      </template>
      <template v-else>
        <b>Выбрано: {{ objects.length }}</b>
        <div v-for="(count, name) in counts" :key="name">{{ name }} × {{ count }}</div>
      </template>
    </div>
    <div class="selection-panel__hint">
      ЛКМ — выбрать, Shift+ЛКМ — добавить/убрать из выбора<br>
      Рамка — выбрать группу, Shift+рамка — добавить группу к выбору<br>
      ПКМ — идти (всем выбранным), ПКМ по чужой группе — атаковать, Shift+ПКМ — в очередь, Esc — снять выбор<br>
      ПКМ по источнику ресурса выбранным крестьянином — начать добычу<br>
      Пробел — пауза. Камера: WASD / стрелки / курсор у края / зажатое колесо, масштаб — колесо мыши<br>
      <RouterLink :to="{ name: $routes.INDEX }">В меню</RouterLink>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import MarketPanel from './MarketPanel.vue'
import { RESOURCE_TYPES, UNIT_TYPES, BUILDING_TYPES, isResource } from '@/game/objects.js'
import { PLAYER_NATION_ID } from '@/game/nations.js'

const props = defineProps({
  objects: { type: Array, required: true },
  nations: { type: Array, default: () => [] },
  gridSize: { type: Number, required: true },
})

// Имя нации выбранного объекта
const nationName = computed(() => {
  const nation = props.nations.find(nation => nation.id === props.objects[0]?.group)
  return nation ? nation.name : null
})

// Дипломатия: все нации, кроме нации игрока, их отношения и действия политики
const otherNations = computed(() => props.nations.filter(nation => nation.id !== PLAYER_NATION_ID))
const relationWith = (nationId) => store.getters['game/getRelation'](PLAYER_NATION_ID, nationId)
const relationLabel = (nationId) => relationWith(nationId) === 'ally' ? 'Союзник' : 'Враг'
const diplomacyAction = (nationId) => {
  store.dispatch(
    relationWith(nationId) === 'ally' ? 'game/declareEnemy' : 'game/proposeAlliance',
    nationId,
  )
}

const emit = defineEmits(['spawn', 'start-build'])
// Импортируем хранилище (Store), чтобы иметь доступ к экшенам игры
import { useStore } from 'vuex'
const store = useStore()

// Здания, доступные для строительства: название и размер берутся из BUILDING_TYPES
const BUILD_KEYS = ['HOUSE', 'TOWER', 'WAREHOUSE', 'MARKET']
const buildOptions = BUILD_KEYS.map(key => {
  const type = BUILDING_TYPES[key]
  const sections = type.size / props.gridSize
  return { key, label: `${type.name} (${sections}×${sections})` }
})

// Проверка достаточности ресурсов
const canBuy = (nationId, cost) => {
  return store.getters['game/canAfford'](nationId, cost)
}

// Формирование текстового описания стоимости
const formatCost = (cost) => {
  return Object.entries(cost ?? {})
    .filter(([key, amount]) => amount > 0)
    .map(([key, amount]) =>
      `${RESOURCE_TYPES[key].material}: ${amount}`
    )
    .join(' · ')
}
// Определение недостающих ресурсов
const missingResources = (nationId, cost) => {
  const resources =
    store.getters['game/getNationResources'](nationId)

  return Object.entries(cost ?? {})
    .filter(([key, amount]) => amount > (resources[key] ?? 0))
    .map(([key, amount]) => {
      const missing = amount - (resources[key] ?? 0)
      return `${RESOURCE_TYPES[key].material}: ${missing}`
    })
    .join(' · ')
}
// Функция для обработки нажатия на кнопку самоуничтожения
const handleSelfDestruct = (unitId) => {
  // Спрашиваем подтверждение, чтобы случайно не убить юнита
  if (confirm('Вы уверены, что хотите уничтожить юнита?')) {
    // Вызываем экшен destroyObject из модуля game, передавая ID юнита
    store.dispatch('game/destroyObject', unitId)
  }
}

const counts = computed(() => props.objects.reduce((result, object) => {
  result[object.type.name] = (result[object.type.name] || 0) + 1
  return result
}, {}))
</script>

<style scoped lang="scss">
// Общий вид кнопок панели: спавн юнитов из зданий и выбор постройки
%panel-button {
  padding: 4px 12px;
  border: 1px solid #66805b;
  background: #243421;
  color: #f0f4e7;
  cursor: pointer;

  &:hover {
    background: #354c2e;
  }
}

.selection-panel {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  // Постоянная высота: при смене выбора карта над панелью не меняет размер
  flex-shrink: 0;
  box-sizing: border-box;
  height: 176px;
  padding: 8px 16px;
  border-top: 1px solid #66805b;
  background: #1b2719;
  color: #f0f4e7;

  &__info {
    flex: 0 0 48%;
    min-width: 0;
    overflow-y: auto;
  }

  &__spawn {
    display: flex;
    gap: 8px;
    margin-top: 6px;

    button {
      @extend %panel-button;
    }
  }

  &__hint {
    color: #b9cba5;
    text-align: right;
    font-size: 12px;
    line-height: 1.4;
    flex: 1;
    min-width: 0;
    overflow-y: auto;
  }

  &__build {
    display: flex;
    gap: 8px;
    margin-top: 10px;
    align-items: center;

    button {
      @extend %panel-button;
    }
  }

  &__diplomacy {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 10px;

    .selection-panel__nation {
      display: flex;
      gap: 8px;
      align-items: center;

      span:first-child {
        min-width: 130px;
      }
    }

    button {
      @extend %panel-button;
    }
  }
}

// Стили для красной кнопки самоуничтожения
.btn-destroy {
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

// Оформление кнопок покупки персонажей и зданий
.selection-panel__build,
.selection-panel__spawn {
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 5px;

  button {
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
  }
}

// Стоимость создания объекта
.purchase-cost {
  font-size: 10px;
  color: #b9cba5;
}

.purchase-missing {
  font-size: 10px;
  color: #e99898;
}
</style>
