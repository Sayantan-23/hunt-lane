// Message contracts between popup ⇄ content script ⇄ background.

export const EXTRACT = 'HUNTLANE_EXTRACT' as const
export const CONNECT = 'HUNTLANE_CONNECT' as const

export interface ExtractMessage {
  type: typeof EXTRACT
}
export interface ConnectMessage {
  type: typeof CONNECT
}

export type ConnectResponse = { ok: true } | { ok: false; error: string }

export const SCAN_FIELDS = 'HUNTLANE_SCAN_FIELDS' as const
export const INSERT_ANSWER = 'HUNTLANE_INSERT_ANSWER' as const

export interface ScanFieldsMessage {
  type: typeof SCAN_FIELDS
}
export interface InsertAnswerMessage {
  type: typeof INSERT_ANSWER
  fieldId: string
  text: string
}
