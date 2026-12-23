# ADR 0004 — 完整課堂速記與典籍捷徑

- 日期：2026-12-23
- 狀態：已採用；M1-04，FR-04～06、AC-02/03/09/10/11

## 決策

- 課次的常駐快速入口可新增引文、開示速記、疑問、心得、一般筆記。預設採當前有效節點；無節點或明確新增未歸類時為 null。草稿捕捉開始記錄時的課次與節點，保存後留在同一課次及當前節點。
- 引文簡記接受任意文字或明確 @典籍｜前文｜後文｜重點 格式，也支援半形 |。解析僅作輸入輔助，rawInput 逐字保存原始簡記。詳細模式提供典籍、前文、後文、任意片段／重點、關鍵字；模式切換不改寫欄位。再次編輯簡記會更新其解析擁有的欄位，獨立詳細重點保留。非引文只顯示正文與類別。
- Draft.entryMode 為向後相容選填欄位 simple/detailed，舊草稿按既有欄位推定。DraftSession 延用 300ms debounce、序列化刷寫、完整交易回報及 UUID 去重。草稿重載復原包含模式與全部輸入。網頁內導覽先嘗試刷寫；系統中斷僅保證最後已提交的資料，實機驗收仍必要。
- 本機 ScriptureAlias 提供自動完成，另以 appSettings 的 commonScriptureNames、recentScriptureNames（各最多 8 個、正規化去重）、keepCitationSource 保存常用、近期及下一筆是否沿用來源。初始常用僅是名稱捷徑；使用者輸入的名稱建立手動待查的 Scripture/ScriptureAlias，無 canonicalId、原文或授權聲稱。正式引文保存、原始／修訂版本、近期名稱及草稿移除同交易成功，故障則同時回滾。
- 編輯原筆記使用 editingNoteId 與 baseNoteRevision，初始版本永不改寫；歷史版本缺失時拒絕正式修訂。可查看原始與歷次版本。筆記軟刪只寫 deletedAt/revision，還原以新 reason=restored 版本記錄並保留 contentRevision、原始文字、查找狀態與歷史；不提供永久清除。
- 保存失敗明示尚未儲存、錯誤及重試。可複製所有線索與文字，Clipboard API 失敗時提供唯讀文字選取；瀏覽器 storage.estimate 可用時顯示估計容量，未支援則如實提示。
- 既有 IndexedDB schema v1 與 lockfile 不變；未部署、不啟用外部 API、未重置正式資料庫。M1-05 接續心智圖／大綱切換及觸控，M1-06 接續手動引文核對，M2 完成備份與完整離線機制。
