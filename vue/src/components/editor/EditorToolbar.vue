<template>
  <aside class="editor-toolbar">
    <section class="editor-toolbar__section">
      <label class="editor-toolbar__label" for="editor-name">Название сценария</label>
      <input
          id="editor-name"
          type="text"
          :value="name"
          @input="emit('update:name', $event.target.value)"
      >
    </section>

    <section class="editor-toolbar__section">
      <label class="editor-toolbar__label" for="editor-size">Размер карты (секций на сторону)</label>
      <div class="editor-toolbar__row">
        <input
            id="editor-size"
            type="number"
            :min="MIN_SECTIONS"
            :max="MAX_SECTIONS"
            :value="size"
            @input="emit('update:size', Number($event.target.value))"
        >
        <button type="button" @click="emit('apply-size')">Перестроить</button>
      </div>
      <p class="editor-toolbar__note">
        Карта N×N секций по {{ gridSize }} единиц: сейчас {{ size }}×{{ size }}.
        Перестройка стирает местность и убирает объекты вне границ.
      </p>
    </section>

    <section class="editor-toolbar__section">
      <h3>Инструменты</h3>

      <h4>Местность</h4>
      <div class="editor-toolbar__row">
        <button
            v-for="type in TERRAIN_TYPES"
            :key="type"
            type="button"
            :class="{ 'editor-toolbar__active': isActive('terrain', type) }"
            @click="setTool({ kind: 'terrain', value: type })"
        >
          {{ TERRAIN_LABELS[type] }}
        </button>
      </div>
      <div class="editor-toolbar__row editor-toolbar__brush">
        <span>Кисть:</span>
        <button
            v-for="brush in BRUSHES"
            :key="brush"
            type="button"
            :class="{ 'editor-toolbar__active': tool.kind === 'terrain' && tool.brush === brush }"
            @click="setTool({ kind: 'terrain', brush })"
        >
          {{ brush }}×{{ brush }}
        </button>
      </div>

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
      <div class="editor-toolbar__grid">
        <button
            v-for="(type, key) in BUILDING_TYPES"
            :key="key"
            type="button"
            :class="{ 'editor-toolbar__active': isActive('building', key) }"
            @click="setTool({ kind: 'building', value: key })"
        >
          {{ type.name }} ({{ type.size / gridSize }}×{{ type.size / gridSize }})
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

      <div class="editor-toolbar__row editor-toolbar__group">
        <label :for="`editor-group`">Группа:</label>
        <input
            id="editor-group"
            type="number"
            min="1"
            max="8"
            :value="tool.group"
            :disabled="!placesWithGroup"
            @input="onGroupChange"
        >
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

    <section class="editor-toolbar__section">
      <h3>Начальные ресурсы</h3>
      <div v-for="group in groups" :key="group" class="editor-toolbar__resources">
        <span class="editor-toolbar__dot" :style="{ background: getGroupColor(group) }">Группа {{ group }}</span>
        <div class="editor-toolbar__resource-grid">
          <label v-for="(label, key) in RESOURCE_LABELS" :key="key" class="editor-toolbar__resource">
            {{ label }}
            <input
                type="number"
                min="0"
                :value="resources[group]?.[key] ?? 0"
                @input="emit('resource-change', { group, key, value: Math.max(0, Number($event.target.value) || 0) })"
            >
          </label>
        </div>
      </div>
    </section>

    <section class="editor-toolbar__section">
      <h3>Нации</h3>
      <div v-for="group in groups" :key="group" class="editor-toolbar__nation">
        <span class="editor-toolbar__dot" :style="{ background: getGroupColor(group) }">Группа {{ group }}</span>
        <input
            type="text"
            :placeholder="`Нация ${group}`"
            :value="nationNames[group] ?? ''"
            @input="emit('nation-name', { group, value: $event.target.value })"
        >
      </div>
      <p class="editor-toolbar__note">Имя нации на карте и в дипломатии; пустое — «Нация N».</p>
    </section>

    <section class="editor-toolbar__section">
      <h3>Условия победы</h3>
      <div class="editor-toolbar__grid">
        <button
            v-for="(label, mode) in VICTORY_MODES"
            :key="mode"
            type="button"
            :class="{ 'editor-toolbar__active': victory.mode === mode }"
            @click="emit('victory-mode', mode)"
        >
          {{ label }}
        </button>
      </div>
      <div v-if="victory.mode === 'economy'" class="editor-toolbar__row editor-toolbar__goal">
        <label for="editor-goal">Цель, золото:</label>
        <input
            id="editor-goal"
            type="number"
            min="1"
            :value="victory.goal"
            @input="emit('victory-goal', $event.target.value)"
        >
      </div>
      <p class="editor-toolbar__note">
        Разрушение — осталась одна нация; уничтожение — у всех врагов нет юнитов;
        экономика — накопить цель золотом.
      </p>
    </section>

    <section class="editor-toolbar__section">
      <h3>Дипломатия</h3>
      <div v-for="pair in pairs" :key="pair.key" class="editor-toolbar__relation">
        <span>{{ nationLabel(pair.a) }} — {{ nationLabel(pair.b) }}</span>
        <button
            type="button"
            :class="{ 'editor-toolbar__ally': relationOf(pair) === 'ally' }"
            @click="emit('relation-change', { a: pair.a, b: pair.b, relation: relationOf(pair) === 'ally' ? 'enemy' : 'ally' })"
        >
          {{ relationOf(pair) === 'ally' ? 'Союзники' : 'Враги' }}
        </button>
      </div>
      <p v-if="!pairs.length" class="editor-toolbar__note">Поставьте объекты двух групп на карту.</p>
    </section>

    <section class="editor-toolbar__section editor-toolbar__actions">
      <button type="button" @click="emit('save')">Сохранить сценарий</button>
      <button type="button" @click="emit('run')">Запустить</button>
      <button type="button" class="editor-toolbar__danger" @click="emit('clear')">Убрать все объекты</button>
      <RouterLink :to="{ name: $routes.INDEX }">В меню</RouterLink>
    </section>
  </aside>
</template>

<script setup>
import { computed } from 'vue'
import { UNIT_TYPES, BUILDING_TYPES, RESOURCE_TYPES, RESOURCE_LABELS, getGroupColor } from '@/game/objects.js'
import { relationKey } from '@/game/nations.js'
import { TERRAIN_TYPES } from '@/game/terrain.js'

const MIN_SECTIONS = 10
const MAX_SECTIONS = 150
const BRUSHES = [1, 2, 3]
const TERRAIN_LABELS = {
  [TERRAIN_TYPES.GRASS]: 'Трава',
  [TERRAIN_TYPES.WATER]: 'Вода',
}
const VICTORY_MODES = {
  destruction: 'Разрушение',
  extermination: 'Уничтожение',
  economy: 'Экономика',
}

const props = defineProps({
  name: { type: String, required: true },
  size: { type: Number, required: true },
  gridSize: { type: Number, required: true },
  tool: { type: Object, required: true },
  groups: { type: Array, required: true },
  resources: { type: Object, required: true },
  nationNames: { type: Object, required: true },
  victory: { type: Object, required: true },
  relations: { type: Object, required: true },
})
const emit = defineEmits([
  'update:name',
  'update:size',
  'update:tool',
  'resource-change',
  'nation-name',
  'victory-mode',
  'victory-goal',
  'relation-change',
  'apply-size',
  'save',
  'run',
  'clear',
])

const isActive = (kind, value) => props.tool.kind === kind && props.tool.value === value

// Пары наций с объектами на карте: для таблицы дипломатии
const pairs = computed(() => {
  const result = []
  for (let i = 0; i < props.groups.length; i++) {
    for (let j = i + 1; j < props.groups.length; j++) {
      const a = props.groups[i]
      const b = props.groups[j]
      result.push({ a, b, key: relationKey(a, b) })
    }
  }
  return result
})

const nationLabel = (group) => (props.nationNames[group] ?? '').trim() || `Нация ${group}`
const relationOf = (pair) => props.relations[pair.key] ?? 'enemy'

const isTerrainValue = (value) => value === TERRAIN_TYPES.GRASS || value === TERRAIN_TYPES.WATER

const setTool = (patch) => {
  // Кисть доступна только местности: клик по кисти включает рисование воды,
  // если текущий инструмент был не местностью
  const tool = { ...props.tool, ...patch }
  if (tool.kind === 'terrain' && !isTerrainValue(tool.value)) tool.value = TERRAIN_TYPES.WATER
  if (tool.kind === 'terrain' && !BRUSHES.includes(tool.brush)) tool.brush = 1
  emit('update:tool', tool)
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
.editor-toolbar {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex-shrink: 0;
  width: 320px;
  box-sizing: border-box;
  height: 100%;
  padding: 12px;
  border-right: 1px solid #66805b;
  background: #1b2719;
  color: #f0f4e7;
  overflow-y: auto;

  h3 {
    margin: 4px 0;
  }

  h4 {
    margin: 8px 0 4px;
    color: #b9cba5;
  }
}

.editor-toolbar__section {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-bottom: 10px;
  border-bottom: 1px solid #354c2e;
}

.editor-toolbar__label {
  color: #b9cba5;
}

.editor-toolbar__row {
  display: flex;
  gap: 6px;
  align-items: center;
}

.editor-toolbar__grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.editor-toolbar__brush,
.editor-toolbar__group {
  margin-top: 4px;
}

// Группа с ресурсами — подпись над рядом полей: три поля в строку не умещаются рядом с подписью
.editor-toolbar__resources {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-bottom: 6px;
}

.editor-toolbar__dot {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;

  &::before {
    content: '';
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: inherit;
  }
}

.editor-toolbar__resource-grid {
  display: flex;
  gap: 8px;
}

.editor-toolbar__resource {
  display: flex;
  flex-direction: column;
  font-size: 12px;
  color: #b9cba5;

  input {
    width: 80px;
  }
}

.editor-toolbar__nation {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 4px;

  input {
    flex: 1;
  }
}

.editor-toolbar__goal {
  margin-top: 6px;

  label {
    color: #b9cba5;
  }

  input {
    width: 90px;
  }
}

.editor-toolbar__relation {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
  font-size: 13px;
}

.editor-toolbar__ally {
  border-color: #3fae5a;
  color: #9fe0b3;
}

input {
  box-sizing: border-box;
  padding: 4px 6px;
  border: 1px solid #66805b;
  background: #243421;
  color: #f0f4e7;
}

button {
  padding: 4px 10px;
  border: 1px solid #66805b;
  background: #243421;
  color: #f0f4e7;
  cursor: pointer;

  &:hover {
    background: #354c2e;
  }
}

.editor-toolbar__active {
  background: #45603a;
  border-color: #ffe08a;
}

.editor-toolbar__danger {
  border-color: #d6453a;
  color: #ff9a8f;
}

.editor-toolbar__actions {
  border-bottom: none;

  a {
    color: #ffe08a;
  }
}

.editor-toolbar__note {
  margin: 2px 0 0;
  font-size: 12px;
  color: #b9cba5;
}
</style>
