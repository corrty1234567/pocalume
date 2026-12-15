# Pocalume｜K-pop 小卡收藏圖鑑

用系列和卡類整理小卡，也可用批次管理整套收藏。前端使用 React、TypeScript 和 Vite。每位訪客在自己的瀏覽器管理圖鑑。正式部署不需要環境變數、API 金鑰或資料庫服務。

**收藏只存在目前網址和瀏覽器的 IndexedDB。** 請固定使用 Vercel 正式網址，定期在「資料管理 → 匯出備份」下載 ZIP。換裝置、瀏覽器、網域或從本機轉到正式站時，先在原站匯出，再到新站匯入。備份內含上傳原圖與個人紀錄，請私下保存。

可先查看[桌機首頁](docs/home.jpg)、[手機首頁](docs/mobile.jpg)和[深色模式圖鑑](docs/dark.jpg)。

## 從 GitHub 部署到 Vercel

### 1. 建立 GitHub 倉庫

到 [GitHub 新增倉庫](https://github.com/new)，先選擇正確的擁有者，名稱填 `pocalume`，建議用 Private。保持空白，略過 README、.gitignore 和授權檔的初始化。[GitHub 官方操作說明](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github?platform=windows)

### 2. 上傳專案

以下兩種方法擇一。

**用網頁上傳**　先將 `Pocalume-source.zip` 解壓縮。進入空倉庫，選擇「uploading an existing file」。在檔案總管打開解壓後的資料夾，把裡面的檔案及子資料夾直接拖入，保留 `public`、`src` 等目錄結構。按「Commit changes」。在倉庫首頁確認可以直接看見 `package.json`、`package-lock.json` 和 `vercel.json`。請勿只上傳 ZIP 或 `dist`。

**用 PowerShell 上傳**　在含 `package.json` 的專案資料夾開啟 PowerShell。原工作資料夾已初始化 Git。若從 ZIP 解壓縮而來，先執行 `git init -b main`。把下方的 `YOUR-USERNAME` 換成你剛才選的 GitHub 擁有者名稱。推送時使用對應帳號完成登入。

```powershell
git add .
git status --short
git commit -m "建立 Pocalume 小卡收藏圖鑑"
git remote add origin https://github.com/YOUR-USERNAME/pocalume.git
git push -u origin main
```

提交前可從 `git status --short` 確認清單。專案已排除本機依賴、建置產物、原始需求文件、環境檔及以 Pocalume 開頭的 ZIP。上傳前避免在專案內放置任何私人圖片與備份。

### 3. 在 Vercel 匯入

1. 登入 [Vercel 新增專案](https://vercel.com/new)，在「Import Git Repository」連接 GitHub，讓 Vercel 存取剛建立的倉庫。
2. 找到 `pocalume`，點「Import」。若找不到私人倉庫，請確認 GitHub 帳號和 Vercel GitHub App 的倉庫授權。
3. 檢查下表，保留專案內 `vercel.json` 的設定，按「Deploy」。如果上傳時多包了一層資料夾，請將 Root Directory 改成實際含有 `package.json` 的目錄。
4. 等狀態變成 Ready，開啟正式網址。確認首頁、搜尋、上傳一張測試小卡和重新整理皆正常，再把網址加入書籤。若要限制訪客，請另外檢查 Vercel 的部署存取設定。
5. 日後更新程式碼並推送到正式分支即可觸發部署。確認 Production Branch 為 `main`。其他分支的 Preview 網址各自擁有獨立的瀏覽器儲存空間。參閱 [Vercel 的 GitHub 整合說明](https://vercel.com/docs/git/vercel-for-github) 和 [Vite 部署說明](https://vercel.com/docs/frameworks/frontend/vite)。

| 設定 | 值 |
| --- | --- |
| Framework Preset | Vite |
| Root Directory | `./` |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Node.js | 本機使用 22.15，建議選 22.x |
| Environment Variables | 留空 |

## 更新已連接的網站

在專案根目錄執行以下三行，將「更新內容」換成這次修改的摘要。

```powershell
git add .
git commit -m "更新內容"
git push origin main
```

## 系列網址

從首頁、系列圖鑑、團體、批次、資料管理或小卡詳情點選系列，就會前往 `/series/團體名稱/系列名稱`。網址使用小寫英文字母，空白與標點改為底線。若名稱產生相同網址，系統會在後建立的系列網址加上識別碼。修改名稱後請更新書籤。

網址只會定位到目前瀏覽器中的系列，無法傳送收藏或圖片。換裝置時請先匯入自己的備份。專案依 [Vercel 的 Vite 單頁應用程式設定](https://vercel.com/docs/frameworks/frontend/vite#using-vite-to-make-spas) 在 `vercel.json` 加入重寫規則，以支援直接開啟與重新整理系列頁面。

## 第一次使用

- 第一次開啟時圖鑑為空白。按「新增第一張小卡」，即可從頭建立自己的資料。
- 批次為選填。保留「不指定批次」時，請直接選系列和卡類。團體與可選成員由系列決定，卡名依序使用系列、卡類、納入命名的專屬欄位及主要卡名。
- 在「新增小卡」的卡類欄旁按「＋新增卡類」，或直接到「資料管理 → 新增卡類」。點「新增自訂欄位」設定專屬資料或命名規則。若找不到系列，按「＋新增系列」即可一併建立團體。
- 已有批次時可直接選批次，自動帶入團體、系列、卡類與通路。編輯小卡時可移除批次並保留系列和卡類。
- 點「上傳正面圖片（可多選）」可一次加入多張小卡，共用系列與卡類或批次。點各張縮圖選成員、填卡名、調整裁切和收藏。星號按鈕可指定主要卡名。小卡正背面均為 11∶17，會保留原圖供重新編輯。
- 點小卡右下角可修改收藏狀態、數量、價格、日期和個人筆記。點卡面可翻面、放大、複製、編輯或查看同批次小卡。
- 在「小卡圖鑑」展開篩選條件，查看目前範圍的收藏完成率。「批次操作」可全選符合條件的小卡、修改狀態、搬移批次或刪除。自訂排序時可用箭頭調整順序。
- 透過「資料管理」管理通路、卡類、批次及其餘基礎資料。刪除使用中的資料須先指定替代項目。更換卡類會移除舊卡類專屬欄位，請先備份。

## 備份與容量

「資料管理」和「網站設定」都能匯出及匯入 Pocalume ZIP。還原前會檢查資料關聯與上傳圖片，經確認後會覆蓋目前圖鑑。備份包含使用者加入的所有圖片版本。

瀏覽器容量依裝置而異。網站設定可查看用量、申請持久儲存。清除網站資料或關閉無痕視窗可能造成資料遺失。大量高畫質原圖會占用較多磁碟，匯入與匯出也需要額外記憶體。請在單一分頁編輯，同時開啟的舊分頁會提示重新整理。

## 本機啟動與驗證

在專案根目錄安裝 Node.js 22.15 或相容版本後執行下列指令。開啟終端顯示的本機網址。

```powershell
npm ci
npm run dev
```

| 指令 | 用途 |
| --- | --- |
| `npm test` | 資料關聯、命名、篩選和裁切演算法測試 |
| `npm run build` | TypeScript 檢查和正式建置 |
| `npm run preview` | 預覽剛建置的網站 |
| `npm run test:browser` | 已建置後執行 Playwright 瀏覽器流程，使用本機 Chrome 和 4181 連接埠 |
| `npm run format` | 格式化程式碼 |
