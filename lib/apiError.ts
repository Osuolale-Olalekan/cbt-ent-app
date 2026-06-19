import { NextResponse } from 'next/server'

export function apiError(err: unknown, label: string) {
  console.error(label, err)
  if (err instanceof Error) {
    if (err.message === 'Unauthorized') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (err.message === 'Forbidden')    return NextResponse.json({ error: 'Forbidden' },    { status: 403 })
  }
  return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
}