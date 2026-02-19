// Channel abstraction - follows OpenClaw ChannelPlugin pattern
export interface ChannelPlugin {
  readonly id: string;
  readonly displayName: string;

  start(): Promise<void>;
  stop(): Promise<void>;
  isRunning(): boolean;

  // Send a message to a peer
  sendMessage(peerId: string, text: string, options?: SendOptions): Promise<void>;
}

export interface SendOptions {
  parseMode?: 'text' | 'markdown' | 'html';
  replyToMessageId?: string | number;
  mediaUrl?: string;
  mediaType?: 'photo' | 'document' | 'audio' | 'video';
}

export interface InboundMessage {
  channelId: string;
  peerId: string;
  peerName?: string;
  chatType: 'direct' | 'group' | 'channel';
  text: string;
  messageId: string | number;
  threadId?: string;
  attachments?: Array<{ type: string; url?: string; fileId?: string; name?: string }>;
  raw?: unknown;
}

export interface ChannelStatus {
  id: string;
  displayName: string;
  running: boolean;
  error?: string;
}
