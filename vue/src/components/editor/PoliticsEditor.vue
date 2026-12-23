<template>
  <section class="editor-toolbar__section">
    <h3>Нации</h3>
    <div v-for="group in groups" :key="group" class="editor-toolbar__nation">
      <span class="editor-toolbar__dot" :style="{ background: getGroupColor(group) }">Группа {{ group }}</span>
      <input
        type="text"
        :placeholder="`Нация ${group}`"
        :value="nationNames[group] ?? ''"
        @input="emit('nation-name', { group, value: $event.target.value })"
      />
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
      />
    </div>
    <p class="editor-toolbar__note">
      Разрушение — осталась одна нация; уничтожение — у всех врагов нет юнитов; экономика — накопить цель золотом.
    </p>
  </section>

  <section class="editor-toolbar__section">
    <h3>Дипломатия</h3>
    <div v-for="pair in pairs" :key="pair.key" class="editor-toolbar__relation">
      <span>{{ nationLabel(pair.a) }} — {{ nationLabel(pair.b) }}</span>
      <button
        type="button"
        :class="{ 'editor-toolbar__ally': relationOf(pair) === 'ally' }"
        @click="
          emit('relation-change', { a: pair.a, b: pair.b, relation: relationOf(pair) === 'ally' ? 'enemy' : 'ally' })
        "
      >
        {{ relationOf(pair) === 'ally' ? 'Союзники' : 'Враги' }}
      </button>
    </div>
    <p v-if="!pairs.length" class="editor-toolbar__note">Поставьте объекты двух групп на карту.</p>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { getGroupColor } from '@/game/objects.js'
import { relationPairs, DEFAULT_RELATION } from '@/game/nations.js'

const VICTORY_MODES = {
  destruction: 'Разрушение',
  extermination: 'Уничтожение',
  economy: 'Экономика',
}

const props = defineProps({
  groups: { type: Array, required: true },
  nationNames: { type: Object, required: true },
  victory: { type: Object, required: true },
  relations: { type: Object, required: true },
})
const emit = defineEmits(['nation-name', 'victory-mode', 'victory-goal', 'relation-change'])

// Пары наций с объектами на карте: для таблицы дипломатии
const pairs = computed(() => relationPairs(props.groups))

const nationLabel = (group) => (props.nationNames[group] ?? '').trim() || `Нация ${group}`
const relationOf = (pair) => props.relations[pair.key] ?? DEFAULT_RELATION
</script>

<style scoped lang="scss">
@use './editorControls.scss' as *;
</style>
