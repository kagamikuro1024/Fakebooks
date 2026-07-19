import axios from 'axios';
import { env } from '../../config/env';

export interface PancakeMessageAttachment {
  id?: string;
  type?: string;
  url?: string;
  preview_url?: string;
}

export interface PancakeInboundMessage {
  id: string;
  conversation_id: string;
  page_id: string;
  message: string;
  original_message?: string;
  type: 'INBOX' | 'COMMENT' | string;
  inserted_at: string;
  from: {
    id: string;
    name: string;
    page_customer_id?: string;
    email?: string | null;
    uid?: string | null;
    admin_id?: string | null;
    admin_name?: string | null;
    ai_generated?: boolean;
    is_automated?: boolean;
  };
  attachments?: PancakeMessageAttachment[];
  has_phone?: boolean;
  phone_info?: any[];
}

export interface PancakeConversation {
  id: string;
  type: 'INBOX' | 'COMMENT' | string;
  from: {
    id: string;
    name: string;
    page_customer_id?: string;
  };
  snippet?: string;
  updated_at?: string;
  tags?: Array<PancakeTag | null>;
}

export interface PancakeTag {
  id: string | number;
  text?: string;
  name?: string;
  color?: string;
}

const ACCOUNT_BASE = 'https://pages.fm/api/v1';
const PUBLIC_BASE = 'https://pages.fm/api/public_api/v1';
const PUBLIC_BASE_V2 = 'https://pages.fm/api/public_api/v2';

function getPageAccessToken(): string {
  return env.PANCAKE_PAGE_ACCESS_TOKEN;
}

export async function generatePageAccessToken(pageId: string, accessToken: string): Promise<string> {
  const url = `${ACCOUNT_BASE}/pages/${pageId}/generate_page_access_token?access_token=${encodeURIComponent(accessToken)}`;
  const response = await axios.post(url, undefined, { timeout: 20000 });
  if (!response.data?.page_access_token) {
    throw new Error(response.data?.message || 'Không tạo được page_access_token');
  }
  return response.data.page_access_token;
}

export async function listConversations(
  pageId: string,
  pageAccessToken: string,
  options?: { unread_first?: boolean; type?: string; order_by?: 'inserted_at' | 'updated_at' }
): Promise<PancakeConversation[]> {
  const params = new URLSearchParams();
  params.append('page_access_token', pageAccessToken);
  if (options?.unread_first !== undefined) params.append('unread_first', String(options.unread_first));
  if (options?.type) params.append('type', options.type);
  if (options?.order_by) params.append('order_by', options.order_by);
  const url = `${PUBLIC_BASE_V2}/pages/${pageId}/conversations?${params.toString()}`;
  const response = await axios.get(url, { timeout: 20000 });
  return response.data?.conversations ?? response.data?.data ?? response.data ?? [];
}

export async function fetchMessages(pageId: string, conversationId: string, pageAccessToken: string): Promise<any[]> {
  const url = `${PUBLIC_BASE}/pages/${pageId}/conversations/${conversationId}/messages?page_access_token=${encodeURIComponent(pageAccessToken)}`;
  const response = await axios.get(url, { timeout: 20000 });
  return response.data?.messages ?? response.data?.data ?? response.data ?? [];
}

export async function listTags(pageId: string, pageAccessToken: string): Promise<PancakeTag[]> {
  const url = `${PUBLIC_BASE}/pages/${pageId}/tags?page_access_token=${encodeURIComponent(pageAccessToken)}`;
  const response = await axios.get(url, { timeout: 20000 });
  const data = response.data?.tags ?? response.data?.data ?? response.data ?? [];
  return Array.isArray(data) ? data : [];
}

export async function updateConversationTag(
  pageId: string,
  conversationId: string,
  pageAccessToken: string,
  tagId: string | number,
  action: 'add' | 'remove' = 'add'
): Promise<any> {
  const url = `${PUBLIC_BASE}/pages/${pageId}/conversations/${conversationId}/tags?page_access_token=${encodeURIComponent(pageAccessToken)}`;
  const response = await axios.post(
    url,
    { action, tag_id: String(tagId) },
    { headers: { 'Content-Type': 'application/json' }, timeout: 20000 }
  );
  if (response.data?.success === false) {
    throw new Error(response.data?.message || `Pancake could not ${action} tag ${tagId}`);
  }
  return response.data;
}

export async function addCustomerNote(
  pageId: string,
  pageCustomerId: string,
  pageAccessToken: string,
  message: string
): Promise<any> {
  const url = `${PUBLIC_BASE}/pages/${pageId}/page_customers/${pageCustomerId}/notes?page_access_token=${encodeURIComponent(pageAccessToken)}`;
  const response = await axios.post(url, { message }, {
    headers: { 'Content-Type': 'application/json' },
    timeout: 20000,
  });
  return response.data;
}

export interface SendMessageOptions {
  action: 'reply_inbox' | 'private_reply' | 'reply_comment' | string;
  message?: string;
  content_ids?: string[];
  image_url?: string;
}

export async function sendMessage(pageId: string, conversationId: string, pageAccessToken: string, options: SendMessageOptions): Promise<any> {
  const url = `${PUBLIC_BASE}/pages/${pageId}/conversations/${conversationId}/messages?page_access_token=${encodeURIComponent(pageAccessToken)}`;
  const response = await axios.post(url, options, {
    headers: { 'Content-Type': 'application/json' },
    timeout: 20000,
  });
  return response.data;
}

export async function replyInbox(pageId: string, conversationId: string, message: string, pageAccessToken?: string): Promise<any> {
  const token = pageAccessToken || getPageAccessToken();
  if (!token) throw new Error('Thiếu PANCAKE_PAGE_ACCESS_TOKEN');
  return sendMessage(pageId, conversationId, token, { action: 'reply_inbox', message });
}

export async function replyInboxImage(pageId: string, conversationId: string, imageUrl: string, pageAccessToken: string): Promise<any> {
  const source = new URL(imageUrl);
  if (!['http:', 'https:'].includes(source.protocol)) throw new Error('URL ảnh sản phẩm không hợp lệ');
  const image = await axios.get(imageUrl, {
    responseType: 'arraybuffer',
    timeout: 30000,
    maxContentLength: 15 * 1024 * 1024,
    headers: { Accept: 'image/*' },
  });
  const form = new FormData();
  form.append('file', new Blob([image.data as any], {
    type: String(image.headers['content-type'] || 'image/jpeg'),
  }), source.pathname.split('/').pop() || 'product-image');
  const upload = await axios.post(
    `${PUBLIC_BASE}/pages/${pageId}/upload_contents?page_access_token=${encodeURIComponent(pageAccessToken)}`,
    form,
    { timeout: 30000 }
  );
  const contentId = String(upload.data?.id || '');
  if (!contentId) throw new Error('Pancake không trả về content_id cho ảnh sản phẩm');
  return sendMessage(pageId, conversationId, pageAccessToken, { action: 'reply_inbox', content_ids: [contentId] });
}

export async function getAvatarUrl(pageId: string, psid: string): Promise<string> {
  return `${ACCOUNT_BASE}/pages/${pageId}/avatar/${psid}`;
}
