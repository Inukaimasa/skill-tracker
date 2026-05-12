import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { generateMilestones } from '../lib/claude'
import { buildMilestoneEvent, createCalendarEvent } from '../lib/calendar'

const CATEGORIES = ['AWS', 'プログラミング', '案件獲得', '資格', 'その他']

function daysUntil(deadline) {
  const diff = new Date(deadline) - new Date(new Date().toDateString())
  return Math.ceil(diff / (1000 * 60 * 60 * 24))
}

function DeadlineBadge({ deadline }) {
  const days = daysUntil(deadline)
  const color = days < 0 ? '#ef4444' : days <= 14 ? '#f97316' : '#22c55e'
  const label = days < 0 ? `${Math.abs(days)}日超過` : days === 0 ? '今日' : `あと${days}日`
  return (
    <span style={{ fontSize: '0.75rem', fontWeight: '600', color, background: `${color}18`, padding: '0.2rem 0.5rem', borderRadius: '9999px' }}>
      {label}
    </span>
  )
}

function MilestoneList({ goal, milestones, onToggle, onDelete, onCalendarSync, syncing }) {
  if (milestones.length === 0) return null
  const done = milestones.filter(m => m.is_completed).length
  const pct = Math.round((done / milestones.length) * 100)
  const unsynced = milestones.filter(m => !m.calendar_event_id).length
  const allSynced = unsynced === 0

  return (
    <div style={{ marginTop: '0.875rem', paddingTop: '0.875rem', borderTop: '1px solid #f3f4f6' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
        <span style={{ fontSize: '0.75rem', fontWeight: '600', color: '#6b7280' }}>週次マイルストーン</span>
        <span style={{ fontSize: '0.75rem', color: '#6b7280' }}>{done}/{milestones.length} 完了（{pct}%）</span>
      </div>
      <div style={{ height: '4px', background: '#e5e7eb', borderRadius: '9999px', marginBottom: '0.75rem', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: '#3b82f6', borderRadius: '9999px', transition: 'width 0.3s' }} />
      </div>
      <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
        {milestones.map(m => (
          <li key={m.id} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
            <input
              type="checkbox"
              checked={m.is_completed}
              onChange={() => onToggle(m.id, m.is_completed)}
              style={{ marginTop: '0.2rem', cursor: 'pointer', flexShrink: 0 }}
            />
            <span style={{ fontSize: '0.875rem', color: m.is_completed ? '#9ca3af' : '#374151', textDecoration: m.is_completed ? 'line-through' : 'none', flex: 1 }}>
              <span style={{ fontWeight: '600', color: m.is_completed ? '#9ca3af' : '#3b82f6' }}>第{m.week}週</span>　{m.task}
            </span>
            {m.calendar_event_id && (
              <span title="カレンダー登録済" style={{ fontSize: '0.75rem' }}>📅</span>
            )}
          </li>
        ))}
      </ul>

      {/* カレンダー同期 & 再生成 */}
      <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.625rem', alignItems: 'center' }}>
        <button
          onClick={() => onCalendarSync(goal, milestones)}
          disabled={syncing || allSynced}
          style={{
            padding: '0.35rem 0.75rem',
            fontSize: '0.8125rem',
            fontWeight: '500',
            background: allSynced ? '#f0fdf4' : syncing ? '#e5e7eb' : '#fff',
            color: allSynced ? '#16a34a' : syncing ? '#9ca3af' : '#374151',
            border: `1px solid ${allSynced ? '#86efac' : '#d1d5db'}`,
            borderRadius: '6px',
            cursor: syncing || allSynced ? 'default' : 'pointer',
          }}
        >
          {allSynced ? '✅ カレンダー登録済' : syncing ? '登録中...' : `📅 カレンダーへ登録 (${unsynced}件)`}
        </button>
        <button
          onClick={() => onDelete(goal.id)}
          style={{ fontSize: '0.75rem', color: '#9ca3af', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
        >
          削除して再生成
        </button>
      </div>
    </div>
  )
}

export default function Goals() {
  const { user, providerToken, connectCalendar } = useAuth()
  const [goals, setGoals] = useState([])
  const [milestones, setMilestones] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [generatingFor, setGeneratingFor] = useState(null)
  const [syncingFor, setSyncingFor] = useState(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ title: '', deadline: '', category: 'AWS' })

  useEffect(() => { fetchGoals() }, [])

  async function fetchGoals() {
    setLoading(true)
    const { data: goalsData, error: goalsErr } = await supabase
      .from('goals')
      .select('*')
      .order('deadline', { ascending: true })

    if (goalsErr) { setError(goalsErr.message); setLoading(false); return }
    setGoals(goalsData)

    if (goalsData.length > 0) {
      const { data: msData } = await supabase
        .from('milestones')
        .select('*')
        .in('goal_id', goalsData.map(g => g.id))
        .order('week', { ascending: true })

      const grouped = {}
      for (const m of (msData ?? [])) {
        if (!grouped[m.goal_id]) grouped[m.goal_id] = []
        grouped[m.goal_id].push(m)
      }
      setMilestones(grouped)
    }
    setLoading(false)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.title.trim() || !form.deadline) { setError('目標名と期限は必須です'); return }
    setSaving(true)
    setError('')
    const { error } = await supabase.from('goals').insert({
      user_id: user.id,
      title: form.title.trim(),
      deadline: form.deadline,
      category: form.category,
    })
    if (error) setError(error.message)
    else { setForm({ title: '', deadline: '', category: 'AWS' }); await fetchGoals() }
    setSaving(false)
  }

  async function handleDeleteGoal(id) {
    const { error } = await supabase.from('goals').delete().eq('id', id)
    if (error) setError(error.message)
    else {
      setGoals(prev => prev.filter(g => g.id !== id))
      setMilestones(prev => { const next = { ...prev }; delete next[id]; return next })
    }
  }

  async function handleGenerate(goal) {
    setGeneratingFor(goal.id)
    setError('')
    try {
      const items = await generateMilestones(goal)
      const rows = items.map(({ week, task }) => ({ goal_id: goal.id, week, task, is_completed: false }))
      const { data, error } = await supabase.from('milestones').insert(rows).select()
      if (error) throw new Error(error.message)
      setMilestones(prev => ({ ...prev, [goal.id]: data.sort((a, b) => a.week - b.week) }))
    } catch (e) {
      setError(e.message)
    }
    setGeneratingFor(null)
  }

  async function handleToggle(id, current) {
    const { error } = await supabase.from('milestones').update({ is_completed: !current }).eq('id', id)
    if (error) { setError(error.message); return }
    setMilestones(prev => {
      const next = { ...prev }
      for (const gid of Object.keys(next)) {
        next[gid] = next[gid].map(m => m.id === id ? { ...m, is_completed: !current } : m)
      }
      return next
    })
  }

  async function handleDeleteMilestones(goalId) {
    const { error } = await supabase.from('milestones').delete().eq('goal_id', goalId)
    if (error) { setError(error.message); return }
    setMilestones(prev => ({ ...prev, [goalId]: [] }))
  }

  async function handleCalendarSync(goal, ms) {
    if (!providerToken) { connectCalendar(); return }

    const unsynced = ms.filter(m => !m.calendar_event_id)
    if (unsynced.length === 0) return

    setSyncingFor(goal.id)
    setError('')
    try {
      const updated = [...ms]
      for (const m of unsynced) {
        const event = buildMilestoneEvent(goal, m)
        const created = await createCalendarEvent(providerToken, event)
        await supabase.from('milestones').update({ calendar_event_id: created.id }).eq('id', m.id)
        const idx = updated.findIndex(x => x.id === m.id)
        updated[idx] = { ...updated[idx], calendar_event_id: created.id }
      }
      setMilestones(prev => ({ ...prev, [goal.id]: updated }))
    } catch (e) {
      if (e.message === 'CALENDAR_AUTH_ERROR') {
        setError('Googleカレンダーの権限がありません。再度連携してください。')
        connectCalendar()
      } else {
        setError(e.message)
      }
    }
    setSyncingFor(null)
  }

  return (
    <div style={{ maxWidth: '640px', margin: '0 auto', paddingTop: '1.5rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 'bold', margin: 0 }}>目標管理</h1>
        {!providerToken && (
          <button
            onClick={connectCalendar}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.4rem 0.875rem', fontSize: '0.8125rem', background: '#fff', border: '1px solid #d1d5db', borderRadius: '6px', cursor: 'pointer', color: '#374151' }}
          >
            📅 Googleカレンダーと連携
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '1.25rem', marginBottom: '2rem' }}>
        <h2 style={{ fontSize: '1rem', fontWeight: '600', marginBottom: '1rem' }}>新しい目標を登録</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div>
            <label style={labelStyle}>目標名</label>
            <input type="text" placeholder="例：SAA合格" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} style={inputStyle} />
          </div>
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>期限</label>
              <input type="date" value={form.deadline} onChange={e => setForm(f => ({ ...f, deadline: e.target.value }))} style={inputStyle} />
            </div>
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>カテゴリ</label>
              <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} style={inputStyle}>
                {CATEGORIES.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
          </div>
          {error && <p style={{ color: '#ef4444', fontSize: '0.875rem' }}>{error}</p>}
          <button type="submit" disabled={saving} style={primaryBtn(saving)}>
            {saving ? '登録中...' : '登録する'}
          </button>
        </div>
      </form>

      {loading ? (
        <p style={{ color: '#6b7280' }}>読み込み中...</p>
      ) : goals.length === 0 ? (
        <p style={{ color: '#6b7280' }}>まだ目標が登録されていません</p>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {goals.map(goal => {
            const ms = milestones[goal.id] ?? []
            const isGenerating = generatingFor === goal.id
            return (
              <li key={goal.id} style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <span style={{ fontWeight: '600' }}>{goal.title}</span>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.75rem', color: '#6b7280', background: '#f3f4f6', padding: '0.15rem 0.5rem', borderRadius: '4px' }}>{goal.category}</span>
                      <DeadlineBadge deadline={goal.deadline} />
                      <span style={{ fontSize: '0.75rem', color: '#9ca3af' }}>{goal.deadline}</span>
                    </div>
                  </div>
                  <button onClick={() => handleDeleteGoal(goal.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#9ca3af', fontSize: '1.25rem', lineHeight: 1, padding: '0 0.25rem' }} title="削除">×</button>
                </div>

                {ms.length > 0 ? (
                  <MilestoneList
                    goal={goal}
                    milestones={ms}
                    onToggle={handleToggle}
                    onDelete={handleDeleteMilestones}
                    onCalendarSync={handleCalendarSync}
                    syncing={syncingFor === goal.id}
                  />
                ) : (
                  <button
                    onClick={() => handleGenerate(goal)}
                    disabled={isGenerating}
                    style={{ marginTop: '0.75rem', padding: '0.4rem 0.875rem', background: isGenerating ? '#e5e7eb' : '#f0f9ff', color: isGenerating ? '#9ca3af' : '#0369a1', border: `1px solid ${isGenerating ? '#d1d5db' : '#bae6fd'}`, borderRadius: '6px', cursor: isGenerating ? 'not-allowed' : 'pointer', fontSize: '0.875rem', fontWeight: '500' }}
                  >
                    {isGenerating ? '✨ AIが生成中...' : '✨ AIでマイルストーンを生成'}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

const labelStyle = { display: 'block', fontSize: '0.8125rem', fontWeight: '500', color: '#374151', marginBottom: '0.3rem' }
const inputStyle = { width: '100%', padding: '0.5rem 0.75rem', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '0.9375rem', boxSizing: 'border-box', background: '#fff' }
const primaryBtn = (disabled) => ({ padding: '0.6rem 1.25rem', background: '#3b82f6', color: '#fff', border: 'none', borderRadius: '6px', cursor: disabled ? 'not-allowed' : 'pointer', fontWeight: '600', opacity: disabled ? 0.7 : 1 })
