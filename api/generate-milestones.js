export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const { goal } = req.body
  if (!goal) return res.status(400).json({ error: 'goal is required' })

  const today = new Date().toISOString().split('T')[0]
  const weeks = Math.max(1, Math.ceil((new Date(goal.deadline) - new Date()) / (1000 * 60 * 60 * 24 * 7)))

  const prompt = `目標: ${goal.title}
カテゴリ: ${goal.category}
今日の日付: ${today}
期限: ${goal.deadline}
残り期間: ${weeks}週間
この目標を達成するための週単位の具体的な学習タスクをJSON配列で生成してください。
タスクは実行可能な内容にしてください。
レスポンスはJSONのみ、説明文なしで返してください:
[{"week":1,"task":"..."},{"week":2,"task":"..."},...]`

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    }),
  })

  if (!response.ok) {
    const err = await response.json()
    return res.status(500).json({ error: err.error?.message ?? 'Claude API エラー' })
  }

  const data = await response.json()
  const text = data.content[0].text.trim()
  const jsonStr = text.startsWith('[') ? text : text.match(/\[[\s\S]*\]/)?.[0]
  if (!jsonStr) return res.status(500).json({ error: 'AIの応答をパースできませんでした' })

  res.status(200).json(JSON.parse(jsonStr))
}
