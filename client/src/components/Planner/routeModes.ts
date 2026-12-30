import { useMemo } from 'react'
import { Bike, Car, Footprints, TrainFront, Zap, type LucideIcon } from 'lucide-react'
import { amapRouteProfiles, matchAmapRouteProfile } from '@trek/shared'
import { useTranslation } from '../../i18n'
import { useAuthStore } from '../../store/authStore'
import { usePluginStore } from '../../store/pluginStore'

export interface RouteModeOption {
  key: string
  label: string
}

/** The icon a route profile key is drawn with, wherever a leg or a day names its mode. */
export function routeModeIcon(mode: string | null | undefined): LucideIcon {
  mode = matchAmapRouteProfile(mode) ?? mode
  if (mode === 'walking') return Footprints
  if (mode === 'cycling') return Bike
  if (mode === 'transit') return TrainFront
  if (mode?.startsWith('plugin:')) return Zap
  return Car
}

/**
 * Every mode a day or a single leg can be given: the three built-in profiles plus
 * each profile a granted routeProvider plugin declared, keyed 'plugin:<id>/<profile>'
 * and labeled by the plugin's manifest.
 */
export function useRouteModeOptions(): RouteModeOption[] {
  const { t } = useTranslation()
  const activePlugins = usePluginStore(s => s.plugins)
  const hasAmapKey = useAuthStore(s => s.hasAmapKey)
  return useMemo(() => {
    const opts: RouteModeOption[] = [
      { key: 'driving', label: t('mobileTrip.profileDriving') },
      { key: 'walking', label: t('mobileTrip.profileWalking') },
      { key: 'cycling', label: t('mobileTrip.profileCycling') },
    ]
    if (hasAmapKey) {
      const labels = Object.fromEntries(opts.map(({ key, label }) => [key, label]))
      labels.transit = t('transit.title')
      for (const profile of amapRouteProfiles) {
        opts.push({ key: 'amap:' + profile, label: 'AMap · ' + labels[profile] })
      }
    }
    for (const p of activePlugins) {
      for (const prof of p.routeProfiles ?? []) opts.push({ key: `plugin:${p.id}/${prof.id}`, label: prof.label })
    }
    return opts
  }, [activePlugins, hasAmapKey, t])
}
