import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Credits, ProjectCredit } from '../src/components/Credits'
import { setLanguage } from '../src/i18n'

afterEach(() => setLanguage('zh'))

const source = 'https://github.com/RuniJiang/travel-history'
const upstream = 'https://github.com/lan1177/travel-map'

function links(markup: string) {
  const anchors = markup.match(/<a [^>]+>/g) ?? []
  return anchors.map((tag) => {
    assert.match(tag, /target="_blank"/)
    assert.match(tag, /rel="noopener noreferrer"/)
    return tag.match(/href="([^"]+)"/)?.[1]
  })
}

for (const language of ['zh', 'en'] as const) {
  test(language + ' credits distinguish the creator, upstream artwork and editor source', () => {
    setLanguage(language)
    const home = language === 'zh' ? 'https://runi-jiang.com/zh' : 'https://runi-jiang.com/'
    const footer = renderToStaticMarkup(createElement(Credits, { onHelp() {} }))
    assert.deepEqual(links(footer), [home, upstream, source])
    assert.match(footer, /Runi Jiang/)
    assert.match(footer, /Travel Map by lan1177/)
    assert.match(footer, language === 'zh' ? /在 GitHub 上 Star/ : /Star on GitHub/)
    const credit = renderToStaticMarkup(createElement(ProjectCredit))
    assert.deepEqual(links(credit), [home, source])
    assert.match(credit, language === 'zh' ? /查看源码/ : /View source on GitHub/)
  })
}
