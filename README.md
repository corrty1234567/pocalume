# Pocalume｜K-pop 小卡收藏圖鑑

以批次管理團體、系列、通路和卡類的繁體中文收藏網站。前端使用 React、TypeScript 和 Vite。每位訪客在自己的瀏覽器管理圖鑑。正式部署不需要環境變數、API 金鑰或資料庫服務。

**收藏只存在目前網址和瀏覽器的 IndexedDB。** 請固定使用 Vercel 正式網址，定期在「資料管理 → 匯出備份」下載 ZIP。換裝置、瀏覽器、網域或從本機轉到正式站時，先在原站匯出，再到新站匯入。備份內含上傳原圖與個人紀錄，請私下保存。

可先查看[桌機首頁](docs/home.jpg)、[手機首頁](docs/mobile.jpg)和[深色模式圖鑑](docs/dark.jpg)。

## 從 GitHub 部署到 Vercel

### 1. 建立 GitHub 倉庫

到 [GitHub 新增倉庫](https://github.com/new)，先選擇正確的擁有者，名稱填 `pocalume`，建議用 Private。保持空白，略過 README、.gitignore 和授權檔的初始化。[GitHub 官方操作說明](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github?platform=windows)

### 2. 上傳專案

以下兩種方法擇一。

**用網頁上傳**　先將 `Pocalume-source.zip` 解壓縮。進入空倉庫，選擇「uploading an existing file」。在檔案總管打開解壓後的資料夾，把裡面的檔案及子資料夾直接拖入，保留 `public/demo`、`src` 等目錄結構。按「Commit changes」。在倉庫首頁確認可以直接看見 `package.json`、`package-lock.json` 和 `vercel.json`。請勿只上傳 ZIP 或 `dist`。

**用 PowerShell 上傳**　在含 `package.json` 的專案資料夾開啟 PowerShell。原工作資料夾已初始化 Git。若從 ZIP 解壓縮而來，先執行 `git init -b main`。把下方的 `YOUR-USERNAME` 換成你剛才選的 GitHub 擁有者名稱。推送時使用對應帳號完成登入。

```powershell
git add .
git status --short
git commit -m "建立 Pocalume 小卡收藏圖鑑"
git remote add origin https://github.com/corrty1234567/pocalume.git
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

## 第一次使用

- 內建 12 張示範小卡。虛構示意人物與封面由 AI 產生，姓名和專輯資料只用來展示操作。[素材生成紀錄](docs/ASSETS.md)
- 想從空白開始，先到「網站設定 → 移除示範資料」。已新建的小卡及其所需的基礎資料會保留。
- 在「新增小卡」按批次旁的加號，可一路新增團體、系列、通路和卡類。儲存後會帶回原本的表單。點卡類的「新增自訂欄位」設定專屬資料或命名規則。
- 選擇批次，或直接指定系列和卡類。按「上傳正面圖片（可多選）」後，點各張縮圖選成員、填卡名和記錄收藏。星號按鈕可指定主要卡名。
- 上傳正面或背面，或點圖片上的「編輯」，就能裁切成 11∶17 並調色。手機請切到「調色」。飽和度、亮度、亮部和色溫都能拖曳滑桿或輸入 −100 到 100 的整數。「重設調色」會保留裁切和旋轉，按「套用編輯」後仍可從原圖重新調整。
- 點小卡右下角可修改收藏狀態、數量、價格、日期和個人筆記。點卡面可翻面、放大、複製、編輯或查看同批次小卡。
- 在「小卡圖鑑」展開篩選條件，查看目前範圍的收藏完成率。「批次操作」可全選符合條件的小卡、修改狀態、搬移批次或刪除。
- 在系列頁點「自由排序」，拖曳卡面後按「儲存順序」。之後新增或複製小卡，舊卡位置會保留，新卡依加入順序排在最後。只有包含完全相同小卡的清單會共用排序。
- 系列頁的「相關批次」預設只佔一排。左右滑動或按箭頭瀏覽，按「展開全部」可一次查看所有批次。批次多時可以搜尋名稱、通路或卡類，也能用通路及卡類選單縮小範圍，下面的系列小卡不會跟著篩選。
- 如果舊版新增小卡後順序跑掉，請打開該系列。找到符合的舊紀錄時會出現「預覽舊排序」。舊紀錄可能來自批次或其他清單，請確認位置後再按「儲存順序」，也可以按「取消」保留現況。
- 點「製作圖鑑」，在「版面設計」選擇配色及每排張數。勾選「顯示次標題」即可加上次標題。標題和次標題可各自顯示、選字型及按 Enter 換行，過長時圖鑑會自動加寬。
- 在「選擇卡類」勾選要輸出的卡類，或按某一列的「只選」快速保留該類。預設全選，範圍限於開啟圖鑑時的清單或已選小卡。預覽、編輯卡名、下載 PNG 和多頁 ZIP 都會依原本順序收錄勾選的卡類。關閉視窗後，原圖鑑不受影響。
- 在「文字樣式」拖動滑桿或輸入百分比，分別調整標題、次標題和卡名字級（50%～200%）。卡名設定套用到每頁的所有小卡，換行時縮小的字和行高也跟著等比例調整。
- 同時勾選標題和次標題，就能調整「標題與次標題間距」（0%～400%）。在任一標題按 Enter 換行後，還能單獨調整該標題的行距（85%～200%）。「重設樣式」會還原預設字型、字級與間距，保留輸入的文字。
- 到「顯示內容」選擇卡名格式和欄位。「顯示卡類」只控制是否在卡圖下方印出卡類名稱。
- 在「編輯卡名」點預覽中的小卡，就能修改輸出卡名，按 Enter 指定換行，或清空來隱藏該張的卡名。修改只套用到這次圖鑑的對應格式，關閉視窗後會清除。完成後可下載 PNG，多頁可一次下載 ZIP。
- 透過「資料管理」管理通路、卡類、批次及其餘基礎資料。刪除使用中的資料須先指定替代項目。更換卡類會移除舊卡類專屬欄位，請先備份。

## 備份與容量

「資料管理」和「網站設定」都能匯出及匯入 Pocalume ZIP。還原前會檢查資料關聯與上傳圖片，經確認後會覆蓋目前圖鑑。備份包含使用者加入的所有圖片版本。內建示範圖片由專案內的檔案提供，備份只記錄其識別碼。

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
