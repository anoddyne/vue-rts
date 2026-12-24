<template>
  <div class="editor-page">
    <EditorToolbar
      v-model:name="name"
      v-model:size="sizeInput"
      v-model:tool="tool"
      v-model:resource-stock="resourceStock"
      :grid-size="GRID_SIZE"
      :min-sections="MIN_SECTIONS"
      :max-sections="MAX_SECTIONS"
      :groups="groups"
      :resources="resources"
      :nation-names="nationNames"
      :victory="victory"
      :relations="relations"
      @resource-change="onResourceChange"
      @nation-name="onNationName"
      @victory-mode="onVictoryMode"
      @victory-goal="onVictoryGoal"
      @relation-change="onRelationChange"
      @apply-size="applySize"
      @save="saveScenario"
      @run="runScenario"
      @clear="clearObjects"
    />
    <div class="editor-page__field">
      <EditorMap
        :map="map"
        :objects="objects"
        :tool="tool"
        @paint="paintTerrain"
        @place="placeObject"
        @erase="eraseObject"
        @cancel="resetTool"
      />
      <div class="editor-page__hint">
        ЛКМ — применить инструмент, зажатая ЛКМ — красить/стирать, ПКМ — удалить объект<br />
        Камера: WASD / стрелки / курсор у края / зажатое колесо, масштаб — колесо мыши
      </div>
      <div v-if="message" class="editor-page__message">{{ message }}</div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ROUTES } from '@/router/index.js'
import { GRID_SIZE, TERRAIN_CODES, TERRAIN_TYPES, createTerrain, encodeTerrain, isWater } from '@/game/terrain.js'
import {
  RESOURCE_TYPES,
  TYPE_TABLES,
  createUnit,
  createBuilding,
  createResource,
  createResourceAmounts,
  isOccupied,
  getTypeKey,
} from '@/game/objects.js'
import { relationKey } from '@/game/nations.js'
import { createScenarioElements, createScenarioResources, restoreScenarioTerrain } from '@/game/scenarios.js'
import { saveCustomScenario, getCustomScenario } from '@/game/customScenarios.js'
import EditorMap from '@/components/editor/EditorMap.vue'
import EditorToolbar from '@/components/editor/EditorToolbar.vue'

const MIN_SECTIONS = 10
const MAX_SECTIONS = 150

const route = useRoute()
const router = useRouter()

// Размер карты задаётся в самом начале: N секций на сторону, карта N×N
const size = ref(80)
const sizeInput = ref(80)
const name = ref('Новый сценарий')
const terrain = ref(createTerrain(size.value, size.value))
const objects = ref([])
const resources = ref({})
// Политика наций: имена по группам, режим победы и отношения пар (враги по умолчанию)
const nationNames = ref({})
const victory = ref({ mode: 'destruction', goal: 500 })
const relations = ref({})
const editId = ref(null)
let terrainEdited = false
const message = ref(null)
let messageTimer = 0

const tool = ref({ kind: 'terrain', value: TERRAIN_TYPES.WATER, brush: 1, group: 1 })
// Запас нового месторождения: пусто — запас типа по умолчанию
const resourceStock = ref(null)

const map = computed(() => ({
  width: size.value * GRID_SIZE,
  height: size.value * GRID_SIZE,
  gridSize: GRID_SIZE,
  terrain: terrain.value,
}))

// Группы для таблицы ресурсов: группа 1 и все группы с объектами
const groups = computed(() => {
  const set = new Set(objects.value.filter((element) => element.group).map((element) => element.group))
  set.add(1)
  return [...set].sort((a, b) => a - b)
})

// Группы, у которых заданы стартовые ресурсы, но нет склада: такие ресурсы не попадут в игру
const groupsWithoutWarehouse = computed(() => {
  const warehouses = new Set(
    objects.value.filter((element) => element.group && element.type?.storesResources).map((element) => element.group),
  )
  return groups.value.filter(
    (group) => !warehouses.has(group) && Object.values(resources.value[group] ?? {}).some((amount) => amount > 0),
  )
})

const warehouseWarning = computed(() =>
  groupsWithoutWarehouse.value.length
    ? `У групп ${groupsWithoutWarehouse.value.join(', ')} нет склада — стартовые ресурсы не попадут в игру`
    : null,
)

// Запас месторождения относится к выбранному типу: при смене типа возвращаем значение по умолчанию
watch(
  () => tool.value.value,
  () => {
    if (tool.value.kind === 'resource') resourceStock.value = null
  },
)

const flash = (text) => {
  message.value = text
  window.clearTimeout(messageTimer)
  messageTimer = window.setTimeout(() => {
    message.value = null
  }, 2500)
}

// Кисть красит квадрат brush×brush клеток с центром в указанной
const paintTerrain = ({ col, row }) => {
  const brush = tool.value.brush
  const from = -Math.floor((brush - 1) / 2)
  const to = brush - 1 + from
  const code =
    tool.value.value === TERRAIN_TYPES.WATER ? TERRAIN_CODES[TERRAIN_TYPES.WATER] : TERRAIN_CODES[TERRAIN_TYPES.GRASS]
  const { cols, rows, cells } = terrain.value
  for (let dy = from; dy <= to; dy++) {
    for (let dx = from; dx <= to; dx++) {
      const targetCol = col + dx
      const targetRow = row + dy
      if (targetCol < 0 || targetRow < 0 || targetCol >= cols || targetRow >= rows) continue
      const index = targetRow * cols + targetCol
      if (cells[index] === code) continue
      cells[index] = code
      terrainEdited = true
    }
  }
}

const placeObject = ({ x, y }) => {
  const current = tool.value
  const type = TYPE_TABLES[current.kind]?.[current.value]
  if (!type) return
  // Плавающий юнит может стоять на воде, остальное размещается только на суше.
  // У зданий ни один угол квадратного основания не должен задевать воду — как при стройке в игре
  const inflation = current.kind === 'building' ? type.size / 2 : 0
  if (isWater(map.value, x, y, inflation) && !type.canSwim) {
    flash('Нельзя размещать на воде')
    return
  }
  // Юниты и месторождения круглые, здания — квадратные
  const radius = type.radius ?? type.size / 2
  if (isOccupied(x, y, radius, objects.value)) {
    flash('Место занято другим объектом')
    return
  }
  const element =
    current.kind === 'unit'
      ? createUnit(type, x, y, current.group)
      : current.kind === 'building'
        ? createBuilding(type, x, y, current.group)
        : createResource(current.value, x, y, resourceStock.value ?? undefined)
  objects.value.push(element)
}

// Объект под точкой: юниты и месторождения — круг радиуса с запасом, здания — квадратное основание
const findElementAt = (x, y, elements) => {
  for (let index = elements.length - 1; index >= 0; index--) {
    const element = elements[index]
    if (element.kind !== 'building') {
      if (Math.hypot(element.x - x, element.y - y) < element.type.radius + 4) return element
      continue
    }
    const half = element.type.size / 2
    if (Math.abs(element.x - x) <= half && Math.abs(element.y - y) <= half) return element
  }
  return null
}

const eraseObject = ({ x, y }) => {
  const element = findElementAt(x, y, objects.value)
  if (!element) return
  objects.value = objects.value.filter((item) => item !== element)
}

const onResourceChange = ({ group, key, value }) => {
  const current = resources.value[group] ?? createResourceAmounts()
  resources.value = { ...resources.value, [group]: { ...current, [key]: value } }
}

// Политика наций: имя, режим победы и отношение пары
const onNationName = ({ group, value }) => {
  nationNames.value = { ...nationNames.value, [group]: value }
}

const onVictoryMode = (mode) => {
  victory.value = { ...victory.value, mode }
}

const onVictoryGoal = (value) => {
  victory.value = { ...victory.value, goal: Math.max(1, Math.floor(Number(value) || 1)) }
}

const onRelationChange = ({ a, b, relation }) => {
  relations.value = { ...relations.value, [relationKey(a, b)]: relation }
}

const resetTool = () => {
  tool.value = { kind: 'terrain', value: TERRAIN_TYPES.GRASS, brush: 1, group: tool.value.group }
}

const applySize = () => {
  const next = Math.max(MIN_SECTIONS, Math.min(MAX_SECTIONS, Number(sizeInput.value) || size.value))
  sizeInput.value = next
  if (next === size.value) return
  // Предупреждение нужно и без объектов: перестройка стирает нарисованную местность
  if (
    (objects.value.length || terrainEdited) &&
    !confirm('Карта будет перестроена. Местность сотрётся, объекты вне новых границ удалятся. Продолжить?')
  ) {
    sizeInput.value = size.value
    return
  }
  size.value = next
  terrain.value = createTerrain(next, next)
  terrainEdited = false
  const half = (next * GRID_SIZE) / 2
  objects.value = objects.value.filter((element) => Math.abs(element.x) <= half && Math.abs(element.y) <= half)
}

const clearObjects = () => {
  if (!objects.value.length) return
  if (!confirm('Убрать все объекты с карты?')) return
  objects.value = []
}

// Объекты мира → строки [kind, TYPE_KEY, x, y, group] для хранения сценария
// (getTypeKey знает все виды объектов; у месторождений вместо группы — запас)
const toScenarioRow = (element) =>
  element.kind === 'resource'
    ? ['resource', getTypeKey(element), Math.round(element.x), Math.round(element.y), element.stock]
    : [element.kind, getTypeKey(element), Math.round(element.x), Math.round(element.y), element.group]

const buildScenario = () => ({
  id: editId.value,
  name: name.value.trim() || 'Сценарий без имени',
  description: `Карта ${size.value}×${size.value} секций, объектов: ${objects.value.length}`,
  n: size.value,
  gridSize: GRID_SIZE,
  terrain: {
    cols: terrain.value.cols,
    rows: terrain.value.rows,
    codes: encodeTerrain(terrain.value),
  },
  objects: objects.value.map(toScenarioRow),
  // Только текущие группы и известные виды ресурсов: старые записи и устаревший ключ food не переезжают в сценарий
  resources: Object.fromEntries(
    groups.value.map((group) => [
      group,
      Object.fromEntries(Object.keys(RESOURCE_TYPES).map((key) => [key, resources.value[group]?.[key] ?? 0])),
    ]),
  ),
  // Нации: группы с объектами карты; пустое имя заменяется «Нация N»
  nations: groups.value.map((group) => ({
    id: group,
    name: (nationNames.value[group] ?? '').trim() || `Нация ${group}`,
  })),
  victory:
    victory.value.mode === 'economy' ? { mode: 'economy', goal: victory.value.goal } : { mode: victory.value.mode },
  relations: JSON.parse(JSON.stringify(relations.value)),
})

const saveScenario = () => {
  const id = saveCustomScenario(buildScenario())
  if (!id) {
    flash('Не удалось сохранить сценарий (хранилище недоступно)')
    return null
  }
  editId.value = id
  flash(warehouseWarning.value ? `Сценарий сохранён. ${warehouseWarning.value}` : 'Сценарий сохранён')
  return id
}

const runScenario = () => {
  if (warehouseWarning.value && !confirm(`${warehouseWarning.value}. Запустить сценарий?`)) return
  const id = saveScenario()
  if (!id) return
  router.push({ name: ROUTES.GAME, query: { scenario: id } })
}

// Редактирование существующего сценария: /editor?id=custom-...
const getScenarioForEdit = (id) => (typeof id === 'string' ? getCustomScenario(id) : null)

const loadScenario = (id) => {
  const scenario = getScenarioForEdit(id)
  if (!scenario) return
  editId.value = scenario.id
  name.value = scenario.name
  size.value = scenario.n
  sizeInput.value = scenario.n
  terrain.value = restoreScenarioTerrain(scenario)
  terrainEdited = false
  objects.value = createScenarioElements(scenario.objects)
  const set = new Set(objects.value.filter((element) => element.group).map((element) => element.group))
  set.add(1)
  resources.value = createScenarioResources(scenario.resources, set)
  nationNames.value = Object.fromEntries((scenario.nations ?? []).map((nation) => [nation.id, nation.name]))
  victory.value = {
    mode: scenario.victory?.mode ?? 'destruction',
    goal: scenario.victory?.goal ?? 500,
  }
  relations.value = { ...(scenario.relations ?? {}) }
}

const applyRoute = () => {
  if (route.query.id) loadScenario(route.query.id)
}

onMounted(() => applyRoute())
watch(
  () => route.query.id,
  () => applyRoute(),
)
</script>

<style scoped lang="scss">
.editor-page {
  position: fixed;
  inset: 0;
  display: flex;
}

.editor-page__field {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1;
}

.editor-page__hint {
  flex-shrink: 0;
  padding: 8px 16px;
  border-top: 1px solid #66805b;
  background: #1b2719;
  color: #b9cba5;
  font-size: 12px;
  text-align: center;
}

.editor-page__message {
  position: absolute;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  padding: 6px 18px;
  border: 1px solid #ffe08a;
  background: rgba(27, 39, 25, 0.9);
  color: #ffe08a;
  pointer-events: none;
}
</style>
