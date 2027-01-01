import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { setLanguage } from '../src/i18n'
import { parseItinerary, type ParsedLine } from '../src/geo/itinerary'
import type { Mode } from '../src/model'

afterEach(() => setLanguage('zh'))

function check(source: string, from: string, to: string, mode: Mode, start: string, end = start) {
  const line: ParsedLine = { source, from, to, mode, start, end }
  assert.deepEqual(parseItinerary(source, 2026), [line], source)
}

test('Chinese dates, short ranges and inline transport become editable ISO legs', () => {
  check('9月3日到9月7日 从旧金山到东京，坐飞机', '旧金山', '东京', 'plane', '2026-09-03', '2026-09-07')
  check('9 月 3 日到 7 日，从旧金山坐飞机到东京', '旧金山', '东京', 'plane', '2026-09-03', '2026-09-07')
  check('从九月三号到九月七号，我从旧金山坐飞机到东京', '旧金山', '东京', 'plane', '2026-09-03', '2026-09-07')
  check('9月8日从SFO坐飞机到SEA', 'SFO', 'SEA', 'plane', '2026-09-08')
  check('9月8日 东京到京都 高铁', '东京', '京都', 'bullet', '2026-09-08')
  check('9月8日从东京坐新干线到大阪', '东京', '大阪', 'bullet', '2026-09-08')
  check('9月1号到9月3号从A到B坐飞机', 'A', 'B', 'plane', '2026-09-01', '2026-09-03')
  check(
    '二〇二六年九月二十日到二十三日 从上海虹桥站乘坐动车到南京南站',
    '上海虹桥站',
    '南京南站',
    'bullet',
    '2026-09-20',
    '2026-09-23'
  )
  check('9月3日，从苏州出发，乘坐火车前往上海虹桥火车站', '苏州', '上海虹桥火车站', 'train', '2026-09-03')
  check('9月1日 从A到B，交通方式：徒步', 'A', 'B', 'hike', '2026-09-01')
  check('9月1日 从A到B（高铁）', 'A', 'B', 'bullet', '2026-09-01')
  check('12月31日至1月2日 上海飞往香港', '上海', '香港', 'plane', '2026-12-31', '2027-01-02')
  check('2024年2月29日 上海-北京 自驾', '上海', '北京', 'car', '2024-02-29')
})

test('transport tokens match all modes, keeping hiking separate from walking', () => {
  const examples: Record<Exclude<Mode, 'home'>, string[]> = {
    plane: ['飞机', 'flight', 'by air', '🛫', '航班 CA123'],
    bullet: ['新干线', '动车组', 'high-speed rail', 'bullet train', '🚅'],
    train: ['火车', '地铁', 'train', 'rail', '🚂'],
    car: ['汽车', '自驾', 'drive', 'road trip', 'by road', '🚗'],
    ship: ['轮船', 'boat', '🚢'],
    ferry: ['轮渡', '渡轮', 'ferry', '⛴'],
    stay: ['打卡', '停留', 'stay'],
    bus: ['公交车', '巴士', '长途汽车', 'bus', 'shuttle bus', '🚌'],
    bike: ['骑行', '自行车', 'bike', 'cycling', '🚴🏻‍♀️'],
    hike: ['徒步', '登山', '爬山', '徒步旅行', 'hiking trail', 'hike', 'trekking', '🥾'],
    walk: ['步行', '走路', 'walk', 'on foot', '🚶'],
    ufo: ['飞碟', 'UFO', '🛸'],
  }
  for (const [mode, words] of Object.entries(examples)) {
    for (const word of words)
      check('09.01-09.03 上海 → 东京 ' + word, '上海', '东京', mode as Mode, '2026-09-01', '2026-09-03')
  }
  check('09.01-09.03 上海 → 东京 ✈️', '上海', '东京', 'plane', '2026-09-01', '2026-09-03')
  check('9/8 札幌 徒步 小樽', '札幌', '小樽', 'hike', '2026-09-08')
  check('9月9号 札幌🚆小樽', '札幌', '小樽', 'train', '2026-09-09')
})

test('unknown locations, freeform addresses, English aliases and punctuation are preserved', () => {
  check('9月8日从甲山徒步到乙村', '甲山', '乙村', 'hike', '2026-09-08')
  check(
    'Sep 3–7, 2026 from San Francisco to Tokyo by plane',
    'San Francisco',
    'Tokyo',
    'plane',
    '2026-09-03',
    '2026-09-07'
  )
  check('2025/09/01 from San Francisco to San José by car', 'San Francisco', 'San José', 'car', '2025-09-01')
  check('9.3 Saint-Paul to Los-Angeles by road', 'Saint-Paul', 'Los-Angeles', 'car', '2026-09-03')
  check('9.3 SFO-LAX flight', 'SFO', 'LAX', 'plane', '2026-09-03')
  check(
    '9.3 1 Market St, San Francisco → 1 Lombard St, San Francisco 自驾',
    '1 Market St, San Francisco',
    '1 Lombard St, San Francisco',
    'car',
    '2026-09-03'
  )
})

test('tabular input recognizes headers, tab-separated fields and quoted CSV addresses', () => {
  check('2026-09-05,2026-09-07,上海,北京,飞机', '上海', '北京', 'plane', '2026-09-05', '2026-09-07')
  check('9/3\t9/4\t旧金山\t东京\t飞机', '旧金山', '东京', 'plane', '2026-09-03', '2026-09-04')
  check('9月3日，旧金山，东京，飞机', '旧金山', '东京', 'plane', '2026-09-03')
  check(
    '9月3日,,"1 Market Street, San Francisco",SFO,car',
    '1 Market Street, San Francisco',
    'SFO',
    'car',
    '2026-09-03'
  )
  const lines = parseItinerary(
    '日期,出发地,目的地,交通方式\r\n\n9月3日,旧金山,东京,飞机\r\n9/4 东京→大阪 高铁；9/5 大阪→奈良 bus\n',
    2030
  )
  assert.equal(lines.length, 3)
  assert.deepEqual(
    lines.map((row) => row.mode),
    ['plane', 'bullet', 'bus']
  )
  assert.deepEqual(
    lines.map((row) => row.start),
    ['2030-09-03', '2030-09-04', '2030-09-05']
  )
  assert.ok(lines.every((row) => !row.error))
  assert.deepEqual(parseItinerary(' \r\n \n', 2026), [])
})

test('invalid and incomplete rows stay visible for correction', () => {
  const cases: [string, RegExp][] = [
    ['上海到北京 飞机', /日期/],
    ['2月29日 从上海到东京 飞机', /日期/],
    ['2025-04-31,2025-05-01,广州,北京,飞机', /日期/],
    ['9月7日到9月3日 从旧金山到东京 飞机', /早于/],
    ['9月3日 从上海到北京', /交通方式/],
    ['9月3日 从上海坐火箭到北京', /交通方式/],
    ['9月3日 上海→北京→东京 飞机', /一段/],
    ['9月3日 到东京 飞机', /出发地/],
    ['9月3日 上海到 坐火车', /目的地/],
    ['9/3,,大阪,轮船', /出发地/],
    [',9/4,东京,大阪,火车', /日期/],
  ]
  for (const [source, expected] of cases) {
    const [row] = parseItinerary(source, 2026)
    assert.equal(row.source, source)
    assert.match(row.error ?? '', expected, source)
  }
})

test('A standalone check-in needs just one place, and a ferry terminal can be the origin', () => {
  check('8月12日 Kyoto 打卡', 'Kyoto', 'Kyoto', 'stay', '2026-08-12')
  check('8月18日 从鹿儿岛轮渡码头坐渡轮到樱岛码头', '鹿儿岛轮渡码头', '樱岛码头', 'ferry', '2026-08-18')
})

test('English mode understands common prose, short date ranges and ISO date spans', () => {
  setLanguage('en')
  check(
    'Sep 3–7 from San Francisco to Tokyo by plane',
    'San Francisco',
    'Tokyo',
    'plane',
    '2026-09-03',
    '2026-09-07'
  )
  check('Sep 8 Tokyo to Kyoto by bullet train', 'Tokyo', 'Kyoto', 'bullet', '2026-09-08')
  check('Sep 9 Kyoto to Nara by bike', 'Kyoto', 'Nara', 'bike', '2026-09-09')
  check('Sep 10 Check-in at Nara', 'Nara', 'Nara', 'stay', '2026-09-10')
  check('Sep 10 Hike from Nara to Nara Park', 'Nara', 'Nara Park', 'hike', '2026-09-10')
  check('Visit New York City on June 3, 2027', 'New York City', 'New York City', 'stay', '2027-06-03')
  check('July 2, 2025 — San Francisco to Tokyo by plane', 'San Francisco', 'Tokyo', 'plane', '2025-07-02')
  check('3rd–7th Sept. 2024 — London → Paris — Train', 'London', 'Paris', 'train', '2024-09-03', '2024-09-07')
  check('February 29, 2024 | Boston → New York | Train', 'Boston', 'New York', 'train', '2024-02-29')
  check(
    'Aug 29 through September 3, 2025 from SFO to BOS by flight',
    'SFO',
    'BOS',
    'plane',
    '2025-08-29',
    '2025-09-03'
  )
  check('Dec 29–Jan 3, 2027 from SFO to BOS by flight', 'SFO', 'BOS', 'plane', '2026-12-29', '2027-01-03')
  check(
    '2026-12-31–2027-01-02 Drive from San Francisco to New York City',
    'San Francisco',
    'New York City',
    'car',
    '2026-12-31',
    '2027-01-02'
  )
  check('12/31/2026–01/02/2027 Tokyo > Madrid by air', 'Tokyo', 'Madrid', 'plane', '2026-12-31', '2027-01-02')
  check('March 10 from London to Paris by high-speed rail', 'London', 'Paris', 'bullet', '2026-03-10')
  check('Apr 15 I took the ferry from Helsinki to Tallinn', 'Helsinki', 'Tallinn', 'ferry', '2026-04-15')
  check('May 22 from Kyoto to Uji on foot', 'Kyoto', 'Uji', 'walk', '2026-05-22')
  check('9 月 8 日 西湖 打卡', '西湖', '西湖', 'stay', '2026-09-08')
})

test('English and Chinese address names survive prose and table separators', () => {
  setLanguage('en')
  check('Sep 3 1 May Road to 2 Main Street by car', '1 May Road', '2 Main Street', 'car', '2026-09-03')
  check('May 3 Fly from LAX to 101 Pacific Drive', 'LAX', '101 Pacific Drive', 'plane', '2026-05-03')
  check(
    '九月三号到九月七号 从一号航站楼到二号航站楼，坐巴士',
    '一号航站楼',
    '二号航站楼',
    'bus',
    '2026-09-03',
    '2026-09-07'
  )
  check(
    'Sep 3 Seattle–Tacoma International Airport to Tokyo by flight',
    'Seattle–Tacoma International Airport',
    'Tokyo',
    'plane',
    '2026-09-03'
  )
  check(
    'Sep 3, 1 Market St, San Francisco → 321 First St, Seattle by car',
    '1 Market St, San Francisco',
    '321 First St, Seattle',
    'car',
    '2026-09-03'
  )
  check(
    '"Sep 3, 2027","Sep 5, 2027","San Francisco, CA",Seattle,plane',
    'San Francisco, CA',
    'Seattle',
    'plane',
    '2027-09-03',
    '2027-09-05'
  )
  check('9/3;9/4;New York;Tokyo;flight', 'New York', 'Tokyo', 'plane', '2026-09-03', '2026-09-04')
  check('2026-09-04,,Nara Park,,Check-in', 'Nara Park', 'Nara Park', 'stay', '2026-09-04')
  const trips = parseItinerary(
    'Jul 1 Visit New York City; Jul 2–4 Paris to Tokyo by flight; July 5 Osaka to Kyoto by bike',
    2026
  )
  assert.deepEqual(
    trips.map((trip) => trip.mode),
    ['stay', 'plane', 'bike']
  )
  assert.ok(trips.every((trip) => !trip.error))
})

test('English validation flags unknown travel modes independently from translated text', () => {
  setLanguage('en')
  const errors = [
    ['Feb 29 from San Francisco to Tokyo by air', /year, month and day/],
    ['May 4–3 New York to Miami by train', /before the start date/],
    ['Sep 3 from Denver to Santa Fe by rocket', /travel mode/],
    ['Sep 3 Boston → London → Berlin by plane', /one trip per line/],
    ['from Paris to Lyon by train', /Enter a date/],
    ['May 3 from Seattle by boat', /starting point/],
  ] as const
  for (const [text, expected] of errors) {
    const [trip] = parseItinerary(text, 2026)
    assert.match(trip.error ?? '', expected, text)
    assert.doesNotMatch(trip.error ?? '', /\p{Script=Han}/u)
    assert.equal(!!trip.missingMode, text.endsWith('rocket'))
  }
  const [unknown] = parseItinerary('Sep 3 from Denver to Santa Fe by rocket', 2026)
  assert.deepEqual([unknown.from, unknown.to], ['Denver', 'Santa Fe'])
})

test('Chinese home markers set both endpoints to the same residence', () => {
  for (const phrase of [
    '家 云帆镇',
    '住在云帆镇',
    '家在云帆镇',
    '云帆镇 家',
    '居住地：云帆镇',
    '云帆镇 居住地',
    '🏡 云帆镇',
  ]) {
    check('8月2日 ' + phrase, '云帆镇', '云帆镇', 'home', '2026-08-02')
  }
  check('八月三日搬到星河屿', '星河屿', '星河屿', 'home', '2026-08-03')
  check('8月3日到8月7日 我住在星河屿', '星河屿', '星河屿', 'home', '2026-08-03', '2026-08-07')
  assert.match(parseItinerary('8月2日 家', 2026)[0].error ?? '', /居住地/)
})

test('English home phrases use a complete place name, including multi-word names', () => {
  setLanguage('en')
  for (const phrase of [
    'Home in Cloudwick Bay',
    'Cloudwick Bay Home',
    'HOME AT Cloudwick Bay',
    'My home in Cloudwick Bay',
    'Moved to Cloudwick Bay',
  ]) {
    check('Aug 2 ' + phrase, 'Cloudwick Bay', 'Cloudwick Bay', 'home', '2026-08-02')
  }
  check('Aug 3–7 I moved to Dawnshore', 'Dawnshore', 'Dawnshore', 'home', '2026-08-03', '2026-08-07')
  for (const address of ['123 Dawnshore Drive', '12 May Road', '45 Willowcloud Walk']) {
    check('Aug 3 Home at ' + address, address, address, 'home', '2026-08-03')
  }
  assert.match(parseItinerary('Aug 2 Home in', 2026)[0].error ?? '', /home location/)
})

test('Home spreadsheet rows accept one place, including quoted addresses and either empty endpoint', () => {
  check('8/2,星河屿,家', '星河屿', '星河屿', 'home', '2026-08-02')
  check(
    '8/2,,"1 Moonbeam Way, Cloudwick Bay",,Home',
    '1 Moonbeam Way, Cloudwick Bay',
    '1 Moonbeam Way, Cloudwick Bay',
    'home',
    '2026-08-02'
  )
  check('8/2,,,星河屿,居住地', '星河屿', '星河屿', 'home', '2026-08-02')
  check('8/2,,Cloudwick Bay,Home', 'Cloudwick Bay', 'Cloudwick Bay', 'home', '2026-08-02')
  check('8/2;8/5;Cloudwick Bay;Home', 'Cloudwick Bay', 'Cloudwick Bay', 'home', '2026-08-02', '2026-08-05')
  check('8/2\t8/5\t星河屿\t\t家', '星河屿', '星河屿', 'home', '2026-08-02', '2026-08-05')
  const rows = parseItinerary('Date,Place,Mode\n8/2,"Cloudwick Bay, North",Home\n8/3,Dawnshore,home', 2026)
  assert.deepEqual(
    rows.map(({ from, to, mode }) => [from, to, mode]),
    [
      ['Cloudwick Bay, North', 'Cloudwick Bay, North', 'home'],
      ['Dawnshore', 'Dawnshore', 'home'],
    ]
  )
  assert.ok(rows.every((row) => !row.error))
  assert.match(parseItinerary('8/2,云帆镇,星河屿,家', 2026)[0].error ?? '', /一个地点/)
})

test('Home words in routes and check-ins retain the full original place', () => {
  check('8月2日 从国家公园到张家界 自驾', '国家公园', '张家界', 'car', '2026-08-02')
  check('8月2日 从家到云帆镇坐巴士', '家', '云帆镇', 'bus', '2026-08-02')
  check('8月2日 云帆镇到家 高铁', '云帆镇', '家', 'bullet', '2026-08-02')
  check('8月2日 家 飞机 云帆镇', '家', '云帆镇', 'plane', '2026-08-02')
  check('8月2日 云帆镇 巴士 家', '云帆镇', '家', 'bus', '2026-08-02')
  check('8月2日 张家界 打卡', '张家界', '张家界', 'stay', '2026-08-02')
  check('8月2日 国家公园 打卡', '国家公园', '国家公园', 'stay', '2026-08-02')
  check('Aug 2 Home Park to Dawnshore by train', 'Home Park', 'Dawnshore', 'train', '2026-08-02')
  check('Aug 2 Homewood to Homestead by car', 'Homewood', 'Homestead', 'car', '2026-08-02')
  check('Aug 2 from Home to Dawnshore by bike', 'Home', 'Dawnshore', 'bike', '2026-08-02')
  check('Aug 2 Dawnshore to Home by bus', 'Dawnshore', 'Home', 'bus', '2026-08-02')
  check('Aug 2 Dawnshore Train Home', 'Dawnshore', 'Home', 'train', '2026-08-02')
  check('Aug 2 Visit Harbor Home', 'Harbor Home', 'Harbor Home', 'stay', '2026-08-02')
  check('Aug 2 Home Depot Check-in', 'Home Depot', 'Home Depot', 'stay', '2026-08-02')
  check('8/2,Home Park,Dawnshore,train', 'Home Park', 'Dawnshore', 'train', '2026-08-02')
  for (const place of [
    '张家界',
    '国家公园',
    '家园新镇',
    'Home Park',
    'Homewood',
    'Hometown',
    'Home Depot',
    'Oceanhome',
  ]) {
    const [row] = parseItinerary('8/2 ' + place, 2026)
    assert.notEqual(row.mode, 'home', place)
    assert.equal(row.missingMode, true, place)
  }
})
