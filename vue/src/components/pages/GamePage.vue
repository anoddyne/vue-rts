<template>
  <div class="game-page">
    <GameMap :build-mode="buildMode" @build-here="onBuildHere" @tick="delta => store.dispatch('game/tick', delta)"
      @background-click="clearSelection" @cancel="clearSelection"
      @select-area="area => store.dispatch('game/selectArea', area)"
      @command="point => store.dispatch('game/commandSelected', point)" @toggle-pause="togglePause">
      <template v-for="object in objects" :key="object.id">
        <GameBuilding v-if="isBuilding(object)" :building="object" :grid-size="map.gridSize"
          :selected="isSelected(object.id)" @select="event => select(object.id, event)" />
        <GameResource v-else-if="isResource(object)" :resource="object" :grid-size="map.gridSize"
          :selected="isSelected(object.id)" @select="event => select(object.id, event)" />
        <GameUnit v-else :unit="object" :grid-size="map.gridSize" :selected="isSelected(object.id)"
          :waypoints="waypointsById[object.id] || []" @select="event => select(object.id, event)" />
      </template>
    </GameMap>

    <div class="game-page__resources">
      <div v-for="(groupResources, group) in resources" :key="group" class="game-page__resources-group">
        <span class="game-page__resources-dot" :style="{ background: getGroupColor(Number(group)) }" />

        <span class="game-page__resources-name">
          {{ nationNameOf(Number(group)) }}
        </span>

        <span v-for="(value, key) in groupResources" :key="key" class="game-page__resources-value">
          {{ RESOURCE_TYPES[key].material }}: {{ value }}
        </span>
      </div>
    </div>
    <div v-if="paused" class="game-page__pause">Пауза — пробел, чтобы продолжить</div>
    <div class="game-page__buttons">
      <button type="button" class="game-page__overlay-button" @mousedown.prevent @click="openSaveMenu">
        Сохранить
      </button>
      <button type="button" class="game-page__overlay-button" @mousedown.prevent @click="togglePause">
        {{ paused ? 'Продолжить' : 'Пауза' }}
      </button>
    </div>
    <div v-if="gameOver" class="game-page__gameover">
      <div class="game-page__gameover-card">
        <h2>
          {{ gameOver.winner
            ? `Победила ${nationNameOf(gameOver.winner)}`
            : 'Ничья' }}
        </h2>
        <p>Игровой сеанс завершён.</p>
        <h3 class="game-page__statistics-title">
          Статистика игрового сеанса
        </h3>
        <div class="game-page__statistics-wrapper">
          <table class="game-page__statistics-table">
            <thead>
              <tr>
                <th>Показатель</th>
                <th v-for="nation in nations" :key="nation.id">
                  <div class="game-page__statistics-nation">
                    <span class="game-page__resources-dot" :style="{ background: getGroupColor(nation.id) }" />
                    {{ nation.name }}
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in statisticsRows" :key="row.label">
                <td>{{ row.label }}</td>
                <td v-for="nation in nations" :key="nation.id">
                  {{ getStatisticValue(nation.id, row) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="game-page__gameover-actions">
          <button type="button" @click="restart">Заново</button>
          <RouterLink :to="{ name: $routes.INDEX }">
            В меню
          </RouterLink>
        </div>
      </div>
    </div>
    <SaveMenu v-if="saveMenuOpen" @close="closeSaveMenu" />
    <SelectionPanel :objects="selected" :nations="nations" @spawn="payload => store.dispatch('game/spawn', payload)"
      @start-build="startBuildingMode" />
  </div>
</template>

<script setup>
import { computed, onMounted, watch, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'
import GameMap from '@/components/game/GameMap.vue'
import GameUnit from '@/components/game/GameUnit.vue'
import GameBuilding from '@/components/game/GameBuilding.vue'
import GameResource from '@/components/game/GameResource.vue'
import SaveMenu from '@/components/game/SaveMenu.vue'
import SelectionPanel from '@/components/game/SelectionPanel.vue'
import { isBuilding, isResource, getGroupColor, RESOURCE_TYPES } from '@/game/objects.js'
import { getScenario } from '@/game/scenarios.js'

const route = useRoute()
const store = useStore()
const map = computed(() => store.getters['game/getMap'])
const objects = computed(() => store.getters['game/getDrawOrder'])
const selected = computed(() => store.getters['game/getSelected'])
const paused = computed(() => store.getters['game/isPaused'])
const gameOver = computed(() => store.getters['game/getGameOver'])
const statistics = computed(() => store.getters['game/getStatistics'])
const nations = computed(() => store.getters['game/getNations'])
const scenarioId = computed(() => store.getters['game/getScenarioId'])
const statisticsRows = [
  {
    label: 'Добыто древесины',
    resource: 'wood',
  },
  {
    label: 'Добыто камня',
    resource: 'stone',
  },
  {
    label: 'Добыто руды',
    resource: 'ore',
  },
  {
    label: 'Добыто золота',
    resource: 'gold',
  },
  {
    label: 'Уничтожено персонажей',
    key: 'destroyedUnits',
  },
  {
    label: 'Уничтожено зданий',
    key: 'destroyedBuildings',
  },
]
// Получение значения показателя для конкретной нации
const getStatisticValue = (nationId, row) => {
  const nationStatistics = statistics.value?.[nationId]
  if (!nationStatistics) return 0
  if (row.resource) {
    return nationStatistics.gatheredResources?.[row.resource] ?? 0
  }
  return nationStatistics[row.key] ?? 0
}

// Текущие запасы ресурсов на всех складах каждой нации
const resources = computed(() => {
  const result = {}

  for (const nation of nations.value) {
    result[nation.id] =
      store.getters['game/getNationResources'](nation.id)
  }

  return result
})

const waypointsById = computed(() => {
  const points = {}
  store.getters['game/getElements'].forEach(element => {
    points[element.id] = store.getters['game/getWaypoints'](element.id)
  })
  return points
})
const isSelected = (id) => store.getters['game/isSelected'](id)

// Shift+клик — добавить/убрать объект из выбора; Shift+клик по фону выбор не сбрасывает
const select = (id, event) => store.dispatch('game/select', {
  id,
  additive: Boolean(event?.shiftKey),
})
const clearSelection = (event) => {
  if (event?.shiftKey) return
  buildMode.value = null // Esc и клик по фону также отменяют режим стройки
  store.dispatch('game/clearSelection')
}
const togglePause = () => store.dispatch('game/togglePause')

// Имя нации по её идентификатору
const nationNameOf = (id) => store.getters['game/getNation'](id)?.name ?? `Группа ${id}`

const buildMode = ref(null)

const startBuildingMode = (type) => {
  buildMode.value = type
}

const onBuildHere = ({ type, x, y }) => {
  store.dispatch('game/build', { buildingType: type, x, y })
  buildMode.value = null // Выключаем режим стройки после клика
}

// Сценарий приходит из меню параметром /game?scenario=..., сохранение — /game?load=0
const startScenario = (id) => {
  if (typeof id === 'string' && getScenario(id)) store.dispatch('game/start', id)
}
const applyRoute = () => {
  const loadSlot = route.query.load
  if (loadSlot !== undefined && !Number.isNaN(Number(loadSlot))) {
    store.dispatch('game/load', Number(loadSlot))
    return
  }
  startScenario(route.query.scenario)
}
const restart = () => startScenario(scenarioId.value)

// Меню сохранений ставит игру на паузу, чтобы мир не менялся во время записи слота
const saveMenuOpen = ref(false)
const openSaveMenu = () => {
  if (!paused.value) togglePause()
  saveMenuOpen.value = true
}
const closeSaveMenu = () => {
  saveMenuOpen.value = false
}

onMounted(() => applyRoute())
watch(() => [route.query.scenario, route.query.load], () => applyRoute())
</script>

<style scoped lang="scss">
// Общий вид кнопок интерфейса поверх карты: бейдж паузы, кнопки паузы и сохранения
%overlay-button {
  padding: 6px 18px;
  border: 1px solid #66805b;
  color: #f0f4e7;
}

.game-page {
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
}

.game-page__resources {
  position: absolute;
  top: 16px;
  left: 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 12px;
  border: 1px solid #66805b;
  background: rgba(27, 39, 25, 0.9);
  color: #f0f4e7;
  font-size: 13px;
  pointer-events: none;
}

.game-page__resources-group {
  display: flex;
  gap: 10px;
  align-items: center;
}

.game-page__resources-dot {
  flex-shrink: 0;
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.game-page__resources-name {
  min-width: 100px;
  font-weight: 600;
}

.game-page__resources-value {
  white-space: nowrap;
}

.game-page__pause {
  @extend %overlay-button;

  position: absolute;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(27, 39, 25, 0.9);
  pointer-events: none;
}

.game-page__buttons {
  position: absolute;
  top: 16px;
  right: 16px;
  display: flex;
  gap: 8px;
}

.game-page__overlay-button {
  @extend %overlay-button;

  background: rgba(27, 39, 25, 0.9);
  cursor: pointer;

  &:hover {
    background: #354c2e;
  }
}

.game-page__gameover {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(15, 22, 14, 0.72);
}

.game-page__gameover-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 28px 40px;
  border: 1px solid #66805b;
  background: #1b2719;
  color: #f0f4e7;
  text-align: center;
  max-width: 94vw;
  max-height: 90vh;
  box-sizing: border-box;
  overflow-y: auto;

  h2 {
    margin: 0;
  }

  p {
    margin: 0 0 8px;
    color: #b9cba5;
  }
}

.game-page__gameover-actions {
  display: flex;
  gap: 12px;
  align-items: center;

  button {
    @extend %overlay-button;

    background: #243421;

    &:hover {
      background: #354c2e;
    }
  }

  a {
    color: #ffe08a;
  }
}

// Заголовок итоговой статистики
.game-page__statistics-title {
  margin: 12px 0 6px;
  color: #ffe08a;
  font-size: 19px;
  font-weight: 600;
}

// Контейнер таблицы с горизонтальной прокруткой
.game-page__statistics-wrapper {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  overflow-x: auto;
  margin-bottom: 16px;
  border: 1px solid #66805b;
}

// Таблица статистики игрового сеанса
.game-page__statistics-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;

  th,
  td {
    padding: 12px 16px;
    border: 1px solid #485b40;
    text-align: center;
    white-space: nowrap;
  }

  th {
    background: #354c2e;
    color: #f0f4e7;
    font-weight: 600;
  }

  td {
    background: #243421;
    color: #f0f4e7;
    font-variant-numeric: tabular-nums;
  }

  th:first-child,
  td:first-child {
    text-align: left;
    color: #b9cba5;
  }

  tbody tr:nth-child(even) td {
    background: #2b3d27;
  }

  tbody tr:hover td {
    background: #354c2e;
  }
}

// Название нации с её игровым цветом
.game-page__statistics-nation {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
</style>
