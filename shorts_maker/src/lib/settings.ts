import type { DatabaseSync } from 'node:sqlite'

export function getChannelName(db: DatabaseSync): string {
  return (db.prepare("SELECT value FROM settings WHERE key='channelName'").get()?.value as string) ?? ''
}
export function setChannelName(db: DatabaseSync, name: string): void {
  db.prepare("INSERT OR REPLACE INTO settings VALUES('channelName',?)").run(name)
}
