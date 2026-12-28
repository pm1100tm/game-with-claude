import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import './globals.css'

export const metadata: Metadata = { title: '쇼츠 메이커', description: '15~30초 유튜브 쇼츠를 만드는 작업대' }
export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="ko"><body>{children}</body></html>
}
