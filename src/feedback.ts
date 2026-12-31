import { tr } from './i18n'

export type FeedbackTopic = 'general' | 'feature' | 'bug' | 'sticker'
export type Channel = 'email' | 'github'
export type Contact = { email?: string; issues?: string }
export const maxMessage = 800

export function contactOptions(repository?: string, email?: string): Contact {
  // Only plain repository names and individual addresses are allowed here. Never accept a URL from the query string.
  const options: Contact = {}
  if (
    repository &&
    /^[a-z\d][a-z\d-]{0,38}\/[a-z\d_.-]{1,100}$/i.test(repository) &&
    !/\/\.{1,2}$/.test(repository)
  ) {
    options.issues = 'https://github.com/' + repository + '/issues'
  }
  if (email && /^[a-z\d._+-]+@[a-z\d.-]+\.[a-z]{2,}$/i.test(email)) options.email = email
  return options
}

export const contact = contactOptions(
  import.meta.env?.VITE_FEEDBACK_REPO ?? 'RuniJiang/travel-history',
  import.meta.env?.VITE_FEEDBACK_EMAIL
)
export const feedbackEnabled = !!(contact.email || contact.issues)
export function topicLabels() {
  return {
    general: tr('其他想法', 'General'),
    feature: tr('功能建议', 'Feature request'),
    bug: tr('问题反馈', 'Report a bug'),
    sticker: tr('地点或贴纸', 'Place or sticker'),
  }
}

export function stickerRequest(query: string) {
  const subject = query.trim().replace(/\s+/g, ' ').slice(0, 120)
  return subject ? tr('希望增加「' + subject + '」的贴纸。', 'Please add a sticker for ' + subject + '.') : ''
}

// Only this explicit message and its category leave the editor. The caller never passes any project data.
export function feedbackLink(destination: Contact, channel: Channel, topic: FeedbackTopic, message: string) {
  const text = message.trim().replace(/\r\n?/g, '\n').replaceAll('\u0000', '').trim()
  if (!text || text.length > maxMessage) return
  const type = topicLabels()[topic]
  // Use a human-readable subject. Strip line breaks even when the caller pasted multiple paragraphs.
  const line = Array.from(text.split('\n', 1)[0].replace(/\s+/g, ' '))
  const title = '[' + type + '] ' + line.slice(0, 64).join('') + (line.length > 64 ? '…' : '')
  let base: string, url: string
  if (channel === 'github' && destination.issues) {
    base = destination.issues + '/new?' + new URLSearchParams({ title })
    url = base + '&' + new URLSearchParams({ body: text })
  } else if (channel === 'email' && destination.email) {
    // mailto treats "+" as a literal character. Use percent encoding for spaces and line breaks.
    const encode = (s: string) => new URLSearchParams({ v: s }).toString().slice(2).replaceAll('+', '%20')
    base = 'mailto:' + destination.email + '?subject=' + encode('[Travel History] ' + title)
    url = base + '&body=' + encode(text.replaceAll('\n', '\r\n'))
  } else return
  const needsPaste = url.length > (channel === 'github' ? 6100 : 1900)
  return { href: needsPaste ? base : url, needsPaste, text }
}
