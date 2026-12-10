-- void:allow-destructive
-- 土台の疎通確認用の仮のテーブル smoke_checks を消す（#47）。
-- 入っているのは、管理画面と Workflow から書いた確認用の行だけで、残すデータはない。
DROP TABLE `smoke_checks`;
