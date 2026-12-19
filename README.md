# Pocalume｜K-pop 小卡收藏圖鑑

## 免費雲端部署完整教學

**已有 Vercel 網站**　沿用現在的正式網址，依序完成以下步驟。只需設定一次，之後在不同裝置登入同一個 Google 帳號就能使用私人圖鑑。

1. [建立 Supabase 專案](#1-建立-supabase-專案)並執行 [setup.sql](supabase/setup.sql)
2. [設定 Google 登入](#2-設定-google-登入)
3. [連接 Vercel](#3-連接-vercel) 並[推送新版到 GitHub](#更新已連接的網站)
4. [搬移舊收藏和確認同步](#4-搬移舊收藏和確認同步)

**第一次架站**　先看[從 GitHub 部署到 Vercel](#從-github-部署到-vercel)取得正式網址，再回來做第 1 步。設定完成前，正式站會顯示「尚未連接雲端圖鑑」。

**已經部署過舊版的使用者，請先在原網址和瀏覽器進入「資料管理 → 匯出備份」保存 ZIP。** 接著完成下面的雲端設定再推送新版。請保留原瀏覽器資料，直到在另一台裝置確認照片與收藏紀錄完整。

### 1. 建立 Supabase 專案

1. 登入 [Supabase](https://supabase.com/dashboard)，選 **Free** 方案，按 **New project**。建議建立獨立的新專案，名稱可填 `pocalume`。將產生的資料庫密碼存好，網站不需要這個密碼。
2. 進入 **SQL Editor → New query**，把 [supabase/setup.sql](supabase/setup.sql) 的內容完整貼上，按 **Run**。這會建立每人一份的圖鑑、私人圖片空間和存取規則。重跑同一份 SQL 會保留已有的收藏。
3. 檢查 **Table Editor** 有 `pocalume_libraries`，**Storage** 有私人 bucket `pocalume`。請保留 [資料表的 RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) 和 [圖片的存取規則](https://supabase.com/docs/guides/storage/security/access-control)。如果沿用舊專案，請先檢查既有的 Storage 政策是否允許其他帳號讀取所有檔案。
4. 在 **Connect** 複製 Project URL，並從 **Settings → API Keys** 找到以 `sb_publishable_` 開頭的 Publishable key。這兩項稍後填入 Vercel。

### 2. 設定 Google 登入

下文使用 `https://pocalume.vercel.app` 示範。網址不同時請換成自己的正式網域，所有地方都使用相同的 HTTPS 網址。

1. 在 Supabase 進入 **Authentication → URL Configuration**，將 **Site URL** 設為 `https://pocalume.vercel.app`，在 **Redirect URLs** 加入 `https://pocalume.vercel.app/`。網站登入後會自動回到原先開啟的圖鑑頁面。參考 [Supabase 登入後的網址設定](https://supabase.com/docs/guides/auth/redirect-urls)。
2. 到 **Authentication → Sign In / Providers → Google**，先複製畫面上的 **Callback URL**，格式為 `https://你的專案代碼.supabase.co/auth/v1/callback`。這是下一步要填到 Google 的網址。
3. 開啟 [Google Auth Platform](https://console.cloud.google.com/auth/overview)，建立或選取專案，按 **Get started**。填入應用程式名稱、聯絡信箱，**Audience** 選 **External**。在 **Data Access** 只使用 `openid`、`userinfo.email` 和 `userinfo.profile`。測試階段可在 **Audience → Test users** 加入你和測試者的 Gmail。準備開放給其他人時，在 **Audience** 完成發布，依 Google 畫面完成必要設定。參考 [Google 同意畫面指南](https://developers.google.com/workspace/guides/configure-oauth-consent)。
4. 到 [Clients](https://console.cloud.google.com/auth/clients) 按 **Create client**，類型選 **Web application**。在 **Authorized JavaScript origins** 填 `https://pocalume.vercel.app`，在 **Authorized redirect URIs** 貼上第 2 步複製的 Supabase Callback URL。建立後保存 **Client ID** 和 **Client secret**。
5. 回到 Supabase 的 **Google** 設定，啟用 Google，貼入 **Client ID** 和 **Client secret**，按 **Save**。保留新使用者註冊，讓每個人第一次登入時自動建立帳號。本站只用 Google 登入，可停用未使用的 Email、匿名登入等方式。參考 [Supabase 的 Google 登入指南](https://supabase.com/docs/guides/auth/social-login/auth-google)。

### 3. 連接 Vercel

開啟 **Vercel → Pocalume 專案 → Settings → Environment Variables**。將下面兩項分別加入 **Production**，值直接貼上，不加引號。金鑰只用 [Supabase 公開金鑰](https://supabase.com/docs/guides/api/api-keys)。

| 名稱 | 值 |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase 的 Project URL，形如 `https://你的專案代碼.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase 的 `sb_publishable_` 開頭的 Publishable key |

建議再加入 **`VITE_GOOGLE_CLIENT_ID`** 啟用 [Google 官方彈窗登入](https://supabase.com/docs/guides/auth/social-login/auth-google)。在 [Google 用戶端](https://console.cloud.google.com/auth/clients) 選取原本的網頁應用程式，複製以 `.apps.googleusercontent.com` 結尾的用戶端 ID。這個 ID 要和 Supabase Google 設定中的 Client ID 一致。Google 的「已授權的 JavaScript 來源」需包含正式站網址。未設定時僅提供網頁跳轉登入。

**任何 VITE_ 變數都會進入公開的網頁程式碼。** Google Client secret 只填入 Supabase 的 Google 設定。切勿將資料庫密碼、`service_role`、`sb_secret_` 或 Google Client secret 寫入上述變數、GitHub 或前端程式碼。

儲存後依下方指令推送新版。若程式碼已經推送，請到 **Deployments → 最新正式部署 → ⋯ → Redeploy**。[Vercel 環境變數](https://vercel.com/docs/environment-variables/managing-environment-variables)會在新部署生效。首次部署時也可以在 Import 頁面直接填入兩個變數。

### 4. 搬移舊收藏和確認同步

1. 回到**原本的網址、裝置和瀏覽器**，使用想保存收藏的 Google 帳號登入。首頁若提示「找到舊版本機圖鑑」，按「匯入雲端」，核對帳號後按「確認匯入」。等候圖片全部上傳完成。也可以從「網站設定」進行。
2. 雲端已有小卡或基礎資料時，系統不會自動合併或覆蓋。請先備份雲端收藏。若舊資料在不同網址，從原站下載 ZIP，進入新站的「資料管理 → 匯入備份」。**確認還原會覆蓋目前帳號在所有裝置上的收藏。** 原本的瀏覽器副本會保留，完成搬移後不再更新。
3. 換另一個瀏覽器或手機，用相同 Google 帳號登入正式網址，確認相片、系列和心願清單。改一張卡的收藏狀態，切回電腦核對。用另一個 Google 帳號登入，應該看到獨立的圖鑑。公用電腦使用完請從右上角個人選單登出。

### 免費額度和備份

[Supabase Free](https://supabase.com/pricing) 目前包括每個專案 500 MB 資料庫、免費組織共用 1 GB 檔案儲存及每月 5 GB 一般對外流量。這些空間由所有收藏家共用。專案閒置一週可能暫停，可在 Supabase 後台查看狀態。請維持 Free 方案，定期檢查 Usage 與備份。個人非商業網站可使用 [Vercel Hobby](https://vercel.com/docs/plans/hobby)。

每張圖片會儲存原圖、裁切大圖與縮圖。圖鑑列表只下載縮圖，備份時會下載所有版本。還原時會先上傳新圖片，成功後才清理舊圖片，需要額外暫存空間。容量不足時請先匯出備份，確認可還原後再清理不需要的資料。

### 常見問題

| 畫面 | 先檢查的項目 |
| --- | --- |
| `flow_state_already_used` | 這次登入轉址已使用。完成上面的 `VITE_GOOGLE_CLIENT_ID` 設定並重新部署，再從首頁使用 Google 彈窗登入。 |
| 尚未連接雲端圖鑑 | 確認 Vercel 的 Production 有兩個正確變數，並在儲存變數之後重新部署。 |
| Google 顯示 `redirect_uri_mismatch` | 確認 Google 的 Authorized redirect URIs 與 Supabase 顯示的 Callback URL 逐字相同，結尾為 `/auth/v1/callback`。 |
| Google 提示無權使用 | 確認 Google 的 Audience、測試者名單與目前登入的信箱。 |
| 登入後跳到錯誤網址 | 檢查 Supabase 的 Site URL 和 Redirect URLs，包括網域與最後的斜線。請用同一瀏覽器完成登入。 |
| 無法開啟圖鑑 | 確認 Supabase 專案仍在運行，SQL 已執行，公開金鑰與 Project URL 都來自同一專案。 |
| 沒有看到舊圖鑑 | 先核對帳號，再用原網址和原瀏覽器進入「網站設定」。若舊資料存在另一個網址，請從該網址匯出備份。 |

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
4. 等狀態變成 Ready，開啟正式網址。若尚未設定 Supabase，依照[免費雲端部署完整教學](#免費雲端部署完整教學)完成後重新部署。測試登入、搜尋、圖片上傳和跨裝置同步。
5. 日後更新程式碼並推送到正式分支即可觸發部署。確認 Production Branch 為 `main`。若啟用 Preview，建議搭配另一個測試用 Supabase 專案，避免測試時更動正式資料。參閱 [Vercel 的 GitHub 整合說明](https://vercel.com/docs/git/vercel-for-github) 和 [Vite 部署說明](https://vercel.com/docs/frameworks/frontend/vite)。

| 設定 | 值 |
| --- | --- |
| Framework Preset | Vite |
| Root Directory | `./` |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Node.js | 本機使用 22.15，建議選 22.x |
| Environment Variables | `VITE_SUPABASE_URL`、`VITE_SUPABASE_PUBLISHABLE_KEY`，建議另填 `VITE_GOOGLE_CLIENT_ID` |

## 更新已連接的網站

在專案根目錄執行以下三行，將「更新內容」換成這次修改的摘要。

```powershell
git add .
git commit -m "更新內容"
git push origin main
```

## 圖鑑頁面與網址

點小卡、團體或批次可進入獨立頁面，網址分別為 `/cards/小卡識別碼`、`/groups/團體識別碼`、`/batches/批次識別碼`。這三種網址在改名後仍可使用。

從首頁、系列圖鑑、團體、批次、資料管理或小卡詳情點選系列，就會前往 `/series/團體名稱/系列名稱`。網址使用小寫英文字母，空白與標點改為底線。若名稱產生相同網址，系統會在後建立的系列網址加上識別碼。修改名稱後請更新書籤。

同帳號跨裝置可使用相同網址。這些網址只會定位到登入者自己的圖鑑，傳送網址不會公開你的收藏。專案依 [Vercel 的 Vite 單頁應用程式設定](https://vercel.com/docs/frameworks/frontend/vite#using-vite-to-make-spas) 在 `vercel.json` 加入重寫規則，以支援直接開啟與重新整理各個頁面。

## 第一次使用

用系列和卡類整理小卡，也可用批次管理整套收藏。每個人使用 Google 帳號登入自己的私人圖鑑。Supabase 保存圖鑑、收藏紀錄、心願清單、設定、頭像和小卡正背面圖片。用同一帳號登入手機和電腦即可共用這些資料。

可先查看[桌機首頁](docs/home.jpg)、[手機首頁](docs/mobile.jpg)和[深色模式圖鑑](docs/dark.jpg)。

- 第一次開啟時圖鑑為空白。按「新增第一張小卡」，即可從頭建立自己的資料。
- 批次為選填。保留「不指定批次」時，請直接選系列和卡類。團體與可選成員由系列決定，卡名依序使用系列、卡類、納入命名的專屬欄位及主要卡名。
- 在「新增小卡」的卡類欄旁按「＋新增卡類」，或直接到「資料管理 → 新增卡類」。點「新增自訂欄位」設定專屬資料或命名規則。若找不到系列，按「＋新增系列」即可一併建立團體。
- 已有批次時可直接選批次，自動帶入團體、系列、卡類與通路。批次名稱可以留空，有填寫時，卡名會在通路和批次名稱間加一個空格。
- 新增、編輯或複製批次時，選擇設有自訂欄位的卡類，就會出現「卡類自訂欄位」。這裡填的值會自動帶入該批次的新小卡。每張卡可以另行修改，必填欄位在儲存小卡時檢查。修改批次預設值會保留既有小卡的內容。
- 點系列裡的批次，即可在批次頁「編輯批次」或「刪除批次」。刪除時預設保留小卡、系列、卡類和收藏紀錄，解除批次及通路關聯。也可先選同團體的替代批次。
- 點「上傳正面圖片（可多選）」可一次加入多張小卡，共用系列與卡類或批次。點各張縮圖選成員、填卡名、調整裁切和收藏。星號按鈕可指定主要卡名。小卡正背面均為 11∶17，會保留原圖供重新編輯。
- 點小卡右下角可修改收藏狀態、數量、價格、日期和個人筆記。點卡面進入小卡頁後可翻面、放大、複製、編輯或查看同批次小卡。沒有卡背時，按「背面」下方的「上傳圖片」，選圖並套用裁切即可儲存。
- 在「小卡圖鑑」展開篩選條件，查看目前範圍的收藏完成率。「批次操作」可全選符合條件的小卡、修改狀態、搬移批次或刪除。通路與批次選單按顯示名稱由 A 到 Z 排列，數字依大小排序。
- 圖鑑、系列、團體和批次頁會一次列出所有符合條件的小卡，捲動時自動載入附近的縮圖。按「一鍵翻轉」可反轉整份清單，再按一次可還原顯示順序。要保留翻轉結果，按「儲存順序」。
- 按「自由排序」後可拖曳卡面，或先點小卡，再點目的位置。要跨多排移動，可直接輸入目標位置後按「移動」。調整好後按「儲存順序」，再切換篩選或離開頁面。按「取消」可放棄本次調整。
- 按「批量移動」後，點選多張小卡，拖曳任一已選卡面即可預覽整組的落點。也可以輸入整組的起始位置再按「移動」，或直接按「置頂」或「置底」。小卡依畫面上的先後順序排在一起。完成後按「儲存順序」。如果已在「批次操作」勾選小卡，可按「批量移動」沿用選取結果。
- 自訂順序依畫面中的整組小卡儲存。「我的收藏」和某個批次如果剛好是同樣的六張卡，就會共用順序。即使只差一張，也會分開記錄。搜尋或篩選後同樣適用。切回原本那組卡時，會恢復先前儲存的順序。舊版排列保留作為初始順序。
- 透過「資料管理」管理通路、卡類、批次及其餘基礎資料。刪除使用中的團體、成員、系列或卡類須先指定替代項目。更換卡類會移除舊卡類專屬欄位，請先備份。

## 製作圖鑑與下載 PNG

1. 開啟小卡圖鑑、我的收藏、心願清單、系列、團體或批次頁。先篩選、排序，再按「製作圖鑑」。若只想下載部分小卡，按「批次操作」勾選小卡，再按「製作所選圖鑑」。匯出順序與畫面一致。
2. 自訂標題、配色和每排張數。標題留空可以隱藏。卡類以主題色小字在照片下方獨立置中，不會在卡名中重複。選「主要卡名」、「完整卡名」或「完整卡名（系列名稱除外）」時，會保留編輯小卡時在主要卡名中按 Enter 指定的換行。過長的文字仍會自動換行。選「通路與批次」時，兩者都留空才會改用主要卡名。也能選「不顯示卡名（保留卡類）」。
3. 可選擇顯示成員、標記已收藏或改用卡背。缺少圖片時會保留位置。點預覽可以放大檢查，確認後按「下載 PNG」。超過 16 排會自動分頁，可逐頁下載或用「全部下載 ZIP」一次取得所有 PNG。

圖鑑在瀏覽器內使用已裁切的縮圖製作，輸出不會修改收藏資料，下載的圖片也不會自動公開。

## 同步與備份

登入後，瀏覽器會依帳號和圖片版本在 IndexedDB 暫存縮圖，重新開站時優先重用。新裝置、第一次開啟或清除網站資料後，仍需下載縮圖。網站會定期清理舊版本，並在按「登出」時清除這個帳號的縮圖快取。使用共用電腦時，請離開前按「登出」。

原圖、大圖、圖鑑與收藏紀錄仍由 Supabase 保存。縮圖快取不提供離線登入，也不能代替備份。瀏覽器無法使用快取時，網站會直接從雲端讀取。

「資料管理」和「網站設定」都能匯出及匯入 Pocalume ZIP。還原前會檢查資料關聯與上傳圖片，經確認後會覆蓋目前圖鑑。備份包含使用者加入的所有圖片版本。

每次成功儲存都會更新雲端。網頁開啟時、切回前景、恢復連線及在前景每 30 秒會檢查版本。編輯視窗或網站設定開啟時會先提示新版，避免丟失正在填寫的資料。多台裝置同時編輯時，先儲存的版本會保留。請複製未儲存的內容，再重新整理和編輯。

儲存需要連線。請等上傳完成再關閉頁面。出現連線錯誤時，恢復網路後重新整理確認雲端是否更新。雲端圖鑑不會在斷線時自動切回本機寫入。

## 本機啟動與驗證

請先安裝 Node.js 22.15 或相容版本。從專案根目錄執行下列指令，開啟終端顯示的本機網址。

```powershell
npm ci
npm run dev
```

只有在本機迴圈位址且未提供兩個環境變數時會進入 IndexedDB 預覽。正式站若缺少設定，只開放舊資料備份和設定提示。若需測試真實登入，將 `.env.example` 複製成 `.env.local`，填入測試專案的兩個公開值，在 Supabase Redirect URLs 加入 `http://localhost:5173/` 並在 Google 的 JavaScript origins 加入 `http://localhost:5173`。重啟開發伺服器即可。請勿提交 `.env.local`。

| 指令 | 用途 |
| --- | --- |
| `npm test` | 本機 PostgreSQL 權限測試、資料關聯、命名、篩選和裁切演算法測試 |
| `npm run build` | TypeScript 檢查和正式建置 |
| `npm run preview` | 預覽剛建置的網站 |
| `npm run test:browser` | 使用未填雲端變數的預覽建置，測試一般功能和模擬雲端登入、跨裝置同步、檔案與衝突。需本機 Chrome 及 4181 至 4183 連接埠 |
| `npm run format` | 格式化程式碼 |
