import React, { useState } from 'react'
import { Check, Download, Share, Smartphone } from 'lucide-react'
import { useTranslation } from '../../i18n'
import { usePwaInstall } from '../../pwa/installState'
import Section from './Section'

export default function PwaInstallCard(): React.ReactElement {
  const { t } = useTranslation()
  const { installed, canPrompt, ios, install } = usePwaInstall()
  const [installing, setInstalling] = useState(false)

  const action = installed ? (
    <span className="text-content-muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
      <Check size={15} color="#10b981" />
      {t('settings.pwa.installed')}
    </span>
  ) : canPrompt ? (
    <button
      type="button"
      disabled={installing}
      onClick={async () => {
        setInstalling(true)
        try { await install() } finally { setInstalling(false) }
      }}
      className="bg-accent text-accent-text"
      style={{
        border: 'none',
        minHeight: 44,
        padding: '9px 14px',
        borderRadius: 10,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 7,
        fontFamily: 'inherit',
        fontSize: 13,
        fontWeight: 650,
        cursor: installing ? 'wait' : 'pointer',
        opacity: installing ? 0.65 : 1,
        touchAction: 'manipulation',
      }}
    >
      <Download size={15} />
      {installing ? t('settings.pwa.installing') : t('settings.pwa.install')}
    </button>
  ) : null

  return (
    <Section title={t('settings.pwa.title')} icon={Smartphone}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="text-content" style={{ fontWeight: 600, fontSize: 14 }}>
              {installed ? t('settings.pwa.ready') : t('settings.pwa.subtitle')}
            </div>
            <p className="text-content-muted" style={{ fontSize: 12, lineHeight: 1.55, margin: '4px 0 0' }}>
              {t('settings.pwa.hint')}
            </p>
          </div>
          {action}
        </div>
        {!installed && !canPrompt && (
          <div
            className="bg-surface-secondary border border-edge text-content-muted"
            style={{ borderRadius: 10, padding: '10px 12px', display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12, lineHeight: 1.5 }}
          >
            {ios ? <Share size={15} style={{ flexShrink: 0, marginTop: 1 }} /> : <Download size={15} style={{ flexShrink: 0, marginTop: 1 }} />}
            <span>{ios ? t('settings.pwa.iosHint') : t('settings.pwa.browserHint')}</span>
          </div>
        )}
      </div>
    </Section>
  )
}
