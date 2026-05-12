export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const { requirements, goals } = req.body
  if (!requirements) return res.status(400).json({ error: 'requirements is required' })

  const goalList = (goals ?? []).map(g => `- ${g.title}（${g.category}）`).join('\n')

  const prompt = `あなたはITエンジニアのキャリアアドバイザーです。
以下の案件要件と現在の学習目標を分析して、ギャップと優先度をJSON形式で返してください。

## 案件要件
${requirements}

## 現在の学習目標
${goalList || '（未登録）'}

## 出力形式（JSONのみ、説明文なし）
{"summary":"案件の概要","requiredSkills":["スキル1"],"matchedSkills":["合致スキル1"],"gapSkills":["不足スキル1"],"priority":"high","priorityReason":"理由","recommendation":"アクションプラン"}`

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
  const jsonStr = text.startsWith('{') ? text : text.match(/\{[\s\S]*\}/)?.[0]
  if (!jsonStr) return res.status(500).json({ error: 'AIの応答をパースできませんでした' })

  res.status(200).json(JSON.parse(jsonStr))
}
