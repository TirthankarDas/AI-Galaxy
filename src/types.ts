export interface Attachment {
  inlineData: {
    data: string; // base64
    mimeType: string;
  };
  file?: File; // client side preview
  stripped?: boolean;
  videoOperation?: string;
}

export interface Message {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  type?: "text" | "image";
  prompt?: string; // Original prompt if image
  timestamp: number;
  attachments?: Attachment[];
  feedback?: "up" | "down" | null;
}

export interface Conversation {
  id: string;
  userId: string;
  title: string;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
}

export interface UserSettings {
  theme: "light" | "dark";
  systemPrompt: string;
  imageProvider: string;
}
