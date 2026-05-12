import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'



async function analyzeGap(requirements, goals) {
  const res = await fetch('/api/analyze-gap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requirements, goals }),
  })
  if (!res.ok) {
    const err = await res.json()
    throw new Error(err.error ?? 'サーバーエラー')
  }
  return res.json()
}

const labelStyle = { display: 'block', fontSize: '0.8125rem', fontWeight: '500', color: '#374151', marginBottom: '0.3rem' }
const inputStyle = { width: '100%', padding: '0.5rem 0.75rem', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '0.9375rem', boxSizing: 'border-box', background: '#fff' }
const primaryBtn = (disabled) => ({ padding: '0.6rem 1.25rem', background: '#3b82f6', color: '#fff', border: 'none', borderRadius: '6px', cursor: disabled ? 'not-allowed' : 'pointer', fontWeight: '600', opacity: disabled ? 0.7 : 1 })
const cardStyle = { background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '0.875rem' }
const secLabel = { fontSize: '0.75rem', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '0.4rem' }
const tagWrap = { display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }

function PriorityBadge({ priority }) {
  const map = { high: { label: '優先度：高', color: '#ef4444' }, medium: { label: '優先度：中', color: '#f97316' }, low: { label: '優先度：低', color: '#22c55e' } }
  const { label, color } = map[priority] ?? map.medium
  return <span style={{ fontSize: '0.75rem', fontWeight: '600', color, background: `${color}18`, padding: '0.2rem 0.6rem', borderRadius: '9999px' }}>{label}</span>
}

function SkillTag({ label, type }) {
  const colors = { matched: { bg: '#f0fdf4', color: '#16a34a', border: '#86efac' }, gap: { bg: '#fef2f2', color: '#dc2626', border: '#fca5a5' }, required: { bg: '#eff6ff', color: '#2563eb', border: '#93c5fd' } }
  const c = colors[type] ?? colors.required
  return <span style={{ fontSize: '0.75rem', fontWeight: '500', background: c.bg, color: c.color, border: `1px solid ${c.border}`, padding: '0.2rem 0.6rem', borderRadius: '9999px' }}>{label}</span>
}

function AnalysisResult({ analysis }) {
  return (
    <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
      <div style={cardStyle}><p style={{ fontSize: '0.875rem', color: '#374151', lineHeight: 1.6 }}>{analysis.summary}</p></div>
      <div style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
          <span style={secLabel}>優先度</span><PriorityBadge priority={analysis.priority} />
        </div>
        <p style={{ fontSize: '0.8125rem', color: '#6b7280', lineHeight: 1.6 }}>{analysis.priorityReason}</p>
      </div>
      <div style={cardStyle}>
        <span style={secLabel}>必要スキル</span>
        <div style={tagWrap}>{analysis.requiredSkills?.map(s => <SkillTag key={s} label={s} type="required" />)}</div>
        <span style={{ ...secLabel, marginTop: '0.75rem', display: 'block' }}>✅ 既存目標と合致</span>
        <div style={tagWrap}>{analysis.matchedSkills?.length > 0 ? analysis.matchedSkills.map(s => <SkillTag key={s} label={s} type="matched" />) : <span style={{ fontSize: '0.8125rem', color: '#9ca3af' }}>合致するスキルなし</span>}</div>
        <span style={{ ...secLabel, marginTop: '0.75rem', display: 'block' }}>❌ 不足スキル（ギャップ）</span>
        <div style={tagWrap}>{analysis.gapSkills?.length > 0 ? analysis.gapSkills.map(s => <SkillTag key={s} label={s} type="gap" />) : <span style={{ fontSize: '0.8125rem', color: '#9ca3af' }}>ギャップなし</span>}</div>
      </div>
      <div style={{ ...cardStyle, background: '#fffbeb', border: '1px solid #fde68a' }}>
        <span style={{ ...secLabel, color: '#92400e' }}>💡 アクションプラン</span>
        <p style={{ fontSize: '0.875rem', color: '#78350f', lineHeight: 1.7 }}>{analysis.recommendation}</p>
      </div>
    </div>
  )
}

export default function Jobs() {
  const { user } = useAuth()
  const [jobs, setJobs] = useState([])
  const [goals, setGoals] = useState([])
  const [loading, setLoading] = useState(true)
  const [analyzing, setAnalyzing] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ title: '', requirements: '' })
  const [openId, setOpenId] = useState(null)

  useEffect(() => { fetchJobs(); fetchGoals() }, [])

  async function fetchGoals() {
    const { data } = await supabase.from('goals').select('id, title, category')
    setGoals(data ?? [])
  }

  async function fetchJobs() {
    setLoading(true)
    const { data, error } = await supabase.from('jobs').select('*').order('created_at', { ascending: false })
    if (error) setError(error.message)
    else setJobs(data)
    setLoading(false)
  }

  async function handleAnalyze(e) {
    e.preventDefault()
    if (!form.title.trim() || !form.requirements.trim()) { setError('案件名と要件は必須です'); return }
    setAnalyzing(true); setError('')
    try {
      const analysis = await analyzeGap(form.requirements, goals)
      const { data, error } = await supabase.from('jobs').insert({ user_id: user.id, title: form.title.trim(), requirements: form.requirements.trim(), analysis: JSON.stringify(analysis) }).select().single()
      if (error) throw new Error(error.message)
      setJobs(prev => [data, ...prev])
      setForm({ title: '', requirements: '' })
      setOpenId(data.id)
    } catch (e) { setError(e.message) }
    setAnalyzing(false)
  }

  async function handleDelete(id) {
    const { error } = await supabase.from('jobs').delete().eq('id', id)
    if (error) { setError(error.message); return }
    setJobs(prev => prev.filter(j => j.id !== id))
    if (openId === id) setOpenId(null)
  }

  return (
    <div style={{ maxWidth: '640px', margin: '0 auto', paddingTop: '1.5rem' }}>
      <h1 style={{ fontSize: '1.5rem', fontWeight: 'bold', marginBottom: '1.5rem' }}>案件管理</h1>
      <form onSubmit={handleAnalyze} style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '1.25rem', marginBottom: '2rem' }}>
        <h2 style={{ fontSize: '1rem', fontWeight: '600', marginBottom: '1rem' }}>案件要件を貼り付けてギャップ分析</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div>
            <label style={labelStyle}>案件名</label>
            <input type="text" placeholder="例：Reactエンジニア募集（リモート）" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>案件要件</label>
            <textarea placeholder={'案件の要件をそのまま貼り付けてください'} value={form.requirements} onChange={e => setForm(f => ({ ...f, requirements: e.target.value }))} rows={6} style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.6 }} />
          </div>
          {error && <p style={{ color: '#ef4444', fontSize: '0.875rem' }}>{error}</p>}
          <button type="submit" disabled={analyzing} style={primaryBtn(analyzing)}>{analyzing ? '🔍 AIが分析中...' : '🔍 AIでギャップ分析'}</button>
        </div>
      </form>
      {loading ? <p style={{ color: '#6b7280' }}>読み込み中...</p> : jobs.length === 0 ? <p style={{ color: '#6b7280' }}>まだ案件が登録されていません</p> : (
        <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {jobs.map(job => {
            const analysis = job.analysis ? JSON.parse(job.analysis) : null
            const isOpen = openId === job.id
            return (
              <li key={job.id} style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', flex: 1 }}>
                    <span style={{ fontWeight: '600' }}>{job.title}</span>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      {analysis && <PriorityBadge priority={analysis.priority} />}
                      <span style={{ fontSize: '0.75rem', color: '#9ca3af' }}>{new Date(job.created_at).toLocaleDateString('ja-JP')}</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    {analysis && <button onClick={() => setOpenId(isOpen ? null : job.id)} style={{ fontSize: '0.8125rem', color: '#3b82f6', background: 'none', border: 'none', cursor: 'pointer' }}>{isOpen ? '▲ 閉じる' : '▼ 分析結果'}</button>}
                    <button onClick={() => handleDelete(job.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#9ca3af', fontSize: '1.25rem', lineHeight: 1 }} title="削除">×</button>
                  </div>
                </div>
                {isOpen && analysis && <AnalysisResult analysis={analysis} />}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
