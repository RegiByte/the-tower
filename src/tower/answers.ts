import { thrownWords } from '../shared/thrown.ts'
import { apiError, type ApiError } from '../shared/api.ts'
import { ConfigError } from '../shared/model.ts'
import { OutsideError } from '../inside.ts'

export type Answer = { t: string } | ApiError

export const OK = { t: 'ok' } as const

/** A thrown error as the API answers it: a config error as `config`, a file a link takes out of its folder as `refused`, anything else as `internal`. */
export const errorOf = (err: unknown): ApiError => apiError(err instanceof ConfigError ? 'config' : err instanceof OutsideError ? 'refused' : 'internal', thrownWords(err))
