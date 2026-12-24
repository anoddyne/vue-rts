<template>
  <svg class="building-preview" viewBox="0 0 160 120" role="img" :aria-label="type.name">
    <!-- Тень и площадка под зданием -->
    <ellipse :cx="model.cx" :cy="model.cy + 8" :rx="model.hx + 12" :ry="model.hy + 5" fill="rgba(0, 0, 0, 0.25)" />
    <polygon :points="model.base" fill="#3b5333" stroke="#263a21" stroke-width="1" />

    <!-- Стены и крыша -->
    <polygon
      :points="model.left"
      :fill="type.color"
      stroke="#2c2114"
      stroke-width="1.2"
      style="filter: brightness(0.82)"
    />
    <polygon
      :points="model.right"
      :fill="type.color"
      stroke="#2c2114"
      stroke-width="1.2"
      style="filter: brightness(0.66)"
    />

    <template v-if="hasPyramidRoof">
      <polygon
        :points="model.roofBackLeft"
        :fill="type.color"
        stroke="#2c2114"
        stroke-width="1"
        style="filter: brightness(0.9)"
      />
      <polygon
        :points="model.roofBackRight"
        :fill="type.color"
        stroke="#2c2114"
        stroke-width="1"
        style="filter: brightness(0.75)"
      />
      <polygon
        :points="model.roofFrontLeft"
        :fill="type.color"
        stroke="#2c2114"
        stroke-width="1"
        style="filter: brightness(1.1)"
      />
      <polygon
        :points="model.roofFrontRight"
        :fill="type.color"
        stroke="#2c2114"
        stroke-width="1"
        style="filter: brightness(0.95)"
      />
      <line
        :x1="model.apex.x"
        :y1="model.apex.y"
        :x2="model.apex.x"
        :y2="model.apex.y - 13"
        stroke="#3b2a17"
        stroke-width="1.5"
      />
      <polygon :points="model.flag" fill="#ffe08a" stroke="#3b2a17" stroke-width="0.8" />
    </template>
    <template v-else>
      <polygon
        :points="model.roof"
        :fill="type.color"
        stroke="#2c2114"
        stroke-width="1.2"
        style="filter: brightness(1.08)"
      />
      <polygon
        v-for="(merlon, index) in model.merlons"
        :key="index"
        :points="merlon"
        :fill="type.color"
        stroke="#2c2114"
        stroke-width="0.8"
        style="filter: brightness(1.15)"
      />
    </template>

    <!-- Дверь и окно на стенах -->
    <polygon :points="model.door" fill="#2c2114" stroke="#1d160d" stroke-width="0.6" />
    <polygon :points="model.window" fill="#ffe08a" stroke="#2c2114" stroke-width="0.6" opacity="0.9" />

    <!-- Детали конкретного здания -->
    <g v-if="typeKey === 'HOUSE'">
      <rect
        :x="model.cx + 14"
        :y="model.upN.y - 6"
        width="6"
        height="14"
        fill="#8c6a4a"
        stroke="#2c2114"
        stroke-width="0.8"
      />
      <circle :cx="model.cx + 17" :cy="model.upN.y - 10" r="3" fill="#d9d9d9" opacity="0.5" />
      <circle :cx="model.cx + 21" :cy="model.upN.y - 15" r="2.2" fill="#d9d9d9" opacity="0.35" />
      <line
        :x1="model.cx + 42"
        :y1="model.cy + 6"
        :x2="model.cx + 42"
        :y2="model.cy - 8"
        stroke="#6b4b2a"
        stroke-width="3"
      />
      <polygon
        :points="`${model.cx + 42},${model.cy - 32} ${model.cx + 56},${model.cy - 6} ${model.cx + 28},${model.cy - 6}`"
        fill="#477c3f"
        stroke="#263c24"
        stroke-width="1"
      />
    </g>
    <g v-else-if="typeKey === 'BARRACKS'">
      <line
        :x1="model.upS.x + 18"
        :y1="model.upS.y"
        :x2="model.upS.x + 26"
        :y2="model.upS.y - 34"
        stroke="#6b4b2a"
        stroke-width="2.5"
      />
      <polygon
        :points="`${model.upS.x + 26},${model.upS.y - 34} ${model.upS.x + 42},${model.upS.y - 30} ${model.upS.x + 26},${model.upS.y - 24}`"
        fill="#d6453a"
        stroke="#2c2114"
        stroke-width="0.8"
      />
      <polygon
        :points="`${model.upS.x + 9},${model.upS.y - 9} ${model.upS.x + 17},${model.upS.y - 12} ${model.upS.x + 17},${model.upS.y - 22} ${model.upS.x + 9},${model.upS.y - 19}`"
        fill="#9fb3c8"
        stroke="#2c2114"
        stroke-width="0.8"
      />
    </g>
    <g v-else-if="typeKey === 'TOWER'">
      <polygon :points="model.arrowSlit" fill="#2c2114" />
      <line
        :x1="model.apex.x"
        :y1="model.apex.y"
        :x2="model.apex.x"
        :y2="model.apex.y - 14"
        stroke="#3b2a17"
        stroke-width="1.5"
      />
      <polygon :points="model.flag" fill="#ffe08a" stroke="#3b2a17" stroke-width="0.8" />
    </g>
    <g v-else-if="typeKey === 'MARKET'">
      <polygon :points="model.awningLeft" fill="#f4e3c1" stroke="#2c2114" stroke-width="0.8" />
      <polygon :points="model.awningRight" fill="#d6453a" stroke="#2c2114" stroke-width="0.8" />
      <line
        :x1="model.apex.x"
        :y1="model.apex.y"
        :x2="model.apex.x"
        :y2="model.apex.y - 10"
        stroke="#6b4b2a"
        stroke-width="2"
      />
      <circle :cx="model.apex.x" :cy="model.apex.y - 12" r="3" fill="#ffe08a" stroke="#6b4b2a" stroke-width="0.8" />
      <polygon :points="model.crate" fill="#c9a678" stroke="#4a3520" stroke-width="1" />
      <ellipse :cx="model.cx + 48" :cy="model.cy + 8" rx="7" ry="4" fill="#8c6a4a" stroke="#4a3520" stroke-width="1" />
      <rect
        :x="model.cx + 41"
        :y="model.cy + 2"
        width="14"
        height="6"
        rx="2"
        fill="#a87c52"
        stroke="#4a3520"
        stroke-width="1"
      />
    </g>
    <g v-else-if="typeKey === 'WAREHOUSE'">
      <polygon :points="model.crate" fill="#c9a678" stroke="#4a3520" stroke-width="1" />
      <line
        :x1="model.cratePoints[0].x"
        :y1="model.cratePoints[0].y"
        :x2="model.cratePoints[2].x"
        :y2="model.cratePoints[2].y"
        stroke="#4a3520"
        stroke-width="0.8"
      />
      <line
        :x1="model.cratePoints[1].x"
        :y1="model.cratePoints[1].y"
        :x2="model.cratePoints[3].x"
        :y2="model.cratePoints[3].y"
        stroke="#4a3520"
        stroke-width="0.8"
      />
    </g>
    <g v-else-if="typeKey === 'TOWN_CENTER'">
      <polygon
        :points="model.towerLeft"
        :fill="type.color"
        stroke="#2c2114"
        stroke-width="1"
        style="filter: brightness(0.75)"
      />
      <polygon
        :points="model.towerRight"
        :fill="type.color"
        stroke="#2c2114"
        stroke-width="1"
        style="filter: brightness(0.6)"
      />
      <polygon :points="model.towerLeftRoof" fill="#8e5ad6" stroke="#2c2114" stroke-width="0.8" />
      <polygon :points="model.towerRightRoof" fill="#8e5ad6" stroke="#2c2114" stroke-width="0.8" />
    </g>
  </svg>
</template>

<script setup>
import { computed } from 'vue'
import { toPoints } from '@/game/map.js'
import { along, wallFaces, quadPoints, merlonQuads, pyramidFaces } from '@/game/buildingModel.js'

// Мини-модель здания для панели редактора: изометрическая сцена из простых фигур
// в духе объектов ресурсов (лес/каменоломня), без флага группы и полосы здоровья.
const props = defineProps({
  type: { type: Object, required: true },
  typeKey: { type: String, required: true },
})

const hasPyramidRoof = computed(() => ['TOWN_CENTER', 'HOUSE', 'WAREHOUSE'].includes(props.typeKey))

const model = computed(() => {
  const key = props.typeKey
  const cx = 80
  const cy = 96
  // Размер площадки зависит от типа здания, башня уже и выше остальных
  const hx = key === 'TOWER' ? 24 : Math.round(16 + props.type.size * 0.13)
  const wall = key === 'TOWER' ? 40 : Math.round(6 + props.type.height * 0.22)
  const hy = hx / 2

  const north = { x: cx, y: cy - hy }
  const east = { x: cx + hx, y: cy }
  const south = { x: cx, y: cy + hy }
  const west = { x: cx - hx, y: cy }
  const up = (point, height = wall) => ({ x: point.x, y: point.y - height })

  const upN = up(north)
  const upE = up(east)
  const upS = up(south)
  const upW = up(west)
  const lift = key === 'TOWN_CENTER' ? 10 : key === 'HOUSE' ? 8 : 7
  const apex = hasPyramidRoof.value ? { x: cx, y: upN.y - lift } : { x: cx, y: cy - wall - 10 }

  const merlons =
    key === 'BARRACKS' || key === 'TOWER' ? [...merlonQuads(upW, upS, 5, up), ...merlonQuads(upS, upE, 5, up)] : []

  const door = quadPoints(along(south, east, 0.14), along(south, east, 0.46), 0, wall * 0.62, up)
  const window = quadPoints(along(west, south, 0.28), along(west, south, 0.56), 0, wall * 0.34, up)
  const arrowSlit = toPoints([
    along(south, east, 0.3),
    along(south, east, 0.4),
    up(along(south, east, 0.4), wall * 0.34),
    up(along(south, east, 0.3), wall * 0.34),
  ])

  const towerLeft = toPoints([
    along(west, south, 0.02),
    along(west, south, 0.2),
    up(along(west, south, 0.2), wall + 10),
    up(along(west, south, 0.02), wall + 10),
  ])
  const towerRight = toPoints([
    along(south, east, 0.8),
    along(south, east, 0.98),
    up(along(south, east, 0.98), wall + 10),
    up(along(south, east, 0.8), wall + 10),
  ])

  const cratePoints = [
    { x: cx - hx - 18, y: cy + 4 },
    { x: cx - hx - 4, y: cy + 10 },
    { x: cx - hx - 4, y: cy - 2 },
    { x: cx - hx - 18, y: cy - 8 },
  ]

  return {
    cx,
    cy,
    hx,
    hy,
    base: toPoints([north, east, south, west]),
    ...wallFaces(west, south, east, up),
    roof: toPoints([upN, upE, upS, upW]),
    upN,
    upE,
    upS,
    upW,
    apex,
    flag: toPoints([
      { x: apex.x, y: apex.y - 13 },
      { x: apex.x + 16, y: apex.y - 9 },
      { x: apex.x, y: apex.y - 5 },
    ]),
    ...pyramidFaces(upN, upE, upS, upW, apex),
    merlons,
    door,
    window,
    arrowSlit,
    awningLeft: toPoints([upW, upS, apex]),
    awningRight: toPoints([upS, upE, apex]),
    towerLeft,
    towerRight,
    towerLeftRoof: toPoints([
      up(along(west, south, 0.02), wall + 10),
      up(along(west, south, 0.2), wall + 10),
      { x: along(west, south, 0.11).x, y: along(west, south, 0.11).y - wall - 22 },
    ]),
    towerRightRoof: toPoints([
      up(along(south, east, 0.8), wall + 10),
      up(along(south, east, 0.98), wall + 10),
      { x: along(south, east, 0.89).x, y: along(south, east, 0.89).y - wall - 22 },
    ]),
    crate: toPoints(cratePoints),
    cratePoints,
  }
})
</script>

<style scoped>
.building-preview {
  display: block;
  width: 88px;
  height: 66px;
  overflow: visible;
}
</style>
