import type { Result } from '@services'

export function unwrap<T>(res: Result<T>): T {
  if (!res.ok) throw new Error(res.issues.map((i) => i.message).join('; '))
  return res.data
}
