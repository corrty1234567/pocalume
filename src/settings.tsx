import { useEffect, useState } from 'react'
import { Cloud, Download, LogOut, Moon, Sun, Upload } from 'lucide-react'
import { Confirm, Input, Section, useApp } from './ui'
import { ImageField } from './images'
import { draftMode, localCopy, localImages, localMedia, photos, stage } from './storage'
import { appendDraft } from './draft'
import type { Library } from './model'
import { validate } from './validation'

export function LocalImport({ prompt = false }: { prompt?: boolean }) {
  const { cloud, data, show, save, go, toast, busy } = useApp()
  const [copy, found] = useState<Library>()
  const [working, wait] = useState(false)
  const [dismissed, dismiss] = useState(false)
  const marker = 'pocalume-import-owner'
  useEffect(() => {
    if (!cloud) return
    let active = true
    void (async () => {
      const owner = localStorage.getItem(marker)
      if (owner && (owner !== cloud.user.id || prompt)) return
      const local = await localCopy()
      if (active && local) found(validate(local))
    })().catch(() => {
      if (active && !prompt) toast('無法讀取舊版本機資料。')
    })
    return () => {
      active = false
    }
  }, [cloud, prompt])
  if (!copy || !cloud || dismissed) return null
  const canCopy = !data.entities.length && !data.cards.length
  async function migrate(lib: Library) {
    if (!cloud) return
    wait(true)
    try {
      const images = await localImages(lib)
      if (await save(lib, '已匯入雲端，原本的本機資料仍保留。', images)) {
        localStorage.setItem(marker, cloud.user.id)
        go('home')
      }
    } catch {
      toast('無法完整讀取本機圖片，請檢查原圖與備份。')
    } finally {
      wait(false)
    }
  }
  return (
    <section className="panel stack import-note">
      <h2>找到舊版本機圖鑑</h2>
      <p>
        這個瀏覽器有 {copy.cards.length} 張小卡、{copy.entities.length} 筆基礎資料。
        {canCopy
          ? '確認是你的資料後，即可複製到目前帳號。'
          : '雲端已有資料。如需改用舊版圖鑑，請先分別備份，再匯入要保留的 ZIP。'}
      </p>
      <div className="row wrap">
        {canCopy && (
          <button
            className="btn primary"
            disabled={busy || working}
            onClick={() =>
              show(
                <Confirm title="匯入本機圖鑑" ok="確認匯入" action={() => void migrate(copy)}>
                  將小卡、照片、收藏紀錄與設定上傳至 {cloud.user.email}{' '}
                  的私人圖鑑。此操作會套用本機設定，保留原裝置上的舊資料。請確認這是你的帳號。
                </Confirm>,
              )
            }
          >
            <Cloud />
            {busy || working ? '匯入中…' : '匯入雲端'}
          </button>
        )}
        <button
          className="btn"
          disabled={busy || working}
          onClick={async () => {
            wait(true)
            try {
              await (await import('./backup')).exportData(copy, localMedia)
            } catch {
              toast('無法匯出本機備份，請確認圖片完整。')
            } finally {
              wait(false)
            }
          }}
        >
          匯出本機備份
        </button>
        {prompt && (
          <button className="link" disabled={busy || working} onClick={() => dismiss(true)}>
            稍後再說
          </button>
        )}
      </div>
    </section>
  )
}
export function Backup() {
  const { data, save, show, toast, go, cloud } = useApp()
  const [busy, wait] = useState(false)
  async function backup(file?: File) {
    wait(true)
    try {
      const { importData, exportData } = await import('./backup')
      if (!file) {
        await exportData(data)
        toast('已建立備份')
        return
      }
      const { checked, images, draft } = await importData(file)
      if (draft) {
        const next = appendDraft(data, checked)
        if (!next.cards && !next.entities) {
          toast('沒有可新增的暫存資料，原圖鑑未變更。')
          return
        }
        const existing = photos(data)
        const fresh = [...photos(next.library)].filter((key) => !existing.has(key))
        if (fresh.some((key) => !images.has(key))) throw Error('缺少圖片')
        show(
          <Confirm
            title="合併暫存圖鑑"
            ok="確認合併"
            action={async () => {
              for (const key of fresh) stage(key, images.get(key)!)
              if (await save(next.library, '已合併暫存圖鑑')) go('home')
            }}
          >
            將新增 {next.cards} 張小卡與 {next.entities} 筆基礎資料至 {cloud?.user.email || '此瀏覽器'}。
            保留原有小卡、照片和設定。已匯入的項目會略過，同名但識別碼不同的項目會分開保留。
          </Confirm>,
        )
        return
      }
      show(
        <Confirm
          title="還原圖鑑備份"
          danger
          ok="覆蓋並還原"
          action={async () => {
            if (await save(checked, '備份已還原', images)) go('home')
          }}
        >
          備份包含 {checked.cards.length} 張小卡和 {checked.entities.length} 筆基礎資料。還原會覆蓋
          {cloud ? '目前帳號在所有裝置上' : '此瀏覽器'}的圖鑑、圖片和設定，建議先匯出現有備份。
        </Confirm>,
      )
    } catch {
      toast(file ? '匯入失敗，請檢查 ZIP 的資料與圖片是否完整。' : '無法匯出，請確認圖片可讀或儲存空間足夠。')
    } finally {
      wait(false)
    }
  }
  return (
    <div className="panel row wrap backup">
      <div className="grow">
        <h3>匯入與備份</h3>
        <small>{busy ? '處理中，請勿關閉分頁…' : 'ZIP 包含所有小卡、上傳原圖、收藏紀錄及設定。'}</small>
      </div>
      <button className="btn" disabled={busy} onClick={() => backup()}>
        <Download />
        {draftMode ? '匯出暫存 ZIP' : '匯出備份'}
      </button>
      <label className="btn">
        <Upload />
        匯入備份
        <input
          hidden
          disabled={busy}
          type="file"
          aria-label="匯入備份"
          accept=".zip"
          onChange={(e) => {
            if (e.target.files?.[0]) void backup(e.target.files[0])
            e.target.value = ''
          }}
        />
      </label>
    </div>
  )
}
export function SettingsPage() {
  const { data, settings, save, toast, cloud, signOut, busy } = useApp()
  const s = data.settings
  const [name, set] = useState(s.nickname)
  const [size, estimate] = useState('')
  useEffect(() => {
    if (!cloud)
      navigator.storage?.estimate().then((v) => estimate(((v.usage || 0) / 1024 / 1024).toFixed(1) + ' MB'))
  }, [data, cloud])
  return (
    <div className="page stack settings-page">
      <h1>網站設定</h1>
      {cloud && (
        <>
          <section className="panel stack">
            <h2>
              <Cloud />
              私人雲端圖鑑
            </h2>
            <div className="row wrap">
              <strong className="grow cloud-account">{cloud.user.email}</strong>
              <button disabled={busy} className="btn" onClick={signOut}>
                <LogOut />
                登出
              </button>
            </div>
            <p>
              每次儲存都會同步到此帳號。用同一個 Google
              帳號登入其他裝置即可繼續收藏。請在網路連線正常時編輯，並定期下載備份。
            </p>
          </section>
          <LocalImport />
        </>
      )}
      <section className="panel stack">
        <Section title="個人設定" />
        <div className="row wrap">
          <ImageField label="個人頭像" value={s.avatar} onChange={(avatar) => settings({ avatar })} />
          <div className="grow stack">
            <Input label="收藏家暱稱" value={name} onChange={set} />
            <button
              className="btn soft"
              disabled={!name.trim() || s.nickname === name.trim()}
              onClick={() => void save({ ...data, settings: { ...s, nickname: name.trim() } }, '暱稱已更新')}
            >
              儲存暱稱
            </button>
          </div>
        </div>
        <div className="row between">
          <h3>外觀</h3>
          <button className="btn" onClick={() => settings({ dark: !s.dark })}>
            {s.dark ? <Sun /> : <Moon />}切換至{s.dark ? '淺色' : '深色'}模式
          </button>
        </div>
      </section>
      {!cloud && (
        <section className="panel stack">
          <h2>
            {draftMode ? '暫存圖鑑' : '本機預覽'} {size && <small>已使用 {size}</small>}
          </h2>
          <p>
            {draftMode
              ? '請在關閉前匯出暫存 ZIP，妥善保管。雲端恢復後，在原站的「網站設定」選「匯入備份」，確認帳號與新增數量後再合併。'
              : '開發環境尚未設定 Supabase，這裡的變更只會存到本機。請依 README 設定雲端登入與同步。'}
          </p>
          {navigator.storage?.persist && (
            <button
              className="btn"
              onClick={async () =>
                toast(
                  (await navigator.storage.persist())
                    ? '瀏覽器已允許持久儲存'
                    : '瀏覽器尚未允許，請定期匯出備份',
                )
              }
            >
              申請保留本機資料
            </button>
          )}
        </section>
      )}
      <Backup />
    </div>
  )
}
