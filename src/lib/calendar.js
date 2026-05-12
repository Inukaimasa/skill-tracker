export function buildMilestoneEvent(goal, milestone) {
  const start = new Date(goal.created_at)
  start.setDate(start.getDate() + (milestone.week - 1) * 7)
  const end = new Date(start)
  end.setDate(start.getDate() + 7) // Google Calendar の end は exclusive

  return {
    summary: `[${goal.title}] 第${milestone.week}週: ${milestone.task}`,
    description: `目標: ${goal.title}\nカテゴリ: ${goal.category}`,
    start: { date: start.toISOString().split('T')[0] },
    end:   { date: end.toISOString().split('T')[0] },
    colorId: '7',
  }
}

export async function createCalendarEvent(providerToken, event) {
  const res = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${providerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(event),
    }
  )
  if (!res.ok) {
    const err = await res.json()
    const msg = err.error?.message ?? 'Google Calendar API error'
    // 権限不足の場合は専用メッセージ
    if (res.status === 401 || res.status === 403) {
      throw new Error('CALENDAR_AUTH_ERROR')
    }
    throw new Error(msg)
  }
  return res.json()
}
