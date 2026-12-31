import { createContext, useContext, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Bug,
  Check,
  Copy,
  Lightbulb,
  Mail,
  MapPinPlus,
  MessageCircle,
  MessagesSquare,
  Send,
} from 'lucide-react'
import { tr } from '../i18n'
import {
  contact,
  feedbackEnabled,
  feedbackLink,
  maxMessage,
  stickerRequest,
  topicLabels,
  type Channel,
  type FeedbackTopic,
} from '../feedback'
import { Dialog } from './Common'

export type FeedbackSeed = { query?: string }
export const FeedbackContext = createContext<(seed: FeedbackSeed) => void>(() => {})
const topics = { feature: Lightbulb, bug: Bug, sticker: MapPinPlus, general: MessageCircle }

export function FeedbackButton({ query, className = '' }: { query?: string; className?: string }) {
  const open = useContext(FeedbackContext)
  if (!feedbackEnabled) return null
  const label = query === undefined ? tr('反馈与建议', 'Feedback') : tr('申请新贴纸', 'Request a sticker')
  return (
    <button
      type="button"
      className={'feedback-trigger ' + className}
      onClick={() => open({ query })}
      aria-label={label}
      title={label}
    >
      {query === undefined ? <MessagesSquare /> : <MapPinPlus />}
      <span>{label}</span>
    </button>
  )
}

export function FeedbackDialog({ seed, close }: { seed: FeedbackSeed; close: () => void }) {
  const [topic, chooseTopic] = useState<FeedbackTopic>(seed.query === undefined ? 'feature' : 'sticker')
  const [message, write] = useState(() => stickerRequest(seed.query ?? ''))
  const [channel, select] = useState<Channel>(contact.issues ? 'github' : 'email')
  const [copied, copyStatus] = useState<'no' | 'yes' | 'manual'>('no')
  const field = useRef<HTMLTextAreaElement>(null)
  const labels = topicLabels()
  const publicPost = channel === 'github'
  const placeholders = {
    feature: tr(
      '希望增加什么功能？它会怎么帮你记录旅程？',
      'What would make creating a travel video easier for you?'
    ),
    bug: tr(
      '你做了什么？原本期待什么，实际发生了什么？',
      'What did you try? What did you expect, and what happened instead?'
    ),
    sticker: tr('想去的地方、地标或想要的贴纸是什么？', 'Which city, landmark or sticker should we add?'),
    general: tr('写下你想告诉我的事…', 'What’s on your mind?'),
  }
  const link = feedbackLink(contact, channel, topic, message)
  async function copy() {
    try {
      await navigator.clipboard.writeText(message.trim())
      copyStatus('yes')
    } catch {
      field.current?.focus()
      field.current?.select()
      copyStatus('manual')
    }
  }
  const action = publicPost ? tr('前往 GitHub', 'Continue to GitHub') : tr('打开邮件', 'Open email app')
  const arrow = publicPost ? <ArrowUpRight /> : <Send />
  return (
    <Dialog
      title={tr('反馈与建议', 'Feedback')}
      size="feedback-dialog"
      close={close}
      footer={
        <>
          <button type="button" className="subtle feedback-copy" disabled={!link} onClick={copy}>
            {copied === 'yes' ? <Check /> : <Copy />}
            <span aria-live="polite">
              {copied === 'yes'
                ? tr('已复制', 'Copied')
                : copied === 'manual'
                  ? tr('请手动复制', 'Copy selection')
                  : tr('复制留言', 'Copy message')}
            </span>
          </button>
          {link?.needsPaste && copied === 'no' ? (
            <button type="button" className="primary" onClick={copy}>
              {tr('先复制长留言', 'Copy long message')}
              <Copy />
            </button>
          ) : link ? (
            <a
              className="primary"
              href={link.href}
              target={publicPost ? '_blank' : undefined}
              rel="noopener noreferrer"
            >
              {action}
              {arrow}
            </a>
          ) : (
            <button type="button" className="primary" disabled>
              {action}
              {arrow}
            </button>
          )}
        </>
      }
    >
      {contact.issues && (
        <a className="feedback-board" href={contact.issues} rel="noreferrer noopener" target="_blank">
          <MessagesSquare />
          <span>
            <b>{tr('查看建议板', 'Browse suggestions')}</b>
            <small>
              {tr(
                '看看已有的想法，点赞或参与讨论。',
                'See what others have requested, vote or join the discussion.'
              )}
            </small>
          </span>
          <ArrowUpRight />
        </a>
      )}
      <div role="group" aria-label={tr('反馈类别', 'Topic')} className="feedback-topics">
        {(Object.keys(topics) as FeedbackTopic[]).map((key) => {
          const Icon = topics[key]
          return (
            <button key={key} type="button" aria-pressed={topic === key} onClick={() => chooseTopic(key)}>
              <Icon />
              {labels[key]}
            </button>
          )
        })}
      </div>
      <label className="field feedback-message">
        <span>
          {tr('留言', 'Message')}
          <small aria-hidden="true">
            {message.length} / {maxMessage}
          </small>
        </span>
        <textarea
          ref={field}
          placeholder={placeholders[topic]}
          value={message}
          maxLength={maxMessage}
          rows={4}
          onChange={(e) => {
            write(e.target.value)
            copyStatus('no')
          }}
        />
      </label>
      {contact.issues && contact.email && (
        <div className="feedback-channel" role="group" aria-label={tr('发送方式', 'Send via')}>
          <button type="button" aria-pressed={publicPost} onClick={() => select('github')}>
            <MessagesSquare />
            {tr('公开讨论', 'Public issue')}
          </button>
          <button type="button" aria-pressed={!publicPost} onClick={() => select('email')}>
            <Mail />
            {tr('私下邮件', 'Private email')}
          </button>
        </div>
      )}
      <div className="feedback-help" aria-live="polite">
        {publicPost ? (
          <p>
            {tr(
              '登录 GitHub 确认后才会公开。请勿填写住址、票号等私人信息。',
              'Sign in to GitHub to review and post publicly. Leave out private details.'
            )}
          </p>
        ) : (
          <p>
            {tr(
              '请在邮件应用里确认发送。若未自动打开，可复制留言发到 ',
              'Send in your email app or copy your message to '
            )}
            <b>{contact.email}</b>
          </p>
        )}
        <p>{tr('不会附带你的项目、照片或行程。', 'No photos or trips are attached.')}</p>
        {link?.needsPaste && (
          <p className="feedback-long">
            {tr(
              '留言较长，请复制后粘贴到打开的草稿中。',
              'This message is long. Copy it first, then paste it into the draft.'
            )}
          </p>
        )}
      </div>
    </Dialog>
  )
}
