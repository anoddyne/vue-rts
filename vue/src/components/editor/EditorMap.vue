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
import { computed, onMounted, onUnmounted, ref } from 'vue'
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
import { useCamera } from '@/game/useCamera.js'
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

const camera = useCamera(projected)
const viewBox = camera.viewBox

const toSvgPoint = (clientX, clientY) => {
  const matrix = svgRef.value?.getScreenCTM()
  return matrix ? new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse()) : null
}

// Курсор и подсветка клетки под ним
const mouse = ref(null)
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
let dragLast = null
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

const observeMouse = (event) => {
  const rect = svgRef.value.parentElement.getBoundingClientRect()
  const local = { x: event.clientX - rect.left, y: event.clientY - rect.top, width: rect.width, height: rect.height }
  const isInside = local.x >= 0 && local.y >= 0 && local.x <= local.width && local.y <= local.height
  mouse.value = isInside ? local : null
  lastMouseClient = isInside ? { x: event.clientX, y: event.clientY } : null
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

const onMouseDown = (event) => {
  if (event.button === 1) {
    event.preventDefault()
    dragLast = { x: event.clientX, y: event.clientY }
    return
  }
  if (event.button !== 0) return
  observeMouse(event)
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
}

const onMouseMove = (event) => {
  observeMouse(event)

  if (dragLast) {
    camera.dragBy(event.clientX - dragLast.x, event.clientY - dragLast.y)
    dragLast = { x: event.clientX, y: event.clientY }
  }

  const at = pointUnderCursor()
  if (activeAction) actAt(at)
}

const onMouseUp = (event) => {
  if (event.button === 1) dragLast = null
  if (event.button === 0) {
    activeAction = null
    lastPaintCell = null
    lastEraseCell = null
  }
}

const onContextMenu = (event) => {
  observeMouse(event)
  const at = pointUnderCursor()
  if (at) emit('erase', { x: at.world.x, y: at.world.y })
}

const onMouseLeave = () => {
  mouse.value = null
  lastMouseClient = null
  hoverCell.value = null
}

const onWheel = (event) => {
  if (event.deltaY === 0) return
  camera.zoomBy(event.deltaY < 0 ? 1.1 : 1 / 1.1)
}

const onKeyDown = (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return
  if (event.target instanceof HTMLElement
    && event.target.closest('input, textarea, select, [contenteditable]')) return
  if (event.code === 'Escape') emit('cancel')
  camera.onKeyDown(event)
}

const onKeyUp = (event) => camera.onKeyUp(event)

const clearInput = () => {
  camera.clearInput()
  dragLast = null
  activeAction = null
  lastPaintCell = null
  lastEraseCell = null
}

let animationFrame = 0
let previousTime = 0

const updateFrame = (time) => {
  const delta = Math.max(0, Math.min((time - previousTime) / 1000, 0.05))
  previousTime = time
  camera.update(delta, mouse.value, !dragLast)
  // Камера поехала — клетка под курсором могла смениться и между событиями мыши
  const at = pointUnderCursor()
  if (activeAction) actAt(at)
  animationFrame = requestAnimationFrame(updateFrame)
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', clearInput)
  window.addEventListener('mousemove', onMouseMove)
  window.addEventListener('mouseup', onMouseUp)
  previousTime = performance.now()
  animationFrame = requestAnimationFrame(updateFrame)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('blur', clearInput)
  window.removeEventListener('mousemove', onMouseMove)
  window.removeEventListener('mouseup', onMouseUp)
  cancelAnimationFrame(animationFrame)
  clearInput()
})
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
