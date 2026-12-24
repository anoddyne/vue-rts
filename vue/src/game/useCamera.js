// Камера изометрической карты: точка экранной плоскости в центре окна и масштаб.
// Сдвиг и масштаб делает браузер через viewBox — объекты рисуются прямо в координатах карты.
// Композабл общий для игровой карты и редактора: клавиши WASD/стрелки, курсор у края,
// перетаскивание зажатым колесом и зум колесом мыши.
import { computed, ref } from 'vue'

const CAMERA_SPEED = 600
const EDGE_SIZE = 16
const MIN_ZOOM = 0.5
const MAX_ZOOM = 2
const CAMERA_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']

// projectedSize — вычисляемое { width, height } ромба карты на экране
export const useCamera = (projectedSize) => {
  const cameraX = ref(0)
  const cameraY = ref(0)
  const zoom = ref(1)

  const viewBox = computed(() => {
    const width = projectedSize.value.width / zoom.value
    const height = projectedSize.value.height / zoom.value
    return `${cameraX.value - width / 2} ${cameraY.value - height / 2} ${width} ${height}`
  })

  const moveCamera = (dx, dy) => {
    const halfWidth = projectedSize.value.width / 2
    const halfHeight = projectedSize.value.height / 2
    cameraX.value = Math.max(-halfWidth, Math.min(halfWidth, cameraX.value + dx))
    cameraY.value = Math.max(-halfHeight, Math.min(halfHeight, cameraY.value + dy))
  }

  // Перетаскивание камеры мышью: сдвиг в экранных пикселях делится на масштаб
  const dragBy = (dx, dy) => moveCamera(-dx / zoom.value, -dy / zoom.value)

  const zoomBy = (direction) => {
    zoom.value = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom.value * direction))
  }

  const setView = (x, y) => {
    cameraX.value = x
    cameraY.value = y
  }

  const pressedKeys = new Set()

  // Только клавиши камеры; остальные (Esc, пробел) обрабатывает компонент
  const onKeyDown = (event) => {
    if (!CAMERA_KEYS.includes(event.code)) return
    event.preventDefault()
    pressedKeys.add(event.code)
  }

  const onKeyUp = (event) => {
    pressedKeys.delete(event.code)
  }

  const clearInput = () => {
    pressedKeys.clear()
  }

  // Кадр: клавиши и курсор у края окна листают карту.
  // mouse — локальные координаты курсора { x, y, width, height } или null (курсор вне карты).
  // edgeScroll разрешён, пока не выделывается рамка и не тащится камера.
  const update = (delta, mouse, edgeScroll = true) => {
    let dx =
      Number(pressedKeys.has('KeyD') || pressedKeys.has('ArrowRight')) -
      Number(pressedKeys.has('KeyA') || pressedKeys.has('ArrowLeft'))
    let dy =
      Number(pressedKeys.has('KeyS') || pressedKeys.has('ArrowDown')) -
      Number(pressedKeys.has('KeyW') || pressedKeys.has('ArrowUp'))
    const point = edgeScroll ? mouse : null
    if (point) {
      dx += Number(point.x > point.width - EDGE_SIZE) - Number(point.x < EDGE_SIZE)
      dy += Number(point.y > point.height - EDGE_SIZE) - Number(point.y < EDGE_SIZE)
    }
    const directionX = Math.sign(dx)
    const directionY = Math.sign(dy)
    // Скорость прокрутки на экране не зависит от масштаба
    const distance = (CAMERA_SPEED * delta) / zoom.value / (Math.hypot(directionX, directionY) || 1)
    moveCamera(directionX * distance, directionY * distance)
  }

  return {
    cameraX,
    cameraY,
    zoom,
    viewBox,
    moveCamera,
    dragBy,
    zoomBy,
    setView,
    onKeyDown,
    onKeyUp,
    clearInput,
    update,
  }
}
