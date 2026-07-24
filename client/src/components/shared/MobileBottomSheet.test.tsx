import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { render } from '../../../tests/helpers/render'
import MobileBottomSheet from './MobileBottomSheet'

describe('MobileBottomSheet', () => {
  it('exposes an accessible dialog and closes with Escape', () => {
    const onClose = vi.fn()
    render(
      <MobileBottomSheet title="Plan" closeLabel="Close" onClose={onClose}>
        <div>Planner content</div>
      </MobileBottomSheet>
    )

    expect(screen.getByRole('dialog', { name: 'Plan' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('dismisses after a deliberate downward drag on the handle', () => {
    const onClose = vi.fn()
    render(
      <MobileBottomSheet title="Places" closeLabel="Close" onClose={onClose}>
        <div>Places content</div>
      </MobileBottomSheet>
    )

    const dragHandle = screen.getByTestId('mobile-bottom-sheet').firstElementChild as HTMLElement
    fireEvent.pointerDown(dragHandle, { pointerId: 1, clientY: 100 })
    fireEvent.pointerMove(dragHandle, { pointerId: 1, clientY: 205 })
    fireEvent.pointerUp(dragHandle, { pointerId: 1, clientY: 205 })
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('keeps the sheet open after a short drag', () => {
    const onClose = vi.fn()
    render(
      <MobileBottomSheet title="Places" closeLabel="Close" onClose={onClose}>
        <div>Places content</div>
      </MobileBottomSheet>
    )

    const dragHandle = screen.getByTestId('mobile-bottom-sheet').firstElementChild as HTMLElement
    fireEvent.pointerDown(dragHandle, { pointerId: 1, clientY: 100 })
    fireEvent.pointerMove(dragHandle, { pointerId: 1, clientY: 145 })
    fireEvent.pointerUp(dragHandle, { pointerId: 1, clientY: 145 })
    expect(onClose).not.toHaveBeenCalled()
  })
})
