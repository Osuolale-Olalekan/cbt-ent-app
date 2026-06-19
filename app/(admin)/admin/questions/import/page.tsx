'use client'

import { useState, useRef, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import AdminShell from '@/components/admin/AdminShell'
import { Card, CardHeader, Button } from '@/components/ui'
import { fetchWithAuth } from '@/lib/fetchWithAuth'

interface ImportResult {
  imported: number
  skipped:  number
  errors:   string[]
}

const SAMPLE_CSV = `question,type,option_a,option_b,option_c,option_d,correct_answer,marks,difficulty,explanation,tags
"Which data structure uses LIFO ordering?",mcq,Queue,Stack,Array,Tree,b,2,easy,"A stack uses LIFO",data-structures
"TCP is a connectionless protocol.",true_false,,,,,false,1,easy,"TCP is connection-oriented",networking
"Explain Big-O notation.",theory,,,,,,,5,hard,"Time complexity analysis",algorithms`

function ImportContent() {
  const router         = useRouter()
  const searchParams   = useSearchParams()
  const examId         = searchParams.get('examId') ?? ''
  const bankId         = searchParams.get('bankId') ?? ''

  const fileRef        = useRef<HTMLInputElement>(null)
  const [file, setFile]         = useState<File | null>(null)
  const [result, setResult]     = useState<ImportResult | null>(null)
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState('')

  const handleUpload = async () => {
    if (!file) { setError('Please select a CSV file'); return }
    setError('')
    setLoading(true)

    try {
      const formData = new FormData()
      formData.append('file', file)
      if (examId) formData.append('examId', examId)
      if (bankId) formData.append('bankId', bankId)

      const res  = await fetchWithAuth('/api/questions/bulk-import', { method: 'POST', body: formData })
      const data = await res.json()
      if (!res.ok) { setError(data.error ?? 'Import failed'); return }
      setResult(data)
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AdminShell title="Import Questions (CSV)">
      <div className="max-w-2xl space-y-5">
        <Card>
          <CardHeader title="Upload CSV File" />
          <div className="p-5 space-y-4">
            <div
              onClick={() => fileRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
                file ? 'border-blue-500/50 bg-blue-500/5' : 'border-[#2a3350] hover:border-[#3a4a6a]'
              }`}
            >
              <div className="flex flex-col items-center gap-3">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke={file ? '#4f7cff' : '#6b7494'} strokeWidth="1.5">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="17 8 12 3 7 8"/>
                  <line x1="12" y1="3" x2="12" y2="15"/>
                </svg>
                <div>
                  <p className="text-sm font-medium text-[#e8eaf0]">
                    {file ? file.name : 'Click to select CSV file'}
                  </p>
                  <p className="text-xs text-[#6b7494] mt-1">
                    {file ? `${(file.size / 1024).toFixed(1)} KB` : 'CSV (.csv) — max 10MB'}
                  </p>
                </div>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".csv"
                className="hidden"
                onChange={(e) => { setFile(e.target.files?.[0] ?? null); setResult(null) }}
              />
            </div>

            {examId && (
              <p className="text-xs text-[#9aa3c0]">
                Adding to exam: <span className="text-blue-400 font-mono">{examId}</span>
              </p>
            )}

            {error && <p className="text-sm text-red-400">{error}</p>}

            <div className="flex gap-3">
              <Button onClick={handleUpload} loading={loading} disabled={!file}>
                Import Questions
              </Button>
              <Button variant="ghost" onClick={() => router.back()}>Cancel</Button>
            </div>
          </div>
        </Card>

        {result && (
          <Card>
            <CardHeader title="Import Complete" />
            <div className="p-5">
              <div className="grid grid-cols-3 gap-4 mb-4">
                {[
                  { label: 'Imported', value: result.imported, color: 'text-emerald-400' },
                  { label: 'Skipped',  value: result.skipped,  color: 'text-amber-400' },
                  { label: 'Errors',   value: result.errors.length, color: 'text-red-400' },
                ].map((s) => (
                  <div key={s.label} className="bg-[#0f1320] rounded-xl p-3 text-center">
                    <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
                    <p className="text-xs text-[#6b7494]">{s.label}</p>
                  </div>
                ))}
              </div>
              {result.errors.length > 0 && (
                <div className="bg-red-500/5 border border-red-500/20 rounded-lg p-3 mb-4">
                  <p className="text-xs font-semibold text-red-400 mb-2">Row errors:</p>
                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    {result.errors.map((e, i) => (
                      <p key={i} className="text-xs text-[#9aa3c0] font-mono">{e}</p>
                    ))}
                  </div>
                </div>
              )}
              {result.imported > 0 && (
                <Button
                  onClick={() =>
                    examId ? router.push(`/admin/exams/${examId}`) : router.push('/admin/questions')
                  }
                >
                  View Questions →
                </Button>
              )}
            </div>
          </Card>
        )}

        <Card>
          <CardHeader title="CSV Format Guide" />
          <div className="p-5">
            <p className="text-xs text-[#9aa3c0] mb-3">Required columns (header row must match exactly):</p>
            <div className="overflow-x-auto mb-4">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr>
                    {['Column', 'Required', 'Values', 'Notes'].map((h) => (
                      <th key={h} className="text-left px-3 py-2 bg-[#0f1320] border border-[#2a3350] text-[#6b7494] font-semibold">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['question',     '✓',       'Any text',                          'The question text'],
                    ['type',         '✓',       'mcq|theory|fill_blank|true_false',  ''],
                    ['option_a–d',   'MCQ only','Any text',                          'Leave blank for theory'],
                    ['correct_answer','MCQ/fill','a/b/c/d or exact text',            ''],
                    ['marks',        '',        'Integer ≥ 0',                       'Default: 1'],
                    ['difficulty',   '',        'easy|medium|hard|expert',           'Default: medium'],
                    ['explanation',  '',        'Any text',                          'Shown after exam'],
                    ['tags',         '',        'semicolon-separated',               'e.g. dsa;sorting'],
                  ].map(([col, req, vals, notes]) => (
                    <tr key={col} className="border-b border-[#2a3350]">
                      <td className="px-3 py-2 font-mono text-blue-400">{col}</td>
                      <td className="px-3 py-2 text-[#9aa3c0]">{req}</td>
                      <td className="px-3 py-2 text-[#6b7494]">{vals}</td>
                      <td className="px-3 py-2 text-[#6b7494]">{notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <details>
              <summary className="text-xs text-blue-400 cursor-pointer hover:text-blue-300">
                Show sample CSV
              </summary>
              <pre className="mt-3 p-3 bg-[#0f1320] border border-[#2a3350] rounded-lg text-[10px] text-[#9aa3c0] overflow-x-auto font-mono whitespace-pre-wrap leading-relaxed">
                {SAMPLE_CSV}
              </pre>
            </details>
          </div>
        </Card>
      </div>
    </AdminShell>
  )
}

export default function ImportQuestionsPage() {
  return (
    <Suspense fallback={
      <AdminShell title="Import Questions">
        <div className="flex justify-center py-20">
          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        </div>
      </AdminShell>
    }>
      <ImportContent />
    </Suspense>
  )
}
