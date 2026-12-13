<template>
  <div
      class="editor-map"
      @mousedown="onMouseDown"
      @wheel.prevent="onWheel"
      @contextmenu.prevent="onContextMenu"
      @mouseleave="onMouseLeave"
  >
    <svg
        ref="svgRef"
        class="editor-map__world"
        :width="projected.width"
        :height="projected.height"
        :viewBox="viewBox"
    >
      <polygon :points="outline" fill="#354c2e" stroke="#b9cba5" stroke-width="2" />
      <path :d="waterPath" fill="#3b82f6" stroke="#2563eb" stroke-width="1" />
      <line
          v-for="(line, index) in gridLines"
          :key="index"
          :x1="line.start.x"
          :y1="line.start.y"
          :x2="line.end.x"
          :y2="line.end.y"
          :stroke="line.isAxis ? '#b9cba5' : '#66805b'"
          :stroke-width="line.isAxis ? 2 : 1"
      />
      <polygon
          v-if="hoverCorners"
          :points="hoverCorners"
          fill="rgba(255, 224, 138, 0.25)"
          stroke="#ffe08a"
          stroke-width="1.5"
          pointer-events="none"
      />
      <!-- Объекты не перехватывают мышь: кисть красит местность и под ними -->
      <g class="editor-map__objects">
        <template v-for="object in objects" :key="object.id">
          <GameBuilding
              v-if="isBuilding(object)"
              :building="object"
              :grid-size="map.gridSize"
          />
          <GameResource
              v-else-if="isResource(object)"
              :resource="object"
              :grid-size="map.gridSize"
          />
          <GameUnit
              v-else
              :unit="object"
              :grid-size="map.gridSize"
          />
        </template>
      </g>
    </svg>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import {
  worldToScreen,
  screenToWorld,
  getProjectedSize,
  getMapOutline,
  getGridLines,
  getWaterPath,
} from '@/game/map.js'
import { worldToCell, cellToWorld } from '@/game/terrain.js'
import { isBuilding, isResource } from '@/game/objects.js'
import { useMapInput } from '@/game/useMapInput.js'
import GameBuilding from '@/components/game/GameBuilding.vue'
import GameResource from '@/components/game/GameResource.vue'
import GameUnit from '@/components/game/GameUnit.vue'

// Карта редактора: те же объекты, что в игре, но мышь работает инструментом,
// а не выбором. ЛКМ — применить инструмент (кисть/установка/ластик), ПКМ — удалить объект.
const props = defineProps({
  map: { type: Object, required: true },
  objects: { type: Array, required: true },
  tool: { type: Object, required: true },
})
const emit = defineEmits(['paint', 'place', 'erase', 'cancel'])

const svgRef = ref(null)
const projected = computed(() => getProjectedSize(props.map))
const outline = computed(() => getMapOutline(props.map))
const gridLines = computed(() => getGridLines(props.map))
const waterPath = computed(() => getWaterPath(props.map))

// Курсор и подсветка клетки под ним
const hoverCell = ref(null)
const hoverCorners = computed(() => {
  const cell = hoverCell.value
  if (!cell) return null
  const half = props.map.gridSize / 2
  const center = cellToWorld(props.map, cell.col, cell.row)
  const corners = [
    { x: center.x - half, y: center.y - half },
    { x: center.x + half, y: center.y - half },
    { x: center.x + half, y: center.y + half },
    { x: center.x - half, y: center.y + half },
  ].map(corner => worldToScreen(corner.x, corner.y, props.map.gridSize))
  return corners.map(point => `${point.x},${point.y}`).join(' ')
})

// Активное действие зажатой ЛКМ: красим местность или стираем объекты.
// Клетки последнего действия: без них кадровый цикл повторял бы действие на каждой клетке
let activeAction = null
let lastPaintCell = null
let lastEraseCell = null
// Последнее положение курсора в координатах окна: камера может ехать и между
// событиями мыши, поэтому клетку под курсором пересчитываем в кадровом цикле
let lastMouseClient = null

// Точка SVG → мировые координаты → клетка местности (null — курсор вне карты)
const cellAt = (clientX, clientY) => {
  const point = toSvgPoint(clientX, clientY)
  if (!point) return null
  const world = screenToWorld(point.x, point.y, props.map.gridSize)
  const cell = worldToCell(props.map, world.x, world.y)
  if (cell.col < 0 || cell.row < 0 || cell.col >= props.map.terrain.cols || cell.row >= props.map.terrain.rows) return null
  return { cell, world }
}

// Клетка под курсором сейчас: обновляет подсветку и возвращает точку действия
const pointUnderCursor = () => {
  hoverCell.value = null
  if (!lastMouseClient) return null
  const at = cellAt(lastMouseClient.x, lastMouseClient.y)
  hoverCell.value = at?.cell ?? null
  return at
}

const paintCell = (cell) => {
  if (!cell || (lastPaintCell && lastPaintCell.col === cell.col && lastPaintCell.row === cell.row)) return
  lastPaintCell = cell
  emit('paint', cell)
}

const actAt = (at) => {
  if (activeAction === 'paint') paintCell(at?.cell ?? null)
  if (activeAction === 'erase' && at) {
    if (lastEraseCell && lastEraseCell.col === at.cell.col && lastEraseCell.row === at.cell.row) return
    lastEraseCell = at.cell
    emit('erase', { x: at.world.x, y: at.world.y })
  }
}

const { viewBox, mouse, toSvgPoint, observeMouse, onMouseDown, onWheel } = useMapInput(projected, svgRef, {
  onMouseDown: (event) => {
    if (event.button !== 0) return
    lastMouseClient = mouse.value ? { x: event.clientX, y: event.clientY } : null
    const at = pointUnderCursor()
    if (!at) return
    if (props.tool.kind === 'terrain') {
      activeAction = 'paint'
      lastPaintCell = null
      paintCell(at.cell)
      return
    }
    if (props.tool.kind === 'erase') {
      activeAction = 'erase'
      lastEraseCell = null
      emit('erase', { x: at.world.x, y: at.world.y })
      return
    }
    // Установка объекта — один клик в центр подсвеченной клетки
    const center = cellToWorld(props.map, at.cell.col, at.cell.row)
    emit('place', { x: center.x, y: center.y })
  },
  onMouseMove: (event) => {
    lastMouseClient = mouse.value ? { x: event.clientX, y: event.clientY } : null
    const at = pointUnderCursor()
    if (activeAction) actAt(at)
  },
  onMouseUp: (event) => {
    if (event.button !== 0) return
    activeAction = null
    lastPaintCell = null
    lastEraseCell = null
  },
  onKeyDown: (event) => {
    if (event.code === 'Escape') emit('cancel')
    return false
  },
  onFrame: () => {
    // Камера поехала — клетка под курсором могла смениться и между событиями мыши
    const at = pointUnderCursor()
    if (activeAction) actAt(at)
  },
  onClear: () => {
    activeAction = null
    lastPaintCell = null
    lastEraseCell = null
  },
})

const onContextMenu = (event) => {
  observeMouse(event)
  lastMouseClient = mouse.value ? { x: event.clientX, y: event.clientY } : null
  const at = pointUnderCursor()
  if (at) emit('erase', { x: at.world.x, y: at.world.y })
}

const onMouseLeave = () => {
  mouse.value = null
  lastMouseClient = null
  hoverCell.value = null
}
</script>

<style scoped lang="scss">
.editor-map {
  position: relative;
  flex: 1;
  overflow: clip;
  background: #243421;

  &__world {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
  }

  &__objects {
    pointer-events: none;
  }
}
</style>
