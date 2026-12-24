<template>
  <g
    class="game-building"
    :class="{ 'game-building--remembered': building.remembered }"
    :data-element-id="building.remembered ? null : building.id"
    role="button"
    :aria-label="building.type.name"
    :aria-pressed="selected"
    :tabindex="building.remembered ? -1 : 0"
    @click.stop="emit('select', $event)"
    @keydown.enter.stop.prevent="emit('select')"
    @keydown.space.stop.prevent="emit('select')"
  >
    <!-- Стены -->
    <polygon
      :points="faces.left"
      :fill="building.type.color"
      :stroke="stroke"
      :stroke-width="selected ? 2 : 1"
      style="filter: brightness(0.8)"
    />
    <polygon
      :points="faces.right"
      :fill="building.type.color"
      :stroke="stroke"
      :stroke-width="selected ? 2 : 1"
      style="filter: brightness(0.65)"
    />

    <!-- Крыша: шатёр, зубцы или навес рынка -->
    <template v-if="model.roofKind === 'pyramid'">
      <polygon
        :points="model.roofBackLeft"
        :fill="building.type.color"
        :stroke="stroke"
        stroke-width="1"
        style="filter: brightness(0.85)"
      />
      <polygon
        :points="model.roofBackRight"
        :fill="building.type.color"
        :stroke="stroke"
        stroke-width="1"
        style="filter: brightness(0.7)"
      />
      <polygon
        :points="model.roofFrontLeft"
        :fill="building.type.color"
        :stroke="stroke"
        stroke-width="1"
        style="filter: brightness(1.1)"
      />
      <polygon
        :points="model.roofFrontRight"
        :fill="building.type.color"
        :stroke="stroke"
        stroke-width="1"
        style="filter: brightness(0.95)"
      />
    </template>
    <template v-else>
      <polygon
        :points="model.roof"
        :fill="building.type.color"
        :stroke="stroke"
        :stroke-width="selected ? 2 : 1"
        style="filter: brightness(1.08)"
      />
      <polygon
        v-for="(merlon, index) in model.merlons"
        :key="index"
        :points="merlon"
        :fill="building.type.color"
        :stroke="stroke"
        stroke-width="0.8"
        style="filter: brightness(1.15)"
      />
    </template>

    <!-- Полосатый навес рынка -->
    <template v-if="model.roofKind === 'awning'">
      <polygon :points="model.awningLeft" fill="#f4e3c1" :stroke="stroke" stroke-width="0.8" />
      <polygon :points="model.awningRight" fill="#d6453a" :stroke="stroke" stroke-width="0.8" />
    </template>

    <!-- Дверь и окно -->
    <polygon :points="model.door" fill="#2c2114" stroke="#1d160d" stroke-width="0.6" />
    <polygon :points="model.window" fill="#ffe08a" stroke="#2c2114" stroke-width="0.6" opacity="0.9" />
    <polygon v-if="model.arrowSlit" :points="model.arrowSlit" fill="#2c2114" />

    <!-- Флаг на крыше -->
    <line
      :x1="model.flagPole.x"
      :y1="model.flagPole.y1"
      :x2="model.flagPole.x"
      :y2="model.flagPole.y2"
      stroke="#3b2a17"
      stroke-width="2"
    />
    <polygon :points="model.flag" :fill="groupColor" stroke="#3b2a17" stroke-width="1" />

    <text
      v-if="building.type.tradesResources"
      :x="faces.top.x"
      :y="faces.top.y + 13"
      text-anchor="middle"
      fill="#fff1c4"
      font-size="12"
      pointer-events="none"
      >Рынок</text
    >

    <g :transform="`translate(${faces.top.x} ${faces.top.y})`">
      <HealthBar
        v-if="!building.remembered"
        :health="building.health"
        :max-health="building.type.maxHealth"
        :y="model.healthY"
        :width="48"
      />
    </g>
  </g>
</template>

<script setup>
import { computed } from 'vue'
import { worldToScreen, toPoints } from '@/game/map.js'
import { getGroupColor, getTypeKey } from '@/game/objects.js'
import { along, wallFaces, quadPoints, merlonQuads, pyramidFaces } from '@/game/buildingModel.js'
import HealthBar from '@/components/game/HealthBar.vue'

const props = defineProps({
  building: { type: Object, required: true },
  gridSize: { type: Number, required: true },
  selected: { type: Boolean, default: false },
})
const emit = defineEmits(['select'])

const stroke = computed(() => (props.selected ? '#ffe08a' : '#3b2a17'))
const groupColor = computed(() => getGroupColor(props.building.group))
const typeKey = computed(() => getTypeKey(props.building))

// Углы основания здания в экранных координатах: квадрат в мире → ромб на экране
const corners = computed(() => {
  const { x, y, type } = props.building
  const half = type.size / 2
  const corner = (dx, dy) => worldToScreen(x + dx, y + dy, props.gridSize)
  return {
    north: corner(-half, -half),
    east: corner(half, -half),
    south: corner(half, half),
    west: corner(-half, half),
  }
})

// Очертания здания: стены поднимаем на высоту здания.
// На экране: north — верхний угол ромба, east — правый, south — нижний, west — левый.
const faces = computed(() => {
  const { x, y, type } = props.building
  const { south, east, west } = corners.value
  const up = (point) => ({ x: point.x, y: point.y - type.height })
  return { top: up(worldToScreen(x, y, props.gridSize)), ...wallFaces(west, south, east, up) }
})

// Форма крыши и деталей по типу здания: шатёр у жилых и главных зданий,
// зубцы у казарм и башни, навес у рынка
const ROOFS = {
  TOWN_CENTER: { kind: 'pyramid', lift: 30 },
  HOUSE: { kind: 'pyramid', lift: 18 },
  BARRACKS: { kind: 'battlements' },
  TOWER: { kind: 'battlements' },
  MARKET: { kind: 'awning', lift: 22 },
  WAREHOUSE: { kind: 'pyramid', lift: 16 },
}

const model = computed(() => {
  const { type } = props.building
  const { north, east, south, west } = corners.value
  const up = (point, height = type.height) => ({ x: point.x, y: point.y - height })

  const upN = up(north)
  const upE = up(east)
  const upS = up(south)
  const upW = up(west)
  const config = ROOFS[typeKey.value] ?? { kind: 'pyramid', lift: Math.round(type.height * 0.5) }
  const lift = config.lift ?? 0
  const apex = { x: (upN.x + upS.x) / 2, y: (upN.y + upS.y) / 2 - lift }
  const flagBase = config.kind === 'battlements' ? { x: (upN.x + upS.x) / 2, y: (upN.y + upS.y) / 2 } : apex

  const merlons = []
  if (config.kind === 'battlements') {
    const merlonHeight = Math.max(6, type.height * 0.18)
    merlons.push(...merlonQuads(upW, upS, merlonHeight, up), ...merlonQuads(upS, upE, merlonHeight, up))
  }

  return {
    roofKind: config.kind,
    roof: toPoints([upN, upE, upS, upW]),
    ...pyramidFaces(upN, upE, upS, upW, apex),
    awningLeft: toPoints([upW, upS, apex]),
    awningRight: toPoints([upS, upE, apex]),
    merlons,
    door: quadPoints(along(south, east, 0.18), along(south, east, 0.5), 0, type.height * 0.55, up),
    window: quadPoints(along(west, south, 0.28), along(west, south, 0.52), type.height * 0.35, type.height * 0.28, up),
    arrowSlit:
      typeKey.value === 'TOWER'
        ? quadPoints(along(south, east, 0.3), along(south, east, 0.4), type.height * 0.5, type.height * 0.22, up)
        : null,
    healthY: -(lift + 30),
    flagPole: { x: flagBase.x, y1: flagBase.y, y2: flagBase.y - 24 },
    flag: toPoints([
      { x: flagBase.x, y: flagBase.y - 24 },
      { x: flagBase.x + 18, y: flagBase.y - 20 },
      { x: flagBase.x, y: flagBase.y - 15 },
    ]),
  }
})
</script>

<style scoped lang="scss">
.game-building {
  cursor: pointer;

  &--remembered {
    opacity: 0.55;
    pointer-events: none;
  }

  &:focus:not(:focus-visible) {
    outline: none;
  }
}
</style>
