import { useState } from 'react'

function getMondayOf(date) {
  const d = new Date(date)
  const day = d.getDay()
  d.setDate(d.getDate() + (day === 0 ? -6 : 1 - day))
  d.setHours(0, 0, 0, 0)
  return d
}

function getWeeklyBuckets(logs, weekCount) {
  return Array.from({ length: weekCount }, (_, i) => {
    const monday = getMondayOf(new Date())
    monday.setDate(monday.getDate() - (weekCount - 1 - i) * 7)
    const sunday = new Date(monday)
    sunday.setDate(monday.getDate() + 6)
    sunday.setHours(23, 59, 59, 999)
    const count = logs.filter(l => { const d = new Date(l.date); return d >= monday && d <= sunday }).length
    return { label: `${monday.getMonth() + 1}/${monday.getDate()}`, count }
  })
}

function getMonthlyBuckets(logs, monthCount) {
  return Array.from({ length: monthCount }, (_, i) => {
    const now = new Date()
    const start = new Date(now.getFullYear(), now.getMonth() - (monthCount - 1 - i), 1)
    const end = new Date(now.getFullYear(), now.getMonth() - (monthCount - 1 - i) + 1, 0, 23, 59, 59)
    const count = logs.filter(l => { const d = new Date(l.date); return d >= start && d <= end }).length
    return { label: `${start.getMonth() + 1}月`, count }
  })
}

function calcStreak(logs) {
  if (logs.length === 0) return 0
  const dates = [...new Set(logs.map(l => l.date))].sort().reverse()
  const today = new Date().toISOString().split('T')[0]
  if (dates[0] !== today) return 0
  let streak = 1
  for (let i = 1; i < dates.length; i++) {
    const prev = new Date(dates[i - 1])
    prev.setDate(prev.getDate() - 1)
    if (prev.toISOString().split('T')[0] === dates[i]) streak++
    else break
  }
  return streak
}

function BarChart({ data }) {
  const BAR_W = 28, GAP = 10, H = 100
  const maxVal = Math.max(...data.map(d => d.count), 1)
  return (
    <svg width={data.length * (BAR_W + GAP)} height={H + 32} style={{ overflow: 'visible' }}>
      {data.map(({ label, count }, i) => {
        const barH = (count / maxVal) * H
        const x = i * (BAR_W + GAP)
        const y = H - barH
        return (
          <g key={i}>
            <rect x={x} y={count > 0 ? y : H - 2} width={BAR_W} height={count > 0 ? barH : 2} fill={count > 0 ? '#3b82f6' : '#e5e7eb'} rx={3} />
            {count > 0 && <text x={x + BAR_W / 2} y={y - 5} textAnchor="middle" fontSize={10} fill="#6b7280">{count}</text>}
            <text x={x + BAR_W / 2} y={H + 18} textAnchor="middle" fontSize={10} fill="#9ca3af">{label}</text>
          </g>
        )
      })}
    </svg>
  )
}

function GoalProgressRow({ goal, milestones }) {
  const start = new Date(goal.created_at)
  const end = new Date(goal.deadline)
  const now = new Date()
  const ideal = Math.min(100, Math.round((Math.max(0, now - start) / Math.max(1, end - start)) * 100))
  const ms = milestones ?? []
  const actual = ms.length > 0 ? Math.round((ms.filter(m => m.is_completed).length / ms.length) * 100) : null
  const ahead = actual !== null && actual >= ideal

  return (
    <div style={{ marginBottom: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.3rem' }}>
        <span style={{ fontSize: '0.875rem', fontWeight: '600' }}>{goal.title}</span>
        <span style={{ fontSize: '0.75rem' }}>
          {actual !== null
            ? <span style={{ color: ahead ? '#22c55e' : '#f97316', fontWeight: '600' }}>{ahead ? '▲' : '▼'} 実績{actual}% / 理想{ideal}%</span>
            : <span style={{ color: '#9ca3af' }}>マイルストーン未生成</span>}
        </span>
      </div>
      <div style={{ position: 'relative', height: '8px', background: '#e5e7eb', borderRadius: '9999px', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', inset: 0, width: `${ideal}%`, background: '#bfdbfe', borderRadius: '9999px' }} />
        {actual !== null && (
          <div style={{ position: 'absolute', inset: 0, width: `${actual}%`, background: ahead ? '#22c55e' : '#3b82f6', borderRadius: '9999px', transition: 'width 0.4s' }} />
        )}
      </div>
    </div>
  )
}

export function ActivityChart({ logs }) {
  const [view, setView] = useState('week')
  const data = view === 'week' ? getWeeklyBuckets(logs, 6) : getMonthlyBuckets(logs, 4)
  const total = data.reduce((s, d) => s + d.count, 0)
  const streak = calcStreak(logs)

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
        <div style={{ display: 'flex', gap: '1rem', fontSize: '0.8125rem', color: '#6b7280' }}>
          <span>期間合計 <strong style={{ color: '#374151' }}>{total}件</strong></span>
          <span>連続 <strong style={{ color: streak > 0 ? '#f97316' : '#374151' }}>{streak}日🔥</strong></span>
        </div>
        <div style={{ display: 'flex', border: '1px solid #e5e7eb', borderRadius: '6px', overflow: 'hidden' }}>
          {[['week', '週'], ['month', '月']].map(([v, label]) => (
            <button key={v} onClick={() => setView(v)} style={{ padding: '0.25rem 0.75rem', fontSize: '0.8125rem', background: view === v ? '#3b82f6' : '#fff', color: view === v ? '#fff' : '#6b7280', border: 'none', cursor: 'pointer' }}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div style={{ overflowX: 'auto', paddingBottom: '0.5rem' }}>
        <BarChart data={data} />
      </div>
    </div>
  )
}

export function GoalProgressList({ goals, milestones }) {
  if (goals.length === 0) return <p style={{ fontSize: '0.875rem', color: '#9ca3af' }}>目標を登録するとここに進捗が表示されます</p>
  return goals.map(g => <GoalProgressRow key={g.id} goal={g} milestones={milestones[g.id]} />)
}
