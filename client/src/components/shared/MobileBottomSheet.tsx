import React, { useEffect, useId, useRef, useState } from 'react'
import { X } from 'lucide-react'

interface MobileBottomSheetProps {
  title: string
  titleVisible?: boolean
  closeLabel: string
  onClose: () => void
  header?: React.ReactNode
  children: React.ReactNode
}

const DISMISS_DISTANCE = 84

/**
 * Touch-first planner sheet that leaves a strip of map visible, supports
 * swipe-down dismissal, and keeps keyboard/focus handling predictable.
 */
export default function MobileBottomSheet({
  title,
  titleVisible = true,
  closeLabel,
  onClose,
  header,
  children,
}: MobileBottomSheetProps): React.ReactElement {
  const titleId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)
  const dragStartRef = useRef<number | null>(null)
  const dragOffsetRef = useRef(0)
  const [dragOffset, setDragOffset] = useState(0)

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    closeRef.current?.focus({ preventScroll: true })
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      previous?.focus({ preventScroll: true })
    }
  }, [onClose])

  const finishDrag = () => {
    dragStartRef.current = null
    if (dragOffsetRef.current >= DISMISS_DISTANCE) {
      onClose()
      return
    }
    dragOffsetRef.current = 0
    setDragOffset(0)
  }

  return (
    <div
      className="bg-[rgba(0,0,0,0.28)] md:hidden"
      style={{ position: 'fixed', inset: 0, zIndex: 9999 }}
      onClick={onClose}
      data-testid="mobile-bottom-sheet-backdrop"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="bg-surface-card border-t border-edge-secondary"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: 'min(78dvh, calc(100dvh - var(--nav-h) - 12px))',
          minHeight: 320,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          borderRadius: '22px 22px 0 0',
          boxShadow: '0 -14px 44px rgba(0,0,0,0.22)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          transform: `translate3d(0, ${dragOffset}px, 0)`,
          transition: dragStartRef.current === null ? 'transform 180ms ease-out' : 'none',
          touchAction: 'pan-y',
        }}
        onClick={(event) => event.stopPropagation()}
        data-testid="mobile-bottom-sheet"
      >
        <div
          style={{ flexShrink: 0, touchAction: 'none', cursor: dragStartRef.current === null ? 'grab' : 'grabbing' }}
          onPointerDown={(event) => {
            dragStartRef.current = event.clientY
            event.currentTarget.setPointerCapture?.(event.pointerId)
          }}
          onPointerMove={(event) => {
            if (dragStartRef.current === null) return
            const next = Math.max(0, event.clientY - dragStartRef.current)
            dragOffsetRef.current = next
            setDragOffset(next)
          }}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
        >
          <div
            aria-hidden="true"
            className="bg-content-faint"
            style={{ width: 38, height: 4, borderRadius: 999, margin: '8px auto 5px', opacity: 0.55 }}
          />
          <div
            className="border-b border-edge-secondary"
            style={{
              minHeight: 54,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '6px 12px 10px 16px',
            }}
          >
            <span
              id={titleId}
              className={titleVisible ? 'text-content' : 'sr-only'}
              style={
                titleVisible
                  ? { fontWeight: 700, fontSize: 'calc(15px * var(--fs-scale-body, 1))', flexShrink: 0 }
                  : undefined
              }
            >
              {title}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>{header}</div>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className="bg-surface-tertiary text-content"
              style={{
                border: 'none',
                borderRadius: '50%',
                width: 44,
                height: 44,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                touchAction: 'manipulation',
              }}
            >
              <X size={17} />
            </button>
          </div>
        </div>
        <div style={{ flex: 1, minHeight: 0, overflow: 'auto', overscrollBehavior: 'contain' }}>{children}</div>
      </section>
    </div>
  )
}
