import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { contactOptions, feedbackLink, maxMessage, stickerRequest, topicLabels } from '../src/feedback'
import { setLanguage } from '../src/i18n'
const to = contactOptions('demo-project/world-map', 'hello+suggestions@example.org')
afterEach(() => setLanguage('zh'))

test('Destinations are explicit and untrusted addresses never become links', () => {
  assert.deepEqual(contactOptions(), {})
  assert.deepEqual(contactOptions('https://example.org/a/b', 'x@mail.test?cc=other@example.org'), {})
  assert.deepEqual(contactOptions('demo-project/..', 'x@mail.test\r\nBcc:other@example.org'), {})
  assert.equal(to.issues, 'https://github.com/demo-project/world-map/issues')
  assert.equal(feedbackLink({}, 'github', 'general', 'A note'), undefined)
  assert.equal(feedbackLink({ issues: to.issues }, 'email', 'general', 'A note'), undefined)
  assert.equal(feedbackLink(to, 'github', 'general', '  \n  '), undefined)
  assert.equal(feedbackLink(to, 'email', 'general', 'x'.repeat(maxMessage + 1)), undefined)
})

test('A public draft contains only the topic, a short subject and the typed text', () => {
  for (const lang of ['zh', 'en'] as const) {
    setLanguage(lang)
    const note = 'Tokyo + Osaka & 東京?\nNext line #1 &labels=x'
    const link = feedbackLink(to, 'github', 'feature', note)!
    const url = new URL(link.href)
    assert.equal(url.origin + url.pathname, to.issues + '/new')
    assert.equal(url.searchParams.get('body'), note)
    assert.equal(url.searchParams.get('title'), '[' + topicLabels().feature + '] ' + note.split('\n')[0])
    assert.deepEqual(Array.from(url.searchParams.keys()), ['title', 'body'])
    assert.equal(url.hash, '')
    assert.equal(link.needsPaste, false)
  }
})

test('Private mail opens a draft without extra recipients and leaves plus signs and newlines intact', () => {
  setLanguage('en')
  const note = 'Convert + keep 4:5\nBcc: hello@example.org?cc=a&bcc=b'
  const link = feedbackLink(to, 'email', 'bug', note)!
  const url = new URL(link.href)
  assert.equal(url.protocol, 'mailto:')
  assert.equal(url.pathname, to.email)
  assert.equal(url.searchParams.get('subject'), '[Travel History] [Report a bug] Convert + keep 4:5')
  assert.equal(url.searchParams.get('body'), note.replace('\n', '\r\n'))
  assert.deepEqual(Array.from(url.searchParams.keys()), ['subject', 'body'])
  assert.ok(link.href.includes('%20') && link.href.includes('%2B'))
})

test('The sticker shortcut uses the editable search term and handles an empty search', () => {
  assert.equal(stickerRequest('   '), '')
  assert.equal(stickerRequest('   浅草 \n 寺 '), '希望增加「浅草 寺」的贴纸。')
  setLanguage('en')
  assert.equal(stickerRequest('Setouchi'), 'Please add a sticker for Setouchi.')
})

test('Long international messages are never silently truncated into a draft', () => {
  for (const channel of ['email', 'github'] as const) {
    const note = '山'.repeat(maxMessage)
    const link = feedbackLink(to, channel, 'general', note)!
    assert.ok(link.needsPaste)
    assert.equal(link.text, note)
    assert.equal(new URL(link.href).searchParams.has('body'), false)
    assert.ok(link.href.length < 1300)
  }
})
