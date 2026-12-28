const BASE = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000'

function describeError(data, status) {
  const detail = data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail
      .map((d) => `${(d.loc ?? []).slice(1).join('.') || 'input'}: ${d.msg}`)
      .join('; ')
  }
  return `Request failed (${status})`
}

async function request(path, options) {
  let res
  try {
    res = await fetch(`${BASE}${path}`, options)
  } catch {
    throw new Error('Cannot reach the server. Check that the backend is running.')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(describeError(data, res.status))
  return data
}

const post = (path, body) =>
  request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

export const getHealth = () => request('/health')
export const getModel = () => request('/model')
export const getPlan = (inputs) => post('/plan', inputs)
export const parseText = (text) => post('/parse', { text })
export const explainPlan = (inputs) => post('/explain', inputs)
export const checkDesign = (inputs, design) => post('/check', { inputs, design })
export const reviewDesign = (inputs, design) => post('/review', { inputs, design })
export const runStress = (inputs, levels) => post('/stress', { inputs, levels })
export const getPracticeQuestions = (inputs) => post('/practice/questions', { inputs })
export const gradeAnswer = (inputs, questionId, answer) =>
  post('/practice/grade', { inputs, question_id: questionId, answer })