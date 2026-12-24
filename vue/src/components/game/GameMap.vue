<template>
  <div
    class="game-map"
    @mousedown="onMouseDown"
    @click.capture="onClickCapture"
    @click="onBackgroundClick"
    @contextmenu.prevent
    @wheel.prevent="onWheel"
    @mouseleave="mouse = null"
  >
    <svg
      ref="svgRef"
      class="game-map__world"
      :width="projected.width"
      :height="projected.height"
      :viewBox="viewBox"
      role="group"
      aria-labelledby="map-title map-description"
      @contextmenu.prevent="onContextMenu"
    >
      <title id="map-title">Координатная карта RTS</title>
      <desc id="map-description">
        Изометрическая карта. Начало координат в центре мира, X растёт вправо-вниз, Y — влево-вниз. Светлые линии — оси,
        ромбовидная сетка с шагом {{ map.gridSize }} мировых единиц.
      </desc>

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
      <circle cx="0" cy="0" r="4" fill="#f0f4e7" />
      <g fill="#f0f4e7" font-size="14">
        <text x="10" y="-12">(0, 0)</text>
        <text :x="xLabel.x" :y="xLabel.y" dx="8" dy="-8">+X</text>
        <text :x="yLabel.x" :y="yLabel.y" dx="-8" dy="-8" text-anchor="end">+Y</text>
      </g>

      <path :d="fogPaths.unknown" fill="#161c17" pointer-events="none" />
      <path :d="fogPaths.explored" fill="#161c17" fill-opacity="0.58" pointer-events="none" />
      <slot />
    </svg>
    <div v-if="isSelecting" class="game-map__selection" :style="selectionStyle" />
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useStore } from 'vuex'
import {
  worldToScreen,
  screenToWorld,
  clampToMap,
  getProjectedSize,
  getMapOutline,
  getGridLines,
  getWaterPath,
} from '@/game/map.js'
import { getFogPaths } from '@/game/fogOfWar.js'
import { useMapInput } from '@/game/useMapInput.js'

const emit = defineEmits(['tick', 'command', 'background-click', 'select-area', 'cancel', 'toggle-pause', 'build-here'])
const props = defineProps({
  buildMode: { type: String, default: null },
})

const store = useStore()
const map = computed(() => store.getters['game/getMap'])
const fog = computed(() => store.getters['game/getFog'])

let cachedMap = null
let cachedFog = null
let cachedVersion = -1
let cachedPaths = null

// Пересчитываем пути только при изменении карты или тумана
const fogPaths = computed(() => {
  const currentMap = map.value
  const currentFog = fog.value
  const version = currentFog.version

  if (cachedMap !== currentMap || cachedFog !== currentFog || cachedVersion !== version) {
    cachedPaths = getFogPaths(currentMap, currentFog)
    cachedMap = currentMap
    cachedFog = currentFog
    cachedVersion = version
  }

  return cachedPaths
})
const projected = computed(() => getProjectedSize(map.value))
const outline = computed(() => getMapOutline(map.value))
const gridLines = computed(() => getGridLines(map.value))
const waterPath = computed(() => getWaterPath(map.value))
const xLabel = computed(() => worldToScreen(map.value.gridSize * 4, 0, map.value.gridSize))
const yLabel = computed(() => worldToScreen(0, map.value.gridSize * 4, map.value.gridSize))

const svgRef = ref(null)

const onContextMenu = (event) => {
  const point = toSvgPoint(event.clientX, event.clientY)
  if (!point) return
  // ПКМ по юниту или зданию передаёт его id как цель приказа
  const element = event.target.closest('[data-element-id]')
  emit('command', {
    ...clampToMap(screenToWorld(point.x, point.y, map.value.gridSize), map.value),
    queue: event.shiftKey,
    targetId: element ? Number(element.dataset.elementId) : null,
  })
}

// Мышь: ЛКМ — выбор/рамка, СКМ — перетаскивание камеры, курсор у края — прокрутка
const selectionStart = ref(null)
const selectionEnd = ref(null)
const isSelecting = ref(false)
let suppressClick = false

const selectionStyle = computed(() => {
  const start = selectionStart.value
  const end = selectionEnd.value
  if (!start || !end) return {}
  return {
    left: `${Math.min(start.x, end.x)}px`,
    top: `${Math.min(start.y, end.y)}px`,
    width: `${Math.abs(end.x - start.x)}px`,
    height: `${Math.abs(end.y - start.y)}px`,
  }
})

const { camera, viewBox, mouse, toSvgPoint, onMouseDown, onWheel } = useMapInput(projected, svgRef, {
  edgeScroll: () => !selectionStart.value,
  onMouseDown: (event, local) => {
    if (event.button !== 0) return
    selectionStart.value = { x: local.x, y: local.y, clientX: event.clientX, clientY: event.clientY }
    selectionEnd.value = { x: local.x, y: local.y }
  },
  onMouseMove: (event, local) => {
    const start = selectionStart.value
    if (!start) return
    selectionEnd.value = { x: local.x, y: local.y }
    if (Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > 6) {
      isSelecting.value = true
    }
  },
  onMouseUp: (event) => {
    const start = selectionStart.value
    if (event.button !== 0 || !start) return
    if (isSelecting.value) {
      const first = toSvgPoint(start.clientX, start.clientY)
      const last = toSvgPoint(event.clientX, event.clientY)
      if (first && last) {
        emit('select-area', {
          left: Math.min(first.x, last.x),
          top: Math.min(first.y, last.y),
          right: Math.max(first.x, last.x),
          bottom: Math.max(first.y, last.y),
          additive: event.shiftKey,
        })
      }
      // Блокирует click после рамки, чтобы он не сбросил выбор
      suppressClick = true
      window.setTimeout(() => (suppressClick = false), 0)
    }
    selectionStart.value = null
    isSelecting.value = false
  },
  onKeyDown: (event) => {
    if (event.code === 'Escape') emit('cancel')
    // Пробел — пауза; если фокус на юните, его обработчик перехватит нажатие раньше
    if (event.code === 'Space') {
      if (!event.repeat) emit('toggle-pause')
      event.preventDefault()
      return true
    }
    return false
  },
  onFrame: (delta) => emit('tick', delta),
})

const onClickCapture = (event) => {
  if (!suppressClick) return
  event.preventDefault()
  event.stopPropagation()
  suppressClick = false
}

// При запуске сценария (и «Заново») камера встаёт на базу группы 1
const homeView = computed(() => store.getters['game/getHomeView'])
watch(
  homeView,
  (view) => {
    camera.setView(view.x, view.y)
  },
  { immediate: true },
)

const onBackgroundClick = (event) => {
  if (props.buildMode) {
    const point = toSvgPoint(event.clientX, event.clientY)
    if (point) {
      const worldPoint = screenToWorld(point.x, point.y, map.value.gridSize)
      emit('build-here', { type: props.buildMode, x: worldPoint.x, y: worldPoint.y })
    }
  } else {
    emit('background-click', event)
  }
}
</script>

<style scoped lang="scss">
.game-map {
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

  &__selection {
    position: absolute;
    border: 1px solid #ffe08a;
    background: rgba(255, 224, 138, 0.12);
    pointer-events: none;
  }
}
</style>
