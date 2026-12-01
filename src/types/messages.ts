export interface PingMessage {
  type: 'PING'
}

export interface PingResponse {
  ok: true
}

export type ExtensionMessage = PingMessage
