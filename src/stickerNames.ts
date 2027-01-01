// Display text is separate from the stable art filenames and original map data.
// The local geocoder uses the same English pin names without loading any images.
export type StickerText = { name: string; place: string; region: string }
type Row = [name: string, place: string, region: string, aliases?: string]

const labels: Record<string, Row> = {
  // Pins on the globe. Each pin can have more than one illustration.
  beijing: ['Great Wall at Mutianyu', 'Beijing', 'China'],
  guilin: ['Li River bamboo raft', 'Guilin', 'China'],
  xian: ['Terracotta Army', 'Xi’an', 'China', 'Terracotta Warriors'],
  fuji: ['Mount Fuji', 'Fujikawaguchiko', 'Japan', 'Mt Fuji Kawaguchiko'],
  nara: ['Bowing deer', 'Nara', 'Japan'],
  jeju: ['Jeju tangerines', 'Seogwipo', 'South Korea', 'mandarin oranges'],
  hanoi: ['Vietnamese drip coffee', 'Hanoi', 'Vietnam'],
  hoian: ['Silk lanterns', 'Hội An', 'Vietnam'],
  bagan: ['Brick pagoda', 'Bagan', 'Myanmar', 'Burma temple'],
  angkor: ['Angkor Wat', 'Siem Reap', 'Cambodia'],
  komodo: ['Komodo dragon', 'Komodo Island', 'Indonesia'],
  ella: ['Ceylon tea leaves', 'Ella', 'Sri Lanka'],
  agra: ['Taj Mahal', 'Agra', 'India'],
  cappadocia: ['Cappadocia hot air balloon', 'Göreme', 'Türkiye', 'Turkey'],
  'wadi-rum': ['Sandstone peaks', 'Wadi Rum', 'Jordan'],
  samarkand: ['Registan arch', 'Samarkand', 'Uzbekistan'],
  gobi: ['Bactrian camel', 'Khongor Sand Dunes', 'Mongolia', 'Khongoryn Els'],
  baikal: ['Lake Baikal blue ice', 'Khuzhir', 'Russia'],
  kochkor: ['Kyrgyz felt rug', 'Kochkor', 'Kyrgyzstan', 'shyrdak'],
  paris: ['Eiffel Tower', 'Paris', 'France'],
  'paris-croissant': ['Croissant', 'Paris', 'France'],
  amsterdam: ['Amsterdam bicycle', 'Amsterdam', 'Netherlands', 'bike Holland'],
  lisbon: ['Yellow tram', 'Lisbon', 'Portugal', 'streetcar Lisboa'],
  'lisbon-pastel': ['Portuguese custard tart', 'Lisbon', 'Portugal', 'pastel de nata Lisboa'],
  porto: ['Blue and white tile', 'Porto', 'Portugal', 'azulejo'],
  venice: ['Gondola', 'Venice', 'Italy', 'Venezia'],
  'venice-mask': ['Carnival mask', 'Venice', 'Italy', 'Venezia'],
  zermatt: ['Matterhorn', 'Zermatt', 'Switzerland'],
  london: ['Red double-decker bus', 'London', 'United Kingdom', 'UK Britain England'],
  barcelona: ['Park Güell mosaic lizard', 'Barcelona', 'Spain'],
  santorini: ['Blue-domed church', 'Oia', 'Greece'],
  lofoten: ['Red fishing cabin', 'Reine', 'Norway'],
  iceland: ['Strokkur geyser', 'Strokkur', 'Iceland'],
  finland: ['Reindeer', 'Inari', 'Finland', 'Lapland'],
  giza: ['Pyramids of Giza', 'Giza', 'Egypt'],
  fes: ['Moroccan tagine', 'Fes', 'Morocco', 'Fez tajine'],
  djenne: ['Great Mosque of Djenné', 'Djenné', 'Mali', 'mud brick'],
  lalibela: ['Rock-hewn church', 'Lalibela', 'Ethiopia'],
  serengeti: ['Wildebeest', 'Serengeti', 'Tanzania'],
  amboseli: ['African elephant', 'Amboseli', 'Kenya'],
  zanzibar: ['Cloves', 'Zanzibar City', 'Tanzania'],
  morondava: ['Baobab tree', 'Morondava', 'Madagascar'],
  namib: ['Dead tree and sand dunes', 'Sesriem', 'Namibia', 'Deadvlei'],
  'cape-town': ['Table Mountain', 'Cape Town', 'South Africa'],
  victoria: ['Victoria Falls', 'Livingstone', 'Zambia'],
  praslin: ['Coco de mer', 'Praslin Island', 'Seychelles', 'sea coconut'],
  'new-york': ['Statue of Liberty', 'New York', 'United States', 'NYC'],
  'san-francisco': ['Golden Gate Bridge', 'San Francisco', 'United States', 'SF Bay Area California'],
  yellowstone: ['American bison', 'Yellowstone National Park', 'United States', 'buffalo'],
  'grand-canyon': ['Grand Canyon', 'Grand Canyon', 'United States', 'Arizona'],
  alaska: ['Brown bear catching salmon', 'Brooks Falls', 'United States', 'Alaska'],
  banff: ['Canoe', 'Banff', 'Canada', 'Alberta'],
  quebec: ['Maple syrup', 'Québec City', 'Canada'],
  ilulissat: ['Icefjord icebergs', 'Ilulissat', 'Greenland'],
  'chichen-itza': ['Pyramid of Kukulcán', 'Chichén Itzá', 'Mexico', 'El Castillo'],
  michoacan: ['Mexican tamale', 'Pátzcuaro', 'Mexico', 'tamal'],
  arenal: ['Sloth', 'La Fortuna', 'Costa Rica'],
  havana: ['Classic car', 'Havana', 'Cuba'],
  galapagos: ['Galápagos giant tortoise', 'Puerto Ayora', 'Ecuador'],
  salento: ['Colombian coffee cherries', 'Salento', 'Colombia'],
  'machu-picchu': ['Machu Picchu terraces', 'Machu Picchu Pueblo', 'Peru', 'Aguas Calientes'],
  uyuni: ['Salt flats', 'Uyuni', 'Bolivia'],
  rio: ['Sugarloaf Mountain cable car', 'Rio de Janeiro', 'Brazil'],
  manaus: ['Amazon river dolphin', 'Manaus', 'Brazil'],
  'buenos-aires': ['Bandoneon', 'Buenos Aires', 'Argentina', 'accordion'],
  patagonia: ['Blue ice cliffs', 'Perito Moreno Glacier', 'Argentina'],
  'rapa-nui': ['Moai statues', 'Hanga Roa', 'Chile', 'Easter Island'],
  sydney: ['Sydney Opera House', 'Sydney', 'Australia'],
  reef: ['Clownfish', 'Great Barrier Reef', 'Australia'],
  uluru: ['Uluru', 'Uluru', 'Australia', 'Ayers Rock'],
  rottnest: ['Quokka', 'Rottnest Island', 'Australia'],
  stewart: ['Kiwi bird', 'Stewart Island', 'New Zealand', 'Rakiura'],
  kaikoura: ['Sperm whale tail', 'Kaikōura', 'New Zealand'],
  'bora-bora': ['Bora Bora outrigger canoe', 'Vaitape', 'French Polynesia'],
  hawaii: ['Kona coffee beans', 'Kailua-Kona', 'United States', 'Hawaii'],
  vanuatu: ['Sand drawing', 'Pentecost Island', 'Vanuatu'],
  'port-lockroy': ['Gentoo penguin', 'Port Lockroy', 'Antarctica'],
  naples: ['Margherita pizza', 'Naples', 'Italy', 'Napoli'],
  yakutsk: ['Woolly mammoth', 'Yakutsk', 'Russia'],
  'jellyfish-lake': ['Golden jellyfish', 'Jellyfish Lake', 'Palau'],
  'sao-tome': ['Cacao pod', 'São Tomé', 'São Tomé and Príncipe', 'cocoa'],
  churchill: ['Polar bear', 'Churchill', 'Canada', 'Manitoba'],

  // Additional travel, nature and landmark stickers.
  peaks: ['Snowy peaks', 'Mountains', 'Nature'],
  tent: ['Camping', 'Tent', 'Nature'],
  forest: ['Pine grove', 'Forest', 'Nature', 'trees woods'],
  'trail-sign': ['Trail sign', 'Signpost', 'Nature', 'hiking directions'],
  camera: ['Film camera', 'Photography', 'Travel', 'photos'],
  heart: ['Red heart', 'Love', 'Travel'],
  sun: ['Smiling sun', 'Sunny day', 'Nature', 'sunshine weather'],
  coffee: ['Coffee', 'Latte', 'Travel', 'cup'],
  shanghai: ['Oriental Pearl Tower', 'Shanghai', 'China'],
  kyoto: ['Torii gate', 'Kyoto', 'Japan', 'Fushimi Inari'],
  osaka: ['Takoyaki', 'Osaka', 'Japan'],
  tokyo: ['Tokyo Tower', 'Tokyo', 'Japan'],
  seattle: ['Space Needle', 'Seattle', 'United States', 'Washington'],
  'los-angeles': ['Palm trees on the beach', 'Los Angeles', 'United States', 'California LA'],
  singapore: ['Merlion', 'Singapore', 'Singapore'],
  suitcase: ['Suitcase', 'Departure', 'Travel', 'luggage baggage'],
  'space-needle': ['Space Needle in bloom', 'Space Needle', 'Seattle', '樱花 cherry blossoms Washington USA'],
  'great-wheel': ['Ferris wheel', 'Seattle Great Wheel', 'United States', 'Washington'],
  sakura: ['Cherry blossoms', 'Sakura', 'Nature', 'flowers'],
  'pike-place': ['Pike Place Market', 'Pike Place Market', 'Seattle', 'fish clock Washington USA'],
  rainier: ['Mount Rainier', 'Mount Rainier National Park', 'United States', 'Mt Rainier Washington'],
  ferry: ['Car ferry', 'Bainbridge Island Ferry Terminal', 'Transport', 'Puget Sound Seattle USA'],
  home: ['Home', 'Residence', 'Travel', 'house move hometown 搬家 住宅 房子 小屋 住在'],
  xiaoruo: ['Colorful Xiaoruo Village', 'Xiaoruo Village', 'Wenling, Zhejiang', 'China'],
  shenxianju: ['Ruyi Bridge', 'Shenxianju', 'Xianju, Zhejiang', 'China'],
  changyu: ['Changyu Caves', 'Changyu Caves', 'Wenling, Zhejiang', 'China Changyu Dongtian 长屿洞天'],
  zhongnan: ['Zhongnan Mountains', 'Zhongnan Mountains', 'Xi’an', 'China Qinling'],
  'joshua-tree': ['Joshua tree', 'Joshua Tree National Park', 'United States', 'California'],
  rollercoaster: ['Roller coaster', 'Six Flags Magic Mountain', 'Los Angeles', 'California USA'],
  starlight: ['Coast Starlight', 'Amtrak', 'Transport', 'train rail 火车 列车 USA'],
  jet: ['Red and blue jet', 'Airplane', 'Transport', 'passenger flight 飞机'],
  'flight-cancelled': ['Canceled flight', 'Turnaround', 'Travel', 'cancelled canceled flight cancellation'],
  wenling: ['Fishing boat', 'Wenling', 'Taizhou, Zhejiang', 'China'],
  hangzhou: ['West Lake', 'Hangzhou', 'China', 'Leifeng Pagoda Zhejiang 雷峰塔'],
  bellevue: ['Bellevue Downtown Park', 'Bellevue', 'United States', 'Washington'],
  bainbridge: ['Island lighthouse', 'Bainbridge Island', 'United States', 'Puget Sound Washington'],
  boston: ['Massachusetts State House', 'Boston', 'United States'],
  houston: ['Space shuttle', 'Houston', 'United States', 'Texas'],

  // Additional search terms let either language find vehicles by action or noun.
  plane: ['Plane', '', 'Transport', 'airplane flight fly 飞行'],
  bullet: ['High-speed train', '', 'Transport', 'bullet train rail Shinkansen 新干线'],
  car: ['Car', '', 'Transport', 'drive driving road trip 汽车 开车'],
  train: ['Train', '', 'Transport', 'steam locomotive rail 铁路'],
  ship: ['Ship', '', 'Transport', 'boat cruise sail 游轮'],
  bus: ['Bus', '', 'Transport', 'coach 公交车 大巴'],
  bike: ['Bicycle', '', 'Transport', 'bike biking cycling cycle 自行车 骑车'],
  hike: ['Hiking', '', 'Transport', 'hiker trek trekking 登山'],
  walk: ['Walking', '', 'Transport', 'on foot pedestrian walker 走路'],
  ufo: ['UFO', '', 'Transport', 'flying saucer spaceship 外星人'],
}

function stickerRow(idOrArt: string) {
  const id = idOrArt
    .split('/')
    .at(-1)!
    .replace(/\.webp$/i, '')
  return Object.hasOwn(labels, id) ? labels[id] : undefined
}

export function englishSticker(idOrArt: string): StickerText | undefined {
  const row = stickerRow(idOrArt)
  if (!row) return
  const [name, place, region] = row
  return { name, place, region }
}

const countryAliases: Record<string, string> = {
  'United States': 'USA America 美国',
  Seattle: 'United States USA 美国',
  'Los Angeles': 'United States USA 美国',
  'Wenling, Zhejiang': 'China 中国',
  'Xianju, Zhejiang': 'China 中国',
  'Taizhou, Zhejiang': 'China 中国',
  'Xi’an': 'China 中国',
}

// Match accents, curly apostrophes, dashes and full-width input without changing
// the text displayed on the sticker or stored in a project.
function normalized(text: string) {
  return text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
}

export function indexSticker(item: StickerText & { art: string }) {
  const english = englishSticker(item.art) ?? item
  const fields = [
    item.name,
    item.place,
    item.region,
    item.art,
    english.name,
    english.place,
    english.region,
    stickerRow(item.art)?.[3] ?? '',
    countryAliases[english.region] ?? '',
  ]
  const search = fields.map(normalized).join(' ')
  return { ...item, english, search }
}

export function stickerSearch(query: string) {
  // Separate adjacent Chinese and Latin terms too, e.g. "Paris铁塔".
  const words = query
    .trim()
    .replace(/(\p{Script=Han}+)/gu, ' $1 ')
    .split(/\s+/)
    .map(normalized)
    .filter(Boolean)
  return (search: string) => words.every((word) => search.includes(word))
}
