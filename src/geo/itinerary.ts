import { isStationary, type Mode } from '../model'
import { tr } from '../i18n'

export type ParsedLine = {
  source: string
  from: string
  to: string
  start: string
  end: string
  mode: Mode
  missingMode?: true
  error?: string
}

// Longer, more specific alternatives come first (e.g. "bullet train" before "train").
const aliases: [Mode, RegExp][] = [
  ['ufo', /飞碟|飛碟|🛸|\b(?:ufo|flying saucer)\b/],
  [
    'bullet',
    /高铁|高鐵|新干线|新幹線|动车组?|動車組?|城际列车|🚄|🚅|\b(?:bullet(?: train)?|high[ \u2010\u2011-]?speed(?: rail(?:way)?| train)?|shinkansen|hsr|eurostar|tgv)\b/,
  ],
  [
    'plane',
    /飞机|飛機|飞行|航班(?:\s*[a-z]{2}\s*\d{1,4})?|搭机|乘机|飞|✈|🛫|🛬|🛩|\b(?:air(?:plane)?|aeroplane|plane|flights?(?:\s*[a-z]{2}\s*\d{1,4})?|fly|flew|flying|jet)\b/,
  ],
  [
    'train',
    /火车|火車|铁路|列车|轻轨|地铁|🚂|🚆|🚇|🚈|🚞|\b(?:train|rail(?:road|way)?|metro|subway|tram|amtrak|light rail)\b/,
  ],
  ['ferry', /轮渡|渡轮|渡船|渡輪|⛴|\bferry\b/],
  ['stay', /打卡|停留|📷|\b(?:stay(?:ed|ing)?|check(?:ed)?[ \u2010\u2011-]?in|visit(?:ed|ing)?)\b/],
  ['ship', /轮船|游船|游艇|邮轮|游轮|快艇|船|🚢|⛴|⛵|🛳|🚤|\b(?:boat|ship|cruise|sail(?:ed|ing)?|by sea)\b/],
  ['bus', /巴士|公交车?|大巴车?|长途汽车|公共汽车|客车|🚌|🚍|🚎|\b(?:shuttle(?: bus)?|coach|bus)\b/],
  [
    'car',
    /自驾[游车]?|开车|驾车|開車|租车|打车|小汽车|汽车|轿车|拼车|出租车|网约车|🚗|🚙|🚕|🚘|\b(?:car|drive|drove|driving|road(?:[ -]?trip)?|auto(?:mobile)?|taxi|uber|lyft)\b/,
  ],
  ['bike', /骑行|骑自行车|自行车|单车|骑车|🚲|🚴|🚵|\b(?:biked?|bicycle|cycl(?:e|ed|ing)|biking)\b/],
  [
    'hike',
    /徒步(?:旅行|登山|走)?|登山|爬山|远足|健行|🥾|🧗|\b(?:hiking(?: trail| trip)?|hike|hiked|trek(?:king)?|mountaineering|mountain climbing)\b/,
  ],
  ['walk', /步行|走路|散步|走|🚶|👣|\b(?:walk(?:ing|ed)?|on foot|foot)\b/],
]
const modes = aliases.map(([mode, pattern]) => {
  const term =
    '(?:乘坐|搭乘|换乘|乘|坐|搭|用|骑|\\b(?:by|via|take|took|taking|rode|on)(?:\\s+|-)(?:(?:the|an?)\\s+)?)?\\s*(?:' +
    pattern.source +
    ')\\uFE0F?'
  return {
    mode,
    whole: new RegExp('^' + term + '$', 'iu'),
    suffix: new RegExp(term + '$', 'iu'),
    prefix: new RegExp('^' + term + '(?=[\\s,:从由])', 'iu'),
  }
})

const tidy = (s: string) =>
  s.replace(/^[\s,:|;、。.!！]+|[\s,:|;、。.!！]+$/gu, '').replace(/^[-–—]\s+|\s+[-–—]$/gu, '')
const month =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\b\\.?'
const day = '(\\d{1,2})(?:st|nd|rd|th)?(?!\\d)'
const trailingYear = '(?:,?\\s+((?:18|19|20|21)\\d{2})(?!\\d))?'
const monthFirst = new RegExp('\\b(' + month + ')\\s+' + day + trailingYear, 'iu')
const dayFirst = new RegExp(
  '\\b(?:' + day + '\\s*(?:[-–—]|to|through)\\s*)?' + day + '\\s+(' + month + ')' + trailingYear,
  'iu'
)
const numericDate = /(?<!\d)(?:(\d{4})\s*[年./-]\s*)?(\d{1,2})\s*[月./-]\s*(\d{1,2})(?!\d)(?:\s*[号日])?/u
const usDate = /(?<!\d)(\d{1,2})\/(\d{1,2})\/(\d{4})(?!\d)/u
const shortDay = new RegExp('^(?:the\\s+)?' + day + '(?:\\s*[日号])?' + trailingYear, 'iu')
const range = /^\s*(?:至|到|[-~–—→]|\b(?:to|through|until|thru)\b)\s*/iu
const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
const monthNumber = (value: string) => months.indexOf(value.slice(0, 3).toLowerCase()) + 1

type DateToken = {
  index: number
  length: number
  year?: number
  month: number
  day: number
  endDay?: number
}

// Only consume the date span. In particular, a street name such as “1 May Road”
// later in the same line must not be rewritten as a date.
function readDate(text: string): DateToken | undefined {
  const found: DateToken[] = []
  const first = monthFirst.exec(text)
  if (first)
    found.push({
      index: first.index,
      length: first[0].length,
      year: first[3] ? Number(first[3]) : undefined,
      month: monthNumber(first[1]),
      day: Number(first[2]),
    })
  const reverse = dayFirst.exec(text)
  if (reverse)
    found.push({
      index: reverse.index,
      length: reverse[0].length,
      year: reverse[4] ? Number(reverse[4]) : undefined,
      month: monthNumber(reverse[3]),
      day: Number(reverse[1] ?? reverse[2]),
      endDay: Number(reverse[2]),
    })
  const us = usDate.exec(text)
  if (us)
    found.push({
      index: us.index,
      length: us[0].length,
      year: Number(us[3]),
      month: Number(us[1]),
      day: Number(us[2]),
    })
  const numeric = numericDate.exec(text)
  if (numeric)
    found.push({
      index: numeric.index,
      length: numeric[0].length,
      year: numeric[1] ? Number(numeric[1]) : undefined,
      month: Number(numeric[2]),
      day: Number(numeric[3]),
    })
  return found.sort((a, b) => a.index - b.index || b.length - a.length)[0]
}

function isoDate(year: number, month: number, day: number) {
  const value = [year, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-')
  return year >= 1000 &&
    year <= 9999 &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value + 'T')
    ? value
    : ''
}

function normalizeDates(text: string) {
  const number = (s: string) => {
    const digits = s
      .replaceAll('零', '〇')
      .replaceAll('两', '二')
      .replace(/[〇一二三四五六七八九]/g, (d) => String('〇一二三四五六七八九'.indexOf(d)))
    const [tens, ones] = digits.split('十')
    return ones === undefined ? digits : (tens || '1') + (ones || '0')
  }
  // Restrict numeral conversion to date phrases so an address like 一号航站楼 is preserved.
  return text.replace(
    /(?:[〇零一二两三四五六七八九十\d]{1,4}\s*年\s*)?[〇零一二两三四五六七八九十\d]{1,3}\s*月\s*[〇零一二两三四五六七八九十\d]{1,3}\s*[日号]?(?:\s*(?:到|至|[-~–—])\s*[〇零一二两三四五六七八九十\d]{1,3}\s*[日号])?/gu,
    (phrase) => phrase.replace(/[〇零一二两三四五六七八九十]{1,4}/gu, number)
  )
}

function dates(text: string, year: number, errors: string[]) {
  const first = readDate(text)
  if (!first) {
    errors.push(tr('请填写日期，例如 9月3日', 'Enter a date such as Sep 3'))
    return { start: '', end: '', rest: text }
  }
  let rest = text.slice(first.index + first.length)
  let last: DateToken | undefined
  const separator = range.exec(rest)
  if (separator) {
    const tail = rest.slice(separator[0].length)
    const full = readDate(tail)
    const short = shortDay.exec(tail)
    if (full?.index === 0) last = full
    else if (short)
      last = {
        index: 0,
        length: short[0].length,
        year: short[2] ? Number(short[2]) : undefined,
        month: first.month,
        day: Number(short[1]),
      }
    if (last) rest = tail.slice(last.length)
  }
  const rollover = first.month === 12 && last?.month === 1 ? 1 : 0
  const y = first.year ?? (last?.year ? last.year - rollover : year)
  const start = isoDate(y, first.month, first.day)
  const end = last
    ? isoDate(last.year ?? y + rollover, last.month, last.endDay ?? last.day)
    : isoDate(y, first.month, first.endDay ?? first.day)
  if (!start || !end) errors.push(tr('日期无效，请检查年月日', 'Check the year, month and day'))
  else if (end < start) errors.push(tr('结束日期早于出发日期', 'The end date is before the start date'))
  const before = tidy(text.slice(0, first.index))
    .replace(/^(?:从|在|日期|旅行日期|date)$/iu, '')
    .replace(/\b(?:on|from|departing)$/iu, '')
  return { start, end, rest: tidy(before + ' ' + rest) }
}

// Accept spreadsheet rows as well as text. A quoted CSV field may contain commas.
function fields(text: string) {
  const sep = text.includes('\t') ? '\t' : text.includes('|') ? '|' : text.includes(';') ? ';' : ','
  const parts: string[] = []
  let quoted = false
  let field = ''
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"'
        i++
      } else quoted = !quoted
    } else if (!quoted && text[i] === sep) {
      parts.push(field.trim())
      field = ''
    } else field += text[i]
  }
  parts.push(field.trim())
  return parts
}

const connector = /[-=]*>|[→➡➜➞⟶⇢]\uFE0F?|到达?|前往|抵达|去往|驶往|至|去|往|\bto\b|\s+[-/~–—]\s+/iu
const compactDash = /(?<=[\p{Script=Han}A-Z])[-~](?=[\p{Script=Han}A-Z])|[–—]/u
const symbol = /[✈🛫🛬🛩🚄🚅🚆🚂🚇🚈🚞🚗🚙🚕🚘🚢⛴⛵🛳🚤🚍🚌🚎🚲🚴🚵🚶👣🥾🧗🛸]\uFE0F?/u

// A home is a single place, never a transport token. In particular, don't
// match 家 inside a name or strip "Home" from "Home Park" or "Home Depot".
const homeField = /^(?:家|居住地|home|residence|🏠|🏡)\uFE0F?$/iu
const homePrefix =
  /^(?:(?:我(?:们)?)?(?:家在|(?:居)?住在|搬(?:家)?到|搬至)|(?:家|居住地)(?=[\s,:|;])|(?:my\s+)?(?:home|residence)\s+(?:in|at)\b|(?:i\s+|we\s+)?moved\s+to\b|(?:home|residence)\s*:|[🏠🏡]\uFE0F?)/iu
const homeSuffix = /(?:[\s,:|;]+(?:家|居住地|home|residence)|[🏠🏡]\uFE0F?)$/iu

const routeParts = (body: string) => (body.includes(',') ? body.split(/\s*,\s*/) : body.split(/\s+/))

function homeLocation(text: string) {
  if (homeField.test(text)) return ''
  const prefix = homePrefix.exec(text)
  const suffix = homeSuffix.exec(text)
  if (!prefix && !suffix) return
  const place = tidy(prefix ? text.slice(prefix[0].length) : text.slice(0, suffix!.index))
  if (connector.test(place) || compactDash.test(place) || symbol.test(place)) return
  // Preserve "Cloudwick Train Home" and "Visit Maple Home", but don't
  // interpret the end of a street address as an instruction to drive.
  const parts = routeParts(text)
  if (parts.length === 3 && modes.some((spec) => spec.whole.test(parts[1]))) return
  const street = /\d+\s+[^,]*\b(?:drive|road|walk)$/iu.test(place)
  if (!street && modes.some((spec) => (prefix ? spec.suffix.test(place) : spec.prefix.test(place)))) return
  return place
}

function route(text: string, errors: string[]) {
  let mode: Mode | undefined
  const strip = (part: string, edge: 'prefix' | 'suffix') => {
    for (const spec of modes) {
      const match = spec[edge].exec(part)
      if (!match) continue
      if (
        edge === 'suffix' &&
        /^drive$/i.test(match[0].trim()) &&
        /\d+\s+[^,]*$/u.test(part.slice(0, match.index))
      )
        continue
      mode = spec.mode
      return tidy(part.slice(0, match.index) + part.slice(match.index + match[0].length))
    }
    return part
  }
  // Prefer an explicit trailing transport so station names such as 上海虹桥火车站 survive.
  const clean = text
    .replace(/(?:交通工具|交通方式|出行方式|\b(?:travel )?mode\b)\s*[:=]?\s*/giu, '')
    .replace(/^(?:we|I)\s+(?=(?:went|took|drove|flew|rode|hiked|walked|visited|stayed|cycled)\b)/iu, '')
    .replace(/\(([^()]*)\)\s*$/u, (match, token) =>
      modes.some((s) => s.whole.test(token.trim())) ? ' ' + token : match
    )
  const home = homeLocation(clean)
  if (home !== undefined) return { from: home, to: home, mode: 'home' as const }
  // "Fly from … to Ocean Drive" starts with a mode and ends with a street.
  const leading = modes.some(({ prefix, mode }) => {
    const match = prefix.exec(clean)
    return match && (mode === 'stay' || /^\s+from\b/iu.test(clean.slice(match[0].length)))
  })
  let body = strip(tidy(clean), leading ? 'prefix' : 'suffix')
  if (!mode) body = strip(body, 'prefix')
  body = body.replace(/^(?:我们?)?(?:从(?!化)|由(?!布院)|from\b)\s*/iu, '')
  if (mode === 'stay') body = body.replace(/^(?:at|in)\s+/iu, '')
  let split = connector.exec(body) ?? compactDash.exec(body)
  if (!split && isStationary(mode)) return { from: body, to: body, mode }
  if (!split && !mode) {
    const icon = symbol.exec(body)
    if (icon) {
      mode = modes.find((spec) => spec.whole.test(icon[0]))?.mode
      split = icon
    } else if (/飞(?![机碟行])/.test(body)) {
      mode = 'plane'
      split = /飞(?![机碟行])/.exec(body)
    }
  }
  let from = '',
    to = ''
  if (split) {
    from = tidy(body.slice(0, split.index))
    to = tidy(body.slice(split.index + split[0].length))
    if (!mode) from = strip(from, 'suffix')
    from = tidy(from.replace(/出发$/, ''))
    if (connector.test(to)) errors.push(tr('每行请只填写一段行程', 'Use one trip per line'))
  } else {
    const parts = routeParts(body)
    const middle = parts.length === 3 && !mode && modes.find((m) => m.whole.test(parts[1]))
    if (middle) {
      mode = middle.mode
      from = parts[0]
      to = parts[2]
    } else if (parts.length === 2) [from, to] = parts
    else if (body) from = body
  }
  if (!mode) {
    // Keep the endpoints editable even when an explicit mode isn't recognized.
    const unknown = /(?:乘坐|搭乘|坐|乘|搭|\bby\s+)[^,]+$/iu
    from = tidy(from.replace(unknown, ''))
    to = tidy(to.replace(unknown, ''))
  }
  return { from, to, mode }
}

function parseLine(source: string, year: number): ParsedLine | undefined {
  const text = normalizeDates(
    source
      .normalize('NFKC')
      .replace(/^[-*•]\s+/, '')
      .replace(/\p{Emoji_Modifier}|\u200d[♀♂]\uFE0F?/gu, '')
  )
  const errors: string[] = []
  const row = fields(text)
  if (/^(?:开始日期|出发日期|日期|(?:start|departure)(?:[ _]date)?|date)$/i.test(row[0]) && row.length >= 3)
    return
  // Home rows may also omit the second location column entirely.
  if (row.length === 3 && homeField.test(row[2])) row.splice(2, 0, '')
  else if (row.length === 4 && homeField.test(row[3]) && row[1] && !dates(row[1], year, []).rest)
    row.splice(3, 0, '')
  const tabular =
    (row.length === 4 || row.length === 5) &&
    (row[0] === '' || !dates(row[0], year, []).rest) &&
    !row.slice(1).some((field) => connector.test(field))
  const when = row.length === 5 && row[0] && row[1] ? row[0] + ' ~ ' + row[1] : row[0]
  const { start, end, rest } = dates(tabular ? when : text, year, errors)
  if (tabular && rest) errors.push(tr('结束日期无效', 'Enter a valid end date'))
  const trip = tabular
    ? {
        from: row.at(-3)!.replace(/^(?:从|由|from\b)\s*/iu, ''),
        to: row.at(-2)!.replace(/^(?:到达?|至|to\b)\s*/iu, ''),
        mode: homeField.test(row.at(-1)!)
          ? ('home' as const)
          : modes.find((m) => m.whole.test(row.at(-1)!))?.mode,
      }
    : route(rest, errors)
  const { mode } = trip
  const single = isStationary(mode)
  const from = trip.from || (single ? trip.to : '')
  const to = trip.to || (single ? trip.from : '')
  if (mode === 'home' && from !== to)
    errors.push(tr('居住地只需一个地点，请核对这一行', 'Use one location for a home entry'))
  if (!from || !to)
    errors.push(
      mode === 'home'
        ? tr('请填写居住地', 'Enter a home location')
        : mode === 'stay'
          ? tr('请填写打卡地点', 'Enter a check-in location')
          : tr(
              '请填写出发地和目的地，用“到”或“→”连接',
              'Separate your starting point and destination with “to” or “→”'
            )
    )
  if (!mode)
    errors.push(
      tr('请检查交通方式，例如飞机、高铁、自驾或徒步', 'Add a travel mode such as flight, train, drive or hike')
    )
  return {
    source,
    from,
    to,
    start,
    end,
    mode: mode ?? 'plane',
    ...(!mode && { missingMode: true as const }),
    ...(errors.length && { error: errors.join(tr('。', '. ')) }),
  }
}

const newTrip = new RegExp(
  '[；;](?=\\s*(?:\\d{1,4}\\s*[年月./-]|(?:\\d{1,2}(?:st|nd|rd|th)?\\s+)?' + month + '\\s))',
  'iu'
)

/** Parse one leg per line locally. Never sends or resolves an address automatically. */
export function parseItinerary(text: string, year: number): ParsedLine[] {
  const lines: ParsedLine[] = []
  for (const row of text.split(/\r\n?|\n/)) {
    if (!row.trim()) continue
    // A semicolon may delimit either a spreadsheet field or a separate dated trip.
    const segments = row.split(/[；;]/)
    const table =
      (segments.length === 4 || segments.length === 5) &&
      (!segments[0].trim() || !dates(segments[0].trim(), year, []).rest) &&
      !segments.slice(1).some((field) => connector.test(field))
    const sources = table ? [row] : row.split(newTrip)
    for (const source of sources) {
      if (!source.trim()) continue
      const line = parseLine(source.trim(), year)
      if (line) lines.push(line)
    }
  }
  return lines
}
