"""Single-deployment daily budget. No prompts, answers or client identifiers."""
import sqlite3
from contextlib import closing
from datetime import datetime, timezone


def reserve(path: str, limit: int) -> bool:
    day = datetime.now(timezone.utc).date().isoformat()
    with closing(sqlite3.connect(path)) as db, db:
        db.execute('CREATE TABLE IF NOT EXISTS usage(day TEXT PRIMARY KEY, requests INTEGER NOT NULL)')
        db.execute('DELETE FROM usage WHERE day < ?', (day,))
        db.execute('INSERT OR IGNORE INTO usage VALUES (?,0)', (day,))
        result = db.execute('UPDATE usage SET requests=requests+1 WHERE day=? AND requests<?', (day, limit))
        return result.rowcount == 1
