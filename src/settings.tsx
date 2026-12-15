import { useEffect, useState } from 'react'
import { Download, Moon, Sun, Upload } from 'lucide-react'
import { Confirm, Input, Section, useApp } from './ui'
import { ImageField } from './images'
export function Backup() {
  const { data, save, show, toast, go } = useApp()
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
      const { checked, images } = await importData(file)
      show(
        <Confirm
          title="還原圖鑑備份"
          danger
          ok="覆蓋並還原"
          action={async () => {
            if (await save(checked, '備份已還原', images)) go('home')
          }}
        >
          備份包含 {checked.cards.length} 張小卡和 {checked.entities.length}{' '}
          筆基礎資料。還原會覆蓋此瀏覽器的圖鑑、圖片和設定，建議先匯出現有備份。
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
        匯出備份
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
  const { data, settings, save, toast } = useApp()
  const s = data.settings
  const [name, set] = useState(s.nickname)
  const [size, estimate] = useState('')
  useEffect(() => {
    navigator.storage?.estimate().then((v) => estimate(((v.usage || 0) / 1024 / 1024).toFixed(1) + ' MB'))
  }, [data])
  return (
    <div className="page stack settings-page">
      <h1>網站設定</h1>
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
      <section className="panel stack">
        <h2>本機儲存空間 {size && <small>已使用 {size}</small>}</h2>
        <p>
          圖鑑只儲存在此網址與瀏覽器，不會自動同步至其他裝置。清除網站資料、切換網址或使用無痕模式，都可能讓你無法取用收藏。請定期備份。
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
      <Backup />
    </div>
  )
}
