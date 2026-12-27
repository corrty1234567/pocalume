import type { Library } from './model'
import {
  defaultTypography,
  extraFields,
  headingFonts,
  nameFields,
  themes,
  type CaptionPart,
  type SheetOptions,
} from './sheet'

export type SheetPreferences = Omit<SheetOptions, 'columns'> & { columns?: number }
export type SheetDraft = {
  preferences: SheetPreferences
  beforePhotos?: SheetPreferences
  typeIds?: string[]
}

// The library is also saved as JSON in Supabase and backup ZIPs. Only save
// output options, never blobs, preview URLs, page indices or card snapshots.
type Layout = Omit<SheetPreferences, 'parts' | 'captionEdits'> & { parts: CaptionPart[] }
export type SheetPreset = {
  layout: Layout
  beforePhotos?: Layout
  typeIds?: string[]
  captions: [string, string][]
}

export function defaultSheet(title: string): SheetDraft {
  return {
    preferences: {
      title,
      showTitle: true,
      subtitle: '',
      showSubtitle: false,
      typography: defaultTypography,
      frame: true,
      ornaments: true,
      placeholder: true,
      showType: true,
      showPhoto: true,
      theme: 0,
      label: 'short',
      parts: new Set(['channel', 'batchName', 'fallback']),
      captionEdits: new Map(),
      member: false,
      owned: false,
      back: false,
    },
  }
}

function layout({ parts, captionEdits: _edits, ...rest }: SheetPreferences): Layout {
  return { ...rest, parts: [...parts] }
}

export function saveSheet(draft: SheetDraft): SheetPreset {
  return {
    layout: layout(draft.preferences),
    beforePhotos: draft.beforePhotos && layout(draft.beforePhotos),
    typeIds: draft.typeIds,
    captions: [...draft.preferences.captionEdits],
  }
}

export function restoreSheet(preset: SheetPreset): SheetDraft {
  const captionEdits = new Map(preset.captions)
  const read = (settings: Layout) => ({ ...settings, parts: new Set(settings.parts), captionEdits })
  return {
    preferences: read(preset.layout),
    beforePhotos: preset.beforePhotos && read(preset.beforePhotos),
    typeIds: preset.typeIds,
  }
}

// A batch or a manual selection may expose only some of the series' types.
// Keep the choices for types outside the current dialog intact.
export function updateSheetTypes(
  seriesTypes: Set<string>,
  visible: Set<string>,
  selected: Set<string>,
  previous?: string[],
) {
  const allowed = new Set(previous ?? seriesTypes)
  const ids = [...seriesTypes].filter((id) => (visible.has(id) ? selected.has(id) : allowed.has(id)))
  return ids.length === seriesTypes.size ? undefined : ids
}

export function removeSheetCaptions(presets: Library['sheetPresets'], deleted: Set<string>) {
  if (!presets) return
  const next = { ...presets }
  for (const [id, preset] of Object.entries(presets)) {
    const captions = preset.captions.filter(([key]) => !deleted.has(key.split(':', 1)[0]))
    if (captions.length !== preset.captions.length) next[id] = { ...preset, captions }
  }
  return next
}

const validPart = (key: string) =>
  typeof key === 'string' &&
  (Object.hasOwn(nameFields, key) ||
    Object.hasOwn(extraFields, key) ||
    ['channel', 'batchName', 'fallback'].includes(key) ||
    /^field:[a-zA-Z0-9-]+$/.test(key))
const within = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max
function validLayout(value: Layout) {
  if (!value || !value.typography) return false
  const t = value.typography
  return (
    typeof value.title === 'string' &&
    typeof value.subtitle === 'string' &&
    [
      value.showTitle,
      value.showSubtitle,
      value.frame,
      value.ornaments,
      value.placeholder,
      value.showPhoto,
      value.showType,
      value.member,
      value.owned,
      value.back,
    ].every((v) => typeof v === 'boolean') &&
    within(value.theme, 0, themes.length - 1) &&
    (value.columns === undefined || within(value.columns, 1, 12)) &&
    ['short', 'title', 'withoutSeries', 'main', 'none', 'custom'].includes(value.label) &&
    Array.isArray(value.parts) &&
    value.parts.every(validPart) &&
    Object.hasOwn(headingFonts, t.titleFont) &&
    Object.hasOwn(headingFonts, t.subtitleFont) &&
    [t.titleScale, t.subtitleScale, t.captionScale].every((v) => within(v, 50, 200)) &&
    [t.titleLineSpacing, t.subtitleLineSpacing].every((v) => within(v, 85, 200)) &&
    within(t.headingSpacing, 0, 400)
  )
}

export function validSheetPreset(preset: SheetPreset) {
  return (
    !!preset &&
    validLayout(preset.layout) &&
    (preset.beforePhotos === undefined || validLayout(preset.beforePhotos)) &&
    (preset.typeIds === undefined ||
      (Array.isArray(preset.typeIds) && preset.typeIds.every((id) => typeof id === 'string'))) &&
    Array.isArray(preset.captions) &&
    preset.captions.every(
      (pair) => Array.isArray(pair) && pair.length === 2 && pair.every((v) => typeof v === 'string'),
    )
  )
}
