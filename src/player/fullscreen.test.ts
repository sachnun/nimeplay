import { afterEach, describe, expect, test, vi } from 'vitest'
import { FullscreenController, type FullscreenHost } from '@/player/fullscreen'

interface OrientationStub {
  lock: ReturnType<typeof vi.fn>
  unlock: ReturnType<typeof vi.fn>
}

interface DocumentStub {
  fullscreenElement: Element | null
  exitFullscreen: ReturnType<typeof vi.fn>
}

function setup(container: HTMLDivElement | null = {} as HTMLDivElement) {
  const state = { fullscreen: false }
  const setFullscreen = vi.fn((value: boolean) => {
    state.fullscreen = value
  })
  const onEntered = vi.fn()
  const onExited = vi.fn()
  const emit = vi.fn()
  const doc: DocumentStub = {
    fullscreenElement: null,
    exitFullscreen: vi.fn(async () => {
      doc.fullscreenElement = null
    }),
  }
  const orientation: OrientationStub = {
    lock: vi.fn(async () => {}),
    unlock: vi.fn(),
  }
  vi.stubGlobal('document', doc)
  vi.stubGlobal('screen', { orientation })

  const element =
    container === null
      ? null
      : Object.assign(container, {
          requestFullscreen: vi.fn(async () => {
            doc.fullscreenElement = element
          }),
        })

  const host: FullscreenHost = {
    container: () => element,
    isFullscreen: () => state.fullscreen,
    setFullscreen,
    onEntered,
    onExited,
    emit,
  }

  return { controller: new FullscreenController(host), doc, orientation, state, setFullscreen, onEntered, onExited, emit, element }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('FullscreenController', () => {
  test('enters fullscreen, locks landscape and notifies the host', async () => {
    const { controller, doc, orientation, setFullscreen, onEntered, emit, element } = setup()

    await controller.toggle()

    expect(element?.requestFullscreen).toHaveBeenCalledTimes(1)
    expect(doc.fullscreenElement).toBe(element)
    expect(orientation.lock).toHaveBeenCalledWith('landscape')
    expect(setFullscreen).toHaveBeenCalledWith(true)
    expect(onEntered).toHaveBeenCalledTimes(1)
    expect(emit).toHaveBeenCalledTimes(1)
  })

  test('exits fullscreen, unlocks orientation and notifies the host', async () => {
    const { controller, doc, orientation, setFullscreen, onExited, emit, element } = setup()
    doc.fullscreenElement = element

    await controller.toggle()

    expect(doc.exitFullscreen).toHaveBeenCalledTimes(1)
    expect(doc.fullscreenElement).toBeNull()
    expect(orientation.unlock).toHaveBeenCalledTimes(1)
    expect(setFullscreen).toHaveBeenLastCalledWith(false)
    expect(onExited).toHaveBeenCalledTimes(1)
    expect(emit).toHaveBeenCalledTimes(1)
  })

  test('does nothing when the container is missing', async () => {
    const { controller, orientation, setFullscreen, emit } = setup(null)

    await controller.toggle()

    expect(orientation.lock).not.toHaveBeenCalled()
    expect(setFullscreen).not.toHaveBeenCalled()
    expect(emit).not.toHaveBeenCalled()
  })

  test('tracks browser fullscreen changes', () => {
    const { controller, doc, orientation, setFullscreen, onEntered, onExited, emit, element } = setup()

    doc.fullscreenElement = element
    controller.handleFullscreenChange()
    expect(setFullscreen).toHaveBeenLastCalledWith(true)
    expect(onEntered).toHaveBeenCalledTimes(1)

    doc.fullscreenElement = null
    controller.handleFullscreenChange()
    expect(setFullscreen).toHaveBeenLastCalledWith(false)
    expect(onExited).toHaveBeenCalledTimes(1)
    expect(orientation.unlock).toHaveBeenCalledTimes(1)
    expect(emit).toHaveBeenCalledTimes(2)
  })
})
