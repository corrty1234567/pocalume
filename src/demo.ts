import {
  blank,
  emptyEntity,
  emptyCard,
  emptyRecord,
  withStatus,
  type Entity,
  type Kind,
  type Status,
} from './model'

const groups = [
  [
    'IVE',
    '아이브',
    'IVE SWITCH',
    '2024-04-29',
    'Wonyoung 張員瑛|Yujin 安兪真|Gaeul 秋天|Rei 直井怜|Liz 金志垣|Leeseo 李瑞',
  ],
  ['aespa', '에스파', 'Armageddon', '2024-05-27', 'Karina 劉知珉|Winter 金旼炡|Giselle 吉賽兒|Ningning 寧寧'],
  [
    'NMIXX',
    '엔믹스',
    'Fe3O4: BREAK',
    '2024-01-15',
    'Sullyoon 雪允|Haewon 吳海嫄|Lily 莉莉|Bae 裴真率|Jiwoo 金智佑|Kyujin 張圭珍',
  ],
  [
    'NewJeans',
    'NJZ',
    'Get Up',
    '2023-07-21',
    'Hanni 范玉欣|Minji 金玟池|Danielle 丹妮兒|Haerin 姜諧潾|Hyein 李惠仁',
  ],
  [
    'LE SSERAFIM',
    'LSF',
    'EASY',
    '2024-02-19',
    'Chaewon 金采源|Sakura 宮脇咲良|Yunjin 許允眞|Kazuha 中村一葉|Eunchae 洪恩採',
  ],
  [
    'ENHYPEN',
    'EN-',
    'ROMANCE : UNTOLD',
    '2024-07-12',
    'Sunghoon 朴成訓|Jungwon 梁禎元|Heeseung 李羲承|Jay 朴綜星|Jake 沈載倫|Sunoo 金善禹|Ni-ki 西村力',
  ],
]
export function demo() {
  const lib = blank()
  function add(kind: Kind, name: string, props: Partial<Entity> = {}) {
    const entity = {
      ...emptyEntity(kind),
      id: 'demo-' + lib.entities.length,
      name,
      order: lib.entities.length,
      ...props,
    }
    lib.entities.push(entity)
    return entity.id
  }
  const channel = add('channel', 'WITHMUU', { short: 'wm', aliases: ['with muu', '威慕'] })
  add('channel', 'Sony Music', { short: 'sony', aliases: ['索尼'] })
  const types = ['專輯卡', '通路特典卡', '預購卡', '簽售卡'].map((n) => add('type', n))
  add('type', '入場卡', {
    fields: [
      {
        id: 'event-date',
        name: '活動日期',
        type: 'date',
        help: '選擇入場日期',
        required: false,
        initial: '',
        options: [],
        visible: true,
        inTitle: false,
      },
    ],
  })
  const pairs = groups.map(([name, alias, seriesName, date, names], i) => {
    const group = add('group', name, { aliases: [alias] })
    if ([0, 1, 3, 4].includes(i)) lib.settings.pins.push(group)
    const series = add('series', seriesName, {
      group,
      category: '專輯',
      date,
      image: { key: 'cover' + (19 + i) },
    })
    const batch = add('batch', i % 2 ? '2.0' : '1.0', {
      group,
      series,
      type: types[i % 2],
      channel: i % 2 ? channel : '',
    })
    return names.split('|').map((m) => {
      const [member, aka] = m.split(' ')
      const id = add('member', member, { aliases: [aka], group })
      return { batch, id }
    })
  })
  const lines: [number, number, number, Status][] = [
    [1, 0, 0, '已收藏'],
    [2, 1, 1, '已收藏'],
    [3, 3, 0, '心願清單'],
    [10, 5, 0, '已收藏'],
    [5, 4, 1, '收集中'],
    [4, 1, 0, '已收藏'],
    [8, 2, 0, '已收藏'],
    [7, 0, 4, '心願清單'],
    [9, 4, 3, '已收藏'],
    [6, 2, 1, '未收藏'],
    [11, 3, 1, '已收藏'],
    [12, 5, 1, '收集中'],
  ]
  lines.forEach(([n, g, m, status], i) => {
    const { batch, id } = pairs[g][m]
    const front = { key: 'photo' + n }
    lib.entities.find((e) => e.id === id)!.image = front
    const c = {
      ...emptyCard(),
      id: 'example-' + n,
      front,
      batch,
      members: [id],
      created: 1704000000000 - i,
      order: i,
      back: { key: 'reverse' },
    }
    lib.cards.push(c)
    lib.records[c.id] = withStatus(emptyRecord(), status)
  })
  return lib
}
