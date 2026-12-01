import { Button, Text, View } from '@tarojs/components'
import type { CommonEventFunction, ITouchEvent } from '@tarojs/components/types/common'
import Taro from '@tarojs/taro'
import { useEffect, useRef, useState } from 'react'

const WIDTH = 76
const HEIGHT = 42
const EDGE = 12
const INITIAL_BOTTOM = 74
const DRAG_THRESHOLD = 6

interface Point {
  x: number
  y: number
}

interface Bounds {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

interface Drag {
  touch: Point
  from: Point
  bounds: Bounds
  moved: boolean
}

let savedPosition: Point | undefined

function windowBounds (): Bounds {
  const info = Taro.getEnv() === Taro.ENV_TYPE.WEB
    ? {
      windowWidth: document.documentElement.clientWidth,
      windowHeight: document.documentElement.clientHeight,
      screenWidth: 0,
      screenHeight: 0,
      safeArea: undefined,
    }
    : Taro.getWindowInfo?.() ?? Taro.getSystemInfoSync()
  const { windowWidth, windowHeight, screenWidth, screenHeight, safeArea } = info
  const minX = EDGE + (safeArea?.left ?? 0)
  const rightInset = safeArea ? Math.max(0, screenWidth - safeArea.right) : 0
  const bottomInset = safeArea ? Math.max(0, screenHeight - safeArea.bottom) : 0
  return {
    minX,
    maxX: Math.max(minX, windowWidth - WIDTH - EDGE - rightInset),
    minY: EDGE,
    maxY: Math.max(EDGE, windowHeight - HEIGHT - EDGE - bottomInset),
  }
}

function clampPoint (point: Point, bounds: Bounds): Point {
  return {
    x: Math.max(bounds.minX, Math.min(bounds.maxX, point.x)),
    y: Math.max(bounds.minY, Math.min(bounds.maxY, point.y)),
  }
}

function getPosition (): Point {
  const bounds = windowBounds()
  return clampPoint(savedPosition ?? { x: bounds.maxX, y: bounds.maxY - INITIAL_BOTTOM + EDGE }, bounds)
}

function singleTouch (event: Parameters<CommonEventFunction>[0]): Point | undefined {
  // View 的公共事件类型未声明触点，微信和 H5 运行时都在这里提供 touches。
  const touches = (event as ITouchEvent).touches
  if (touches?.length !== 1) return undefined
  const { clientX, clientY } = touches[0]
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return undefined
  return { x: clientX, y: clientY }
}

export function DevtoolsLauncher ({ onOpen }: { onOpen: () => void }) {
  const [position, setPosition] = useState(getPosition)
  const drag = useRef<Drag>()
  const suppressTap = useRef(false)

  useEffect(() => {
    const resize = () => {
      drag.current = undefined
      setPosition(getPosition())
    }
    if (Taro.getEnv() === Taro.ENV_TYPE.WEB) {
      window.addEventListener('resize', resize)
      return () => { window.removeEventListener('resize', resize) }
    }
    Taro.onWindowResize?.(resize)
    return () => { Taro.offWindowResize?.(resize) }
  }, [])

  const start: CommonEventFunction = event => {
    const touch = singleTouch(event)
    if (!touch) {
      drag.current = undefined
      suppressTap.current = true
      return
    }
    suppressTap.current = false
    drag.current = {
      touch,
      from: position,
      bounds: windowBounds(),
      moved: false,
    }
  }

  const move: CommonEventFunction = event => {
    const active = drag.current
    const touch = singleTouch(event)
    if (!active || !touch) return
    const dx = touch.x - active.touch.x
    const dy = touch.y - active.touch.y
    if (!active.moved && Math.abs(dx) + Math.abs(dy) < DRAG_THRESHOLD) return
    active.moved = true
    suppressTap.current = true
    const next = clampPoint({ x: active.from.x + dx, y: active.from.y + dy }, active.bounds)
    savedPosition = next
    setPosition(next)
  }

  const end: CommonEventFunction = event => {
    const active = drag.current
    drag.current = undefined
    if (!active || Taro.getEnv() !== Taro.ENV_TYPE.WEB) return

    // 部分 WebView 在拖动后的下一次触摸只派发 touchend，不合成 click。
    event.preventDefault()
    if (active.moved || suppressTap.current) return
    const touch = (event as ITouchEvent).changedTouches?.[0]
    if (!touch || Math.abs(touch.clientX - active.touch.x) + Math.abs(touch.clientY - active.touch.y) >= DRAG_THRESHOLD) return
    suppressTap.current = true
    onOpen()
  }

  function open (): void {
    if (suppressTap.current) {
      suppressTap.current = false
      return
    }
    onOpen()
  }

  return (
    <View className={'mobile-devtools-anchor' + (Taro.getEnv() === Taro.ENV_TYPE.WEB ? ' mobile-devtools-h5' : '')} catchMove
      style={{ left: position.x + 'px', top: position.y + 'px', width: WIDTH + 'px', height: HEIGHT + 'px' }}
      onTouchStart={start} onTouchMove={move} onTouchEnd={end}
      onTouchCancel={() => {
        drag.current = undefined
        suppressTap.current = true
      }}
    >
      <Button className='mobile-devtools-launcher' aria-label='打开调试工具' onClick={open}>
        <Text className='mobile-devtools-launcher-icon'>&gt;_</Text>
        <Text>调试</Text>
      </Button>
    </View>
  )
}
