<img src="assets/icon.svg" width="64" height="64" alt="">

# 部落格觀察 · weblog.tw

[部落格觀察](https://weblog.tw/) 收錄獨立部落格的公開文章，讓讀者從[最新文章與全文搜尋](https://weblog.tw/articles/)、[網站目錄](https://weblog.tw/blogs/)、[引用](https://weblog.tw/mentions/)和[共同話題](https://weblog.tw/topics/)找到作者，回原站閱讀。舊網址 `blog.observe.tw` 以 HTTP 308 轉往 `weblog.tw`，保留原路徑與查詢參數。

- 正文引用依文章計數，Blogroll、側欄和留言另列。共同詞彙和作者自訂標籤分開呈現。詳見[關係與探索設計](docs/blog-relationships.md)。
- 登入後可追蹤網站、取得個人 RSS 及匯入或匯出 OPML。未知網址先進候選清單。參見[候選審核](docs/automatic-candidate-review.md)與[管理權限](docs/admin-access.md)。
- [公開 API](https://weblog.tw/api/) 提供目錄、文章短摘要、關係與話題。API 金鑰只用於公開查詢。全文、私人追蹤、工作階段與管理資料不對外提供。參見[公開內容撤銷規則](docs/public-page-cache.md)。

## 本機開發

使用 Node.js 24 與 npm。根目錄是 Fastify gateway 與 BullMQ worker，`web/` 是 Next.js 前端。從專案根目錄安裝兩份鎖定的相依套件，再執行不需正式帳號或資料庫的檢查。

```sh
npm ci
npm --prefix web ci
npm run typecheck
npm run test:web
npm run test:topic-ui -- --maxWorkers=2
npm test -- --maxWorkers=2 app/src/edge/ app/src/overview.spec.ts app/src/overview-diagnostics.spec.ts app/src/relations/home-feed.spec.ts
```

要檢查 UI，可用[合成資料服務](docs/design-review/tools/fixture-gateway.mjs)。在第一個終端啟動它，另一個終端設定 `BLOG_GATEWAY_INTERNAL_URL` 為它輸出的本機 HTTP 位址，再執行 `npm --prefix web run dev`。勿提交憑證、帳號資料或個人訂閱網址。

若要連接本機 gateway，請先停止合成資料服務，另外準備開發環境。

1. 依 [.env.example](.env.example) 設定獨立的 MariaDB、Redis、佇列與本機來源。在新建的空白開發資料庫匯入 [初始結構](db/001_init.sql)，再將 `BLOG_DB_URL` 匯出至目前 shell，確認指向同一個開發資料庫後執行 `npm run db:migrate`。
2. 在 gateway 的環境設定回環介面的 `HOSTNAME`、獨立的 `PORT`、本機公開入口 `BLOG_PUBLIC_ORIGIN` 與 Next 來源 `BLOG_UI_ORIGIN`。執行 `npm run dev` 啟動 gateway。
3. 另開終端，將 `BLOG_GATEWAY_INTERNAL_URL` 指向上述 gateway 的本機 HTTP 位址。將 `WEB_PORT` 設為與 `BLOG_UI_ORIGIN` 一致的埠，再用 `npm --prefix web run dev -- --hostname 127.0.0.1 --port "$WEB_PORT"` 啟動 Next。

[OpenAPI 原始碼](app/src/v1/openapi.ts) 是唯一規格來源。修改後用 `npm run docs:api` 產生[文件](docs/api.md)及 [JSON](data/openapi.json)，再用 `npm run docs:api:check` 核對。

## 維護與查證

目前公開入口與版本查證方式見[維護指引](AGENTS.md)。部署與回滾遵循[藍綠部署流程](docs/blue-green-deployment.md)，網域與登入設定見[搬家紀錄](docs/weblog-migration-20261027.md)。歷史紀錄只代表當次結果。

- [來源探索](docs/discovery.md) · [共用服務協調](docs/similarweb-coordination-proposal.md) · [引薦欄位提案](docs/similarweb-referrals-proposal.md) · [圖示](docs/favicons.md)
- [種子網址比對](docs/seed-url-matching-proposal.md) · [種子處理紀錄](docs/seed-resolution-2026-10-12.md) · [歷史匯入](docs/history-import.md)
- [介面移植](docs/frontend-parity.md) · [介面驗收紀錄](docs/ui-review-ledger.md) · [授權](LICENSE) · [來源聲明](NOTICE)

Created in [T3 Code](https://t3.codes).
