export type DeviceType = 'desktop' | 'tablet' | 'mobile'

export function getDeviceType(userAgent?: string): DeviceType {
  const ua = userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')

  const isTablet = /iPad|Android(?!.*Mobile)|Tablet|PlayBook|Silk/i.test(ua)
  const isMobile =
    /Android|iPhone|iPod|Opera Mini|IEMobile|WPDesktop|BlackBerry|Mobile/i.test(ua) && !isTablet

  if (isMobile) return 'mobile'
  if (isTablet) return 'tablet'
  return 'desktop'
}

export function isExamCapableDevice(userAgent?: string): boolean {
  const type = getDeviceType(userAgent)
  // Tablets only allowed in kiosk/MDM mode — we can't detect that from browser
  // so we only fully support desktop
  return type === 'desktop'
}

export function getMobileBlockMessage(): string {
  return 'Exams must be taken on a desktop or laptop computer. Mobile phones are not supported for exam-taking due to anti-cheat requirements. Please use a desktop or laptop to continue.'
}
