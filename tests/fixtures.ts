import { blank, emptyCard, emptyEntity, emptyRecord, withStatus, type Entity, type Kind } from '../src/model'

// Test-only relationships. These are never loaded by the application.
export function fixture() {
  const lib = blank()
  function add(kind: Kind, name: string, props: Partial<Entity> = {}) {
    const e = { ...emptyEntity(kind), name, ...props }
    lib.entities.push(e)
    return e.id
  }
  const channel = add('channel', 'Store A', { short: 'sa' })
  add('channel', 'Store B', { short: 'sb' })
  const type = add('type', '測試卡類')
  for (const suffix of ['A', 'B']) {
    const group = add('group', 'Group ' + suffix)
    const series = add('series', 'Series ' + suffix, { group, category: '專輯' })
    const batch = add('batch', '2.0', { group, series, type, channel })
    for (const index of [1, 2]) {
      const member = add('member', suffix + index, { group, aliases: ['alias' + suffix + index] })
      const card = {
        ...emptyCard(),
        batch,
        members: [member],
        front: { key: 'front' },
        back: { key: 'back' },
      }
      lib.cards.push(card)
      lib.records[card.id] = withStatus(emptyRecord(), index === 1 ? '已收藏' : '未收藏')
    }
  }
  return lib
}
