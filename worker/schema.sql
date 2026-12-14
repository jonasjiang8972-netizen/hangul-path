-- 韩语学习站后端 D1 表结构
CREATE TABLE IF NOT EXISTS records (
  tbl TEXT NOT NULL,
  key TEXT NOT NULL,
  data TEXT NOT NULL,
  ts INTEGER NOT NULL,
  server_ts INTEGER NOT NULL,
  device TEXT,
  PRIMARY KEY (tbl, key)
);
CREATE INDEX IF NOT EXISTS idx_records_server_ts ON records (server_ts);

CREATE TABLE IF NOT EXISTS usage (
  day TEXT PRIMARY KEY,
  count INTEGER NOT NULL
);
