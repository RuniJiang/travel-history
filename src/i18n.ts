export type Language = 'en' | 'zh'
let language: Language = 'zh'

export function getLanguage() {
  return language
}
export function setLanguage(value: Language) {
  language = value
}
export function tr(zh: string, en: string) {
  return language === 'en' ? en : zh
}

// Both published URLs point at one editor. Keep the original database name for existing drafts.
export function editorPath(pathname: string) {
  return /^\/travel(?:\/en)?(?:\/index\.html|\/)?$/.test(pathname) ? '/travel' : pathname
}
export function languageFor(url: URL, saved?: string | null, embedded?: string): Language {
  const explicit = url.searchParams.get('lang')
  if (explicit === 'zh' || explicit === 'en') return explicit
  if (editorPath(url.pathname) === '/travel' && url.pathname.startsWith('/travel/en')) return 'en'
  if (saved === 'en' || saved === 'zh') return saved
  return embedded === 'en' ? 'en' : 'zh'
}
export function languageURL(url: URL, next: Language) {
  const result = new URL(url.href)
  if (editorPath(url.pathname) === '/travel') {
    result.pathname = next === 'en' ? '/travel/en' : '/travel'
    result.searchParams.delete('lang')
  } else result.searchParams.set('lang', next)
  return result
}
function preferenceKey() {
  return 'travel-history:language:' + editorPath(location.pathname)
}
export function markLanguage(doc: HTMLElement) {
  doc.lang = tr('zh-CN', 'en')
  const title = doc.querySelector('title')
  if (title) title.textContent = tr('Travel History · 旅行视频手账', 'Travel History · Travel Video Editor')
  doc
    .querySelector('meta[name="description"]')
    ?.setAttribute(
      'content',
      tr(
        '在手绘地球上记录每一段旅程，选好交通工具，贴上照片，做成自己的旅行短片。',
        'Turn your travels into a video on a hand-drawn globe. Add routes, photos and stickers, then download your movie.'
      )
    )
}
export function initializeLanguage() {
  let saved: string | null = null
  try {
    saved = localStorage.getItem(preferenceKey())
  } catch {
    /* Storage can be disabled. */
  }
  setLanguage(languageFor(new URL(location.href), saved, document.documentElement.dataset.editorLanguage))
  markLanguage(document.documentElement)
}
export function switchLanguage(next: Language) {
  setLanguage(next)
  markLanguage(document.documentElement)
  try {
    localStorage.setItem(preferenceKey(), next)
  } catch {
    /* The editor still works in memory. */
  }
  if (location.protocol !== 'file:') {
    try {
      history.replaceState(history.state, '', languageURL(new URL(location.href), next))
    } catch {
      /* Embedded preview. */
    }
  }
}
