export async function generateMilestones(goal) {
  const res = await fetch('/api/generate-milestones', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ goal }),
  })
  if (!res.ok) {
    const err = await res.json()
    throw new Error(err.error ?? 'サーバーエラー')
  }
  return res.json()
}
