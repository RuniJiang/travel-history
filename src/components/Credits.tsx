import { ArrowUpRight, BookOpen, Star } from 'lucide-react'
import { tr } from '../i18n'
import { FeedbackButton } from './Feedback'

const repository = 'https://github.com/RuniJiang/travel-history'
const external = { target: '_blank', rel: 'noopener noreferrer' }

function AuthorLink() {
  const label = tr('Runi Jiang 的个人主页', 'Runi Jiang’s portfolio')
  return (
    <a
      className="creator-link"
      href={tr('https://runi-jiang.com/zh', 'https://runi-jiang.com/')}
      aria-label={label}
      title={label}
      {...external}
    >
      Runi Jiang
      <ArrowUpRight aria-hidden="true" />
    </a>
  )
}

export function TravelMapLink() {
  return (
    <a href="https://github.com/lan1177/travel-map" {...external}>
      Travel Map by lan1177
    </a>
  )
}

export function ProjectCredit() {
  return (
    <p className="project-credit">
      {tr('旅行视频编辑器由 ', 'Travel History was built by ')}
      <AuthorLink />
      {tr(' 开发。', '. ')}
      <a href={repository} {...external}>
        {tr('在 GitHub 上查看源码', 'View source on GitHub')}
      </a>
    </p>
  )
}

export function Credits({ onHelp }: { onHelp: () => void }) {
  return (
    <footer className="credits">
      <span className="creator-credit">
        {tr('由 ', 'Made by ')}
        <AuthorLink />
        {tr(' 开发', '')}
      </span>
      <span className="original-credit">
        {tr('基于 ', 'Based on ')}
        <TravelMapLink />
        {tr(' 改编', '')}
      </span>
      <a
        className="star-project"
        href={repository}
        title={tr(
          '查看 Travel History 源码，喜欢的话点个 Star',
          'View the source and star Travel History on GitHub'
        )}
        {...external}
      >
        <Star aria-hidden="true" />
        {tr('在 GitHub 上 Star', 'Star on GitHub')}
      </a>
      <FeedbackButton />
      <button className="credits-help" onClick={onHelp}>
        <BookOpen aria-hidden="true" />
        {tr('使用帮助', 'Help')}
      </button>
    </footer>
  )
}
