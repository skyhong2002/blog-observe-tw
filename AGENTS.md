# 部落格觀察維護指引

## 開發和驗證

- 先 fetch，從最新的 `origin/main` 開工作分支，保留其他人尚未提交的變更。依 [README](README.md) 安裝與測試，另跑受影響模組的測試。
- 使用隔離測試資料。介面修改請用相同資料、時間、捲動位置、語系和主題，比對桌機及手機的修改前後截圖，並檢查鍵盤操作、空資料、載入及失敗狀態。
- 保留作者署名和原文連結。隱藏或撤回內容不得因快取重新公開。不要將測試帳號、訂閱網址、私密設定或真實讀者資料放進提交或截圖。

## 版本與發版

- 公開入口為 https://weblog.tw/ 。以同一份首頁回應的 `x-blog-release` 和 `x-blog-edge-generation` 核對發行提交與切換世代，並比對 active state、建置收據及 web BUILD_ID。另檢查完整首頁、公開 API 和服務狀態。單看 checkout 或健康檢查無法確認正式版本。
- `blog-observe-edge.socket` 與 `blog-observe-edge.service` 將請求交給同一個 blue 或 green 槽的 `blog-observe-gateway@.service` 和 `blog-observe-web@.service`。背景工作由單一 `blog-observe-worker.service` 負責。
- 只在獲准發版後，依[藍綠部署](docs/blue-green-deployment.md)和[網域遷移紀錄](docs/weblog-migration-20261027.md)操作。以已整合的遠端 main 提交建立獨立 release，保留空間與資源檢查、備份、審查和回滾條件。只在候選目錄執行 `npm run web:build`，它會清理該目錄的舊建置。驗收、準備和切換使用同一份已核對的產物。保留前一版及其資料，失敗時按文件驗證回滾目標。
