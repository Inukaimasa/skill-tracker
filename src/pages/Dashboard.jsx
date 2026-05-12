import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { ActivityChart, GoalProgressList } from '../components/ProgressCharts'

const TODAY = new Date().toISOString().split('T')[0]

function formatDate(dateStr) {
  const diff = Math.round((new Date(TODAY) - new Date(dateStr)) / (1000 * 60 * 60 * 24))
  if (diff === 0) return '今日'
  if (diff === 1) return '昨日'
  return `${diff}日前`
}

export default function Dashboard() {
  const { user } = useAuth()
  const [logs, setLogs] = useState([])
  const [goals, setGoals] = useState([])
  const [milestones, setMilestones] = useState({})
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => {
    fetchAll()
    inputRef.current?.focus()
  }, [])

  async function fetchAll() {
    const [{ data: logsData }, { data: goalsData }] = await Promise.all([
      supabase.from('daily_logs').select('*').order('date', { ascending: false }).limit(30),
      supabase.from('goals').select('*').order('deadline', { ascending: true }),
    ])
    setLogs(logsData ?? [])

    const gd = goalsData ?? []
    setGoals(gd)

    if (gd.length > 0) {
      const { data: msData } = await supabase
        .from('milestones')
        .select('*')
        .in('goal_id', gd.map(g => g.id))
      const grouped = {}
      for (const m of (msData ?? [])) {
        if (!grouped[m.goal_id]) grouped[m.goal_id] = []
        grouped[m.goal_id].push(m)
      }
      setMilestones(grouped)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!text.trim()) return
    setSaving(true)
    const { data } = await supabase.from('daily_logs').insert({
      user_id: user.id,
      date: TODAY,
      description: text.trim(),
    }).select().single()
    if (data) {
      setText('')
      setLogs(prev => [data, ...prev])
    }
    setSaving(false)
    inputRef.current?.focus()
  }

  async function handleDelete(id) {
    await supabase.from('daily_logs').delete().eq('id', id)
    setLogs(prev => prev.filter(l => l.id !== id))
  }

  const todayLogs = logs.filter(l => l.date === TODAY)
  const pastLogs = logs.filter(l => l.date !== TODAY)
  const todayDone = todayLogs.length > 0

  return (
    <div style={{ maxWidth: '600px', margin: '0 auto', paddingTop: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

      {/* 今日の記録 */}
      <section style={{ background: todayDone ? '#f0fdf4' : '#eff6ff', border: `1px solid ${todayDone ? '#86efac' : '#bfdbfe'}`, borderRadius: '10px', padding: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.875rem' }}>
          <h2 style={{ fontSize: '1rem', fontWeight: '700', margin: 0 }}>{todayDone ? '✅ 今日の記録' : '📝 今日の記録'}</h2>
          <span style={{ fontSize: '0.75rem', color: '#6b7280' }}>{TODAY}</span>
        </div>
        <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '0.5rem' }}>
          <input
            ref={inputRef}
            type="text"
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder="今日やったことを一言で..."
            style={{ flex: 1, padding: '0.6rem 0.75rem', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '0.9375rem', background: '#fff' }}
          />
          <button
            type="submit"
            disabled={saving || !text.trim()}
            style={{ padding: '0.6rem 1rem', background: '#3b82f6', color: '#fff', border: 'none', borderRadius: '6px', cursor: saving || !text.trim() ? 'not-allowed' : 'pointer', fontWeight: '600', opacity: saving || !text.trim() ? 0.6 : 1, whiteSpace: 'nowrap' }}
          >
            記録
          </button>
        </form>
        {todayLogs.length > 0 && (
          <ul style={{ listStyle: 'none', padding: 0, marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {todayLogs.map(log => (
              <li key={log.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.9rem', color: '#374151' }}>
                <span>・{log.description}</span>
                <button onClick={() => handleDelete(log.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#9ca3af', fontSize: '1rem', padding: '0 0.25rem' }}>×</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 進捗グラフ */}
      <section style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: '10px', padding: '1.25rem' }}>
        <h2 style={{ fontSize: '1rem', fontWeight: '700', margin: '0 0 1rem' }}>📊 アクティビティ</h2>
        <ActivityChart logs={logs} />
      </section>

      <section style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: '10px', padding: '1.25rem' }}>
        <h2 style={{ fontSize: '1rem', fontWeight: '700', margin: '0 0 1rem' }}>🎯 目標進捗（理想 vs 実績）</h2>
        <GoalProgressList goals={goals} milestones={milestones} />
      </section>

      {/* 過去の記録 */}
      {pastLogs.length > 0 && (
        <section>
          <h2 style={{ fontSize: '0.9375rem', fontWeight: '600', color: '#6b7280', marginBottom: '0.75rem' }}>過去の記録</h2>
          <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {pastLogs.map(log => (
              <li key={log.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.625rem 0.875rem', background: '#fff', border: '1px solid #e5e7eb', borderRadius: '7px' }}>
                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.75rem', color: '#9ca3af', minWidth: '2.5rem' }}>{formatDate(log.date)}</span>
                  <span style={{ fontSize: '0.9rem', color: '#374151' }}>{log.description}</span>
                </div>
                <button onClick={() => handleDelete(log.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#d1d5db', fontSize: '1rem', padding: '0 0.25rem' }}>×</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
