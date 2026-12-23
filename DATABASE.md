# 聞思法苑 DharmaNote｜資料庫及資料契約

- 版本：v1.0｜2026-12-23
- [PRD](PRD.md)｜[ARCHITECTURE](ARCHITECTURE.md)｜[ROADMAP](ROADMAP.md)
- P0 採 IndexedDB / Dexie；表名為本機 object store 名稱，並非 SQL DDL。P2 才建立關聯式伺服器 schema。

M1-01 資料契約補充見 [ADR 0001](docs/adr/0001-local-note-data-contract.md)，課程與課次管理見 [ADR 0002](docs/adr/0002-course-lesson-management.md)，科判大綱與筆記歸位見 [ADR 0003](docs/adr/0003-outline-and-note-placement.md)，完整課堂速記見 [ADR 0004](docs/adr/0004-classroom-entry.md)。以下欄位與索引已納入相關決策。

## 1. 共通規則

- 主鍵皆採 UUID；離線建資料不靠 server identity。已發佈 ID 永不重用，匯入不隨意重建 ID。
- 日期時間為 UTC ISO 8601（例如 2026-12-23T02:00:00.000Z）；顯示依 Asia/Taipei。課次日期另有 YYYY-MM-DD localDate。
- 一切可編輯 entity 使用 BaseEntity：id:string、createdAt:string、updatedAt:string、revision:int>=1、deletedAt:string|null。P0 revision 每次修改 +1；P2 serverRevision 與本機 revision 分離。
- null 表示明確無值，可選欄位可省略；空字串不等於未知，文字不得由 AI 自動填造成確定內容。
- 文字儲存完整原文；檢索正規化欄位另存／重建。除正規化搜尋以外，不改繁簡、異體、標點。
- IndexedDB 不強制 FK，application 層應在 transaction 驗證參照、同課程、樹無循環、排序。所有刪除優先 soft delete；不可留下無法追蹤筆記。
- 個人草稿、筆記、附件預設 private。備份及 local store 不放 credentials、API keys。
- 版本變更需 migration、備份 fixture 與測試；不將現有資料清空以迴避相容性問題。

## 2. 實體與關聯

```mermaid
erDiagram
  COURSE ||--o{ LESSON : includes
  COURSE ||--o{ MINDMAP_NODE : owns
  MINDMAP_NODE ||--o{ MINDMAP_NODE : parent_of
  MINDMAP_NODE ||--o{ MINDMAP_EDGE : semantic_links
  SCRIPTURE ||--o{ SCRIPTURE_ALIAS : names
  SCRIPTURE ||--o{ SCRIPTURE_SECTION : includes
  SCRIPTURE_SECTION ||--o{ MINDMAP_NODE : mapped_to
  LESSON ||--o{ CLASS_NOTE : captured_in
  MINDMAP_NODE ||--o{ CLASS_NOTE : attached_to
  CLASS_NOTE ||--o{ NOTE_VERSION : history
  CLASS_NOTE ||--o{ CITATION_SEARCH : searches
  CITATION_SEARCH ||--o{ CITATION_CANDIDATE : yields
  CLASS_NOTE ||--o{ CITATION_REFERENCE : confirms
  CITATION_CANDIDATE o|--o{ CITATION_REFERENCE : may_be_selected
  COURSE ||--o{ ATTACHMENT : owns
  CLASS_NOTE ||--o{ REFLECTION : optional_extension
```

note.nodeId 可 null（未歸類）或掛到專用 inbox 節點；選定 P0 以 null 表示未歸類，由 UI 動態呈現，不建假節點。所有引用 noteId 必須在同 course/lesson 範圍。

## 3. P0 stores 與欄位

欄位除明示可空／選填外必填。未列表的 BaseEntity 欄位由上節統一規定。長度為設計限制（可調整有測試，禁止悄悄截斷）。

| Store | 主要欄位（型別） | 規則 |
|---|---|---|
| courses | title:string (1–200)、description?:string、status:active/archived、rootNodeId:UUID|null、language:"zh-TW"、sourceKind?:manual/demo | P0 單人多課程；新增課程同一交易建立唯一有效根節點；未指定 sourceKind 視為 manual；刪除課程軟刪整體需確認。 |
| lessons | courseId:UUID、localDate:string、title:string、order:int、activeNodeId:UUID|null、summary?:string、status?:active/archived | activeNodeId 同課程；開始課次可無節點；既有未指定 status 視為 active。 |
| scriptures | title:string、canonicalId?:string、author?:string、translator?:string、edition?:string、catalogSource?:string、sourceUrl?:string、license?:string、attribution?:string | 名稱不等同版本；版本未知可空，canonicalId 非全來源唯一；手動名稱捷徑標示待查，不聲稱經論原文或版本已核對。 |
| scriptureAliases | scriptureId:UUID、alias:string、normalizedAlias:string | 同 scripture + normalizedAlias 唯一；同別名可指向多版本；速記用本機別名做名稱建議。 |
| scriptureSections | scriptureId:UUID、parentId:UUID|null、title:string、order:int、text?:string、locator?:object、sourceVersion?:string、sourceUrl?:string、license?:string | parent 同 scripture；原文字段僅已授權內容；locator 不明必須標示未知。 |
| mindMapNodes | courseId:UUID、parentId:UUID|null、title:string、nodeType:root/outline/scripture/handout/topic、sectionId:UUID|null、content?:string、order:int、collapsed:boolean、bookmarked:boolean、sourceKind:manual/scripture/handout/demo、sourceDescription?:string | 每 course 一個 active root；同 parent 排序穩定；刪除 subtree 前提示附掛資料。 |
| mindMapEdges | courseId:UUID、fromNodeId:UUID、toNodeId:UUID、edgeType:"related"、label:string、origin:user/aiSuggested、status:proposed/accepted/rejected | P0 可不開放編輯（store 可 P2 再新增）；階層關聯只用 parentId，不同時雙寫樹邊。P2 語意邊允許循環但禁自連。 |
| classNotes | courseId:UUID、lessonId:UUID、nodeId:UUID|null、noteType:citation/teaching/question/reflection/general、sourceHint?:string、fragmentStart?:string、fragmentEnd?:string、keywords:string[]、rawNote:string、rawInput?:string、contentRevision:int、searchStatus:NA/Pending/Searching/Candidates/Review/Confirmed/Unresolved、syncStatus:Local/Pending/Synced/Conflict、originalVersionId:UUID、latestVersionId:UUID、clientMutationId:UUID | noteType 非 citation 時 NA；引文至少 sourceHint、fragment、keywords、rawInput 或 rawNote 其中一項有實質線索；正文與原始簡記最大 20,000 字。contentRevision 僅內容異動時 +1，clientMutationId 固定為建立操作。P0 syncStatus 固定 Local。 |
| noteVersions | id、noteId、revision:int、snapshot:object（限定欄位）、reason:created/edited/moved/restored、createdAt、clientMutationId:UUID、draftId?:UUID、draftRevision?:int | append-only；原始版不可修改。snapshot 保存當時線索、文字、原始簡記、nodeId、noteType、contentRevision，禁止含環狀參照。每次草稿正式保存的操作與草稿 ID 唯一。 |
| drafts | id、courseId、lessonId、nodeId:null/UUID、editingNoteId:UUID|null、baseNoteRevision:int|null、noteType、entryMode?:simple/detailed、fields:object、updatedAt、revision:int、clientMutationId:UUID | 支援新增及編輯草稿；寫入檢查草稿 revision；正式保存檢查原筆記 revision，成功時同交易清除草稿。 |
| citationReferences | noteId:UUID、courseId:UUID、candidateId:UUID|null、origin:manual/sourceAdapter、passageText:string、workTitle:string、workId?:string、author?:string、translator?:string、edition?:string、volume?:string、chapter?:string、locator?:object、sourceUrl?:string、sourceName:string、sourceVersion?:string、license?:string、attribution?:string、retrievedAt?:string、verificationStatus:unverified/verified/retracted、confirmedAt?:string、confirmedBy?:string、confirmedNoteRevision?:int、passageHash?:string、replacesReferenceId:UUID|null | 手動可不知頁欄行，但須顯示「定位未核對」；不能自動 verified。verified 需使用者確認、confirmedNoteRevision 與當前 note contentRevision 一致，以及可查核出處（來源與可定位資訊）；撤回不刪史料；一 note 可多版本。 |
| attachments | courseId:UUID、nodeId?:UUID、fileName:string、mimeType:string、sizeBytes:int、sha256:string、blob:Blob、license?:string、sourceDescription?:string | 有授權才能匯入；PDF 作附件，預設不向外部傳送；大小限制與空間確認。 |
| appSettings | key:string、value:typed JSON、updatedAt:string | commonScriptureNames、recentScriptureNames（各最多 8 個）、keepCitationSource、currentContext（courseId/lessonId/nodeId）、recent-course:<courseId>、recent-lesson:<lessonId>、字級、顯示設定、離線檢查、最近備份時間；不寫 token。 |

Reflection 初期以 noteType=reflection 保存，P2 有專門延伸欄位再新增 reflections，避免兩份筆記主資料。教授師開示速記使用 teaching 類別並註明「個人速記」；AI 補充另在 P1 以 provenance 記錄，不變成 teaching。

### 3.1 索引提案（Dexie schema v1）

以下是核心索引宣告的設計約定；以開發時實際 Dexie 型別及索引測試核對。布林及 null 不作主要索引 key；以 ISO 字串、數字、UUID 組合。主鍵 id 或 key。

```ts
const schemaV1 = {
  courses: "id,status,updatedAt",
  lessons: "id,courseId,[courseId+localDate]",
  scriptures: "id,title,canonicalId",
  scriptureAliases: "id,scriptureId,normalizedAlias,&[scriptureId+normalizedAlias]",
  scriptureSections: "id,scriptureId,parentId,[scriptureId+order]",
  mindMapNodes: "id,courseId,parentId,[courseId+order],[parentId+order]",
  classNotes: "id,courseId,lessonId,nodeId,searchStatus,noteType,[courseId+searchStatus],[lessonId+createdAt],&clientMutationId",
  noteVersions: "id,noteId,&[noteId+revision],&clientMutationId,&draftId",
  drafts: "id,courseId,lessonId,editingNoteId,updatedAt,&clientMutationId",
  citationReferences: "id,noteId,courseId,verificationStatus,candidateId",
  attachments: "id,courseId,nodeId,sha256",
  appSettings: "key,updatedAt",
};
```

注意：null nodeId/parentId 不會有可靠 index entries，未歸類和 root 查詢透過 courseId 後過濾，不用 null 做 index key。delete/archived 過濾 application 層處理。revision 以實際交易檢查，非僅 UI 互斥。

## 4. P1–P2 新增 stores

| Store | 階段 | 欄位及規則 |
|---|---|---|
| citationSearches | P1 | BaseEntity、noteId、noteRevision、requestFingerprint、queryPlan、consentId、jobId?、status:Queued/Running/Succeeded/Partial/Failed/Canceled、attempt、lastErrorCode?、retrievedAt?；任務保留輸入快照（必要欄位）與重試。 |
| citationCandidates | P1 | BaseEntity、searchId、sourceId、workTitle、workId?、author?、translator?、edition?、volume?、chapter?、locator?、sourceUrl?、sourceVersion?、license?、attribution?、passageText、passageHash、matchedSnippets[]、matchMethod[]、rankScore?、rankRationale?、retrievedAt、status:proposed/rejected/selected；模型不能建沒有 source witness 的候選。 |
| aiAnnotations | P1 | BaseEntity、noteId、candidateId?、kind:summary/querySuggestion/explanation、text、provider/model、createdAt、basedOnIds[]、status:suggested/accepted/rejected；一律 AI 標籤，不寫入 teaching。 |
| consentRecords | P1 | BaseEntity、scope、fieldsAllowed[]、providers[]、grantedAt、revokedAt?、jobId?；不可把一次單筆同意擴張為所有課程。 |
| outbox | P2 | operationId(UUID PK)、entityType、entityId、baseRevision、operation:create/update/delete、payload、createdAt、status、attempt；entity+version+outbox 同交易。 |
| syncState | P2 | key(account/device)、cursor、serverRevisionMap、lastSyncAt、status；帳號切換保護。 |
| syncConflicts | P2 | BaseEntity、entityType、entityId、baseSnapshot?、localSnapshot、remoteSnapshot、localRevision、serverRevision、resolutionStatus:open/resolved、resolvedAt?。 |
| scripturePacks | P2 | BaseEntity、packId、version、manifestHash、license、attribution、bytes、status:downloading/verified/active/failed、installedAt?、lastCheckedAt?；active 由交易切換。 |
| mindMapEdges | P2 | 參考 P0 欄位表，P2 於 migration 新增。 |
| reflections | P2 | BaseEntity、noteId、practiceContext?、insight?、followUpDate?；是 reflection 類筆記延伸，不覆蓋 classNotes。 |
| syncLogs | P2 | id、operationId、entityType、entityId、resultCode、timestamp、correlationId；不得記完整原文或 token。 |

## 5. 狀態機

### 5.1 引文（classNotes.searchStatus）

```text
NA（非引文）
Pending -> Searching -> Candidates -> Review -> Confirmed
                      -> Unresolved
                      -> Pending（取消 / 失敗可重試）
Candidates / Review -> Unresolved（皆拒絕）
Unresolved -> Pending（補線索或重試）
Pending -> Review（手動補入引用）
Review -> Confirmed（使用者核對）
Confirmed -> Review（撤回最後一筆 verified 或線索修訂需重核）
```

- Confirmed 條件：存在至少一筆未撤回 verified reference、confirmedNoteRevision 對應本次核對的 note contentRevision，且人工操作明確同意。修訂原始線索後，已確認引文先保留並標示基於舊 contentRevision（reference 保留 confirmedNoteRevision），新內容版本回 Review，確認後再變 Confirmed。
- job 狀態與 note 狀態是不同字段；舊 revision 任務完結不能誤標新版本已查。
- 沒有結果並非經文不存在；Unresolved 顯示「無法確認」。P0 手動不必經過 Searching。
- 所有狀態變遷驗證，重送不得產生重複 reference。禁止 UI 直接把候選改成 confirmed。

### 5.2 層級與刪除

- 移動節點：讀祖先鏈及目標子節點，拒絕自連、跨課程或循環；同一交易更新 parentId、order 和 version（節點結構操作可依事件紀錄）。
- 節點新增與移動驗證完整有效樹及 expectedRevision；移動／排序在單一交易依 parentId 與 beforeNodeId 更新受影響的兄弟群組 order，根節點不可移動。
- 筆記歸位或調整節點採 reason=moved 的不可變版本與操作 UUID 去重，同一交易保存 nodeId、revision、latestVersionId 與歷史；contentRevision、查找狀態與原始文字保持原值。
- 軟刪節點：若有筆記／子節點／附件，提供取消、移動筆記至未歸類／其他節點、連同 subtree 軟刪（明確提示）。P0 預設移動並保留筆記；此項尚待後續垃圾桶工作。
- 解除課次／課程不硬刪原稿；父層 deletedAt 控制整體可見性，子資料保持原狀並可還原父層；已封存課程與課次唯讀，課程封存仍可匯出。永久清除垃圾桶是獨立二次確認操作；有備份提示。

## 6. JSON 範例

本例為自製測試資料，不代表教授師真實講授。UUID 及日期供 fixture 使用。

```json
{
  "id": "98c594d0-5cdb-47cd-9ae8-d7671591a4b5",
  "courseId": "80b18fc9-d136-47ff-aac2-84f464c92723",
  "lessonId": "e02d7cb7-23c4-4d65-bc63-e9eedf41e4b2",
  "nodeId": null,
  "noteType": "citation",
  "sourceHint": "壇經",
  "fragmentStart": "何期自性",
  "fragmentEnd": "能生萬法",
  "keywords": ["自性"],
  "rawNote": "",
  "searchStatus": "Pending",
  "syncStatus": "Local",
  "originalVersionId": "c9bd1707-a829-41f7-a571-5d264ef16340",
  "latestVersionId": "c9bd1707-a829-41f7-a571-5d264ef16340",
  "clientMutationId": "33d9067d-63fb-4ca3-a295-a6978fd632e1",
  "createdAt": "2026-12-23T02:00:00.000Z",
  "updatedAt": "2026-12-23T02:00:00.000Z",
  "revision": 1,
  "contentRevision": 1,
  "deletedAt": null
}
```

Locator 為來源相關結構，例如 { "scheme": "cbeta", "workId": "T0235", "volume": "1", "start": null, "end": null }。頁欄行只在來源核實後填入；其他來源可使用頁碼、段落或永久 URI，不可自行推算大藏經頁欄行。

## 7. 完整備份格式 v1

JSON 頂層：
- format = "dharmanote-backup"
- schemaVersion = 1（資料格式版本，與 appVersion、IndexedDB version 分開）
- appVersion、exportedAt、backupId
- data：依 store 名稱的 collections（含軟刪資料、歷史、草稿、手動引文、設定；data.attachments 只保存附件 metadata，不含 blob；不含可重新取得 cache 及秘密）
- attachments：獨立陣列，每筆以 attachmentId 對應 data.attachments metadata，保存 contentBase64、mimeType、sizeBytes、sha256；完整備份須每一附件皆一對一且 hash 一致
- manifest：collectionCounts、payloadSha256（以固定 UTF-8 canonical JSON 的 {"data":data,"attachments":attachments} 物件計算 SHA-256；例如 RFC 8785 相容 canonicalization，規格與測試固定；hash 不含自身）
- P1/P2 新版 schemaVersion 依實際欄位遷移，無法識別的版本須拒絕，不能默默忽略資料。

完整備份與 Markdown/OPML **不同**：Markdown/OPML 為閱讀及可攜性，非無損還原。備份預設輸出 DharmaNote-backup-YYYYMMDD-HHmmss.json；資料可能私密，UI 提示另存可信位置。

P0 預設匯入限制建議：JSON 100 MiB、單一附件 20 MiB、總附件 50 MiB、節點深度 100、總節點 10,000、筆記 50,000。P0 實機需依記憶體／支援情況測試及調整；匯出不得產生自身無法還原的檔，超過限制明確提示，不能部分刪除資料。附件不納入時只能標為「部分備份」，不得當完整備份。

還原比較標題、筆數、hash 及 FK；測試 malformed JSON、未知 version、重複 ID、dangling reference、循環、摘要錯誤、交易中斷、配額不足。整體取代需先保留現況完整備份並請使用者明確確認。

## 8. P2 PostgreSQL 設計要求

- 每個私人 entity 有 owner_id，UUID PK，必要 FK 同 owner；auth 主體不直接接受客戶端宣告 owner。
- revision、server_change_sequence 由 server transaction 產生，改寫檢查 expected revision；建立 unique(owner_id, operation_id) 做冪等處理。
- 索引：(owner_id, course_id)、(owner_id, note_id)、(owner_id, sequence)、(owner_id, status)、(owner_id, parent_id, order)。
- 內容、原始版本、引文來源分離；tombstone / 備份保留策略及帳號刪除需求可配置，導入前另定政策。
- 不需在 P0 建空 SQL 資料庫。正式 migration、FK、型別、精確 locator JSONB 結構由 P2 ADR 及整合測試確定。

## 9. 遷移驗收

1. 已有 v1 筆記及原始版本 fixture，升級後 content、UUID、revision、parent、references 與附件 hash 相同。
2. migration 故意 throw，DB 保持舊版本可復原，不執行刪庫。
3. 還原於乾淨 browser profile，逐 collection count、原文與關聯一致。
4. 不同編輯視窗或重複保存的版本競爭不得覆寫；使用比較 revision 及 conflict UI。
