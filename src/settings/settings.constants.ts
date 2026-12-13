export const SETTING_KEYS = {
  LIFF_ID: 'liff.id',
  APP_DEFAULT_IMAGE_URL: 'app.default_image_url',
  APP_CLIPBOARD_BASE_URL: 'app.clipboard_base_url',
  APP_TIMEZONE: 'app.timezone',
  APP_DEFAULT_CHANNELS: 'app.default_channels',

  MEDIA_PROVIDER: 'media.provider',
  IMAGEKIT_PRIVATE_KEY: 'imagekit.private_key',
  IMAGEKIT_FOLDER: 'imagekit.folder',
  IMGBB_API_KEY: 'imgbb.api_key',
  LINK_PREVIEW_API_KEY: 'link_preview.api_key',

  N8N_INTERNAL_API_KEY: 'n8n.internal_api_key',
  N8N_TEST_WEBHOOK_URL: 'n8n.test_webhook_url',
  N8N_SCRAPE_DO_API_KEY: 'n8n.scrape_do_api_key',
  N8N_FARMING_LINE_BOT_TOKEN: 'n8n.farming_line_bot_token',

  LINE_BOT_CHANNEL_ACCESS_TOKEN: 'line_bot.channel_access_token',
  LINE_BOT_TARGET_USER_ID: 'line_bot.target_user_id',

  TELEGRAM_BOT_TOKEN: 'telegram.bot_token',
  TELEGRAM_CHAT_ID: 'telegram.chat_id',

  EMAIL_RESEND_API_KEY: 'email.resend_api_key',
  EMAIL_FROM: 'email.from',
  EMAIL_TO: 'email.to',
} as const;

export type SettingKey = (typeof SETTING_KEYS)[keyof typeof SETTING_KEYS];

export interface SettingDefinition {
  key: SettingKey;
  category: 'general' | 'integrations' | 'n8n' | 'line' | 'telegram' | 'email';
  label: string;
  description: string;
  isSecret: boolean;
  defaultPlain?: string;
}

export const SETTING_DEFINITIONS: SettingDefinition[] = [
  {
    key: SETTING_KEYS.LIFF_ID,
    category: 'general',
    label: 'LINE LIFF ID',
    description: '前端初始化 LINE LIFF 使用的 LIFF ID',
    isSecret: false,
    defaultPlain: '',
  },
  {
    key: SETTING_KEYS.APP_CLIPBOARD_BASE_URL,
    category: 'general',
    label: '剪貼簿頁面基底網址',
    description: '電子名片 clipboard 按鈕使用的前端網址',
    isSecret: false,
    defaultPlain: 'https://ez-notify.netlify.app',
  },
  {
    key: SETTING_KEYS.APP_DEFAULT_IMAGE_URL,
    category: 'general',
    label: '預設圖片網址',
    description: '未指定圖片時用於 Flex 卡片與預覽卡的預設圖片 HTTPS URL',
    isSecret: false,
    defaultPlain: 'https://i.ibb.co/placeholder-default.jpg',
  },
  {
    key: SETTING_KEYS.APP_TIMEZONE,
    category: 'general',
    label: '預設時區',
    description: '排程事件預設時區（IANA 名稱，例如 Asia/Taipei）',
    isSecret: false,
    defaultPlain: 'Asia/Taipei',
  },
  {
    key: SETTING_KEYS.APP_DEFAULT_CHANNELS,
    category: 'general',
    label: '預設推播通道',
    description: '逗號分隔的預設推播通道（可選：line, telegram, email）',
    isSecret: false,
    defaultPlain: 'line',
  },
  {
    key: SETTING_KEYS.MEDIA_PROVIDER,
    category: 'integrations',
    label: '圖片上傳圖床',
    description: '選擇圖片上傳使用的圖床服務（推薦 ImageKit，免信用卡且對台灣／LINE 外連穩定）',
    isSecret: false,
    defaultPlain: 'imagekit',
  },
  {
    key: SETTING_KEYS.IMAGEKIT_PRIVATE_KEY,
    category: 'integrations',
    label: 'ImageKit Private Key',
    description: 'ImageKit 後台 Developer Options 的 Private Key（private_...），用於後端代理上傳圖片',
    isSecret: true,
  },
  {
    key: SETTING_KEYS.IMAGEKIT_FOLDER,
    category: 'integrations',
    label: 'ImageKit 儲存資料夾',
    description: '圖片上傳至 ImageKit Media Library 的資料夾路徑（例如 /ez-notify）',
    isSecret: false,
    defaultPlain: '/ez-notify',
  },
  {
    key: SETTING_KEYS.IMGBB_API_KEY,
    category: 'integrations',
    label: 'ImgBB API Key（備用圖床）',
    description: '當圖床切換為 ImgBB 時所使用的 API Key',
    isSecret: true,
  },
  {
    key: SETTING_KEYS.LINK_PREVIEW_API_KEY,
    category: 'integrations',
    label: 'LinkPreview API Key',
    description: '網址預覽卡呼叫 api.linkpreview.net 使用的金鑰',
    isSecret: true,
  },
  {
    key: SETTING_KEYS.N8N_INTERNAL_API_KEY,
    category: 'n8n',
    label: 'n8n 內網驗證金鑰 (X-Internal-Api-Key)',
    description: 'n8n 呼叫 /api/v1/scheduler/* 時必須攜帶的 Header 金鑰',
    isSecret: true,
  },
  {
    key: SETTING_KEYS.N8N_TEST_WEBHOOK_URL,
    category: 'n8n',
    label: 'n8n 測試推播 Webhook URL',
    description: '設定頁點擊測試推播時呼叫的 n8n Webhook（建議填 k8s 內網 http://n8n.n8n.svc.cluster.local:5678/webhook/ez-notify-test）',
    isSecret: false,
    defaultPlain: 'http://n8n.n8n.svc.cluster.local:5678/webhook/ez-notify-test',
  },
  {
    key: SETTING_KEYS.N8N_SCRAPE_DO_API_KEY,
    category: 'n8n',
    label: 'Scrape.do API Key',
    description: '供 n8n 流程透過 k8s 內網（GET /api/v1/scheduler/n8n-config）動態讀取的 Scrape.do API Token',
    isSecret: true,
  },
  {
    key: SETTING_KEYS.N8N_FARMING_LINE_BOT_TOKEN,
    category: 'n8n',
    label: '農藥 Bot LINE Channel Access Token',
    description: '供 n8n「農藥管理人員訓練課程通知」透過 k8s 內網動態讀取的 LINE Messaging API Token（未填時會退回使用 n8n 靜態 Credential）',
    isSecret: true,
  },
  {
    key: SETTING_KEYS.LINE_BOT_CHANNEL_ACCESS_TOKEN,
    category: 'line',
    label: 'LINE Messaging API Channel Access Token',
    description: 'n8n 透過 LINE Messaging API 推播 Flex 訊息時使用的長期 Token',
    isSecret: true,
  },
  {
    key: SETTING_KEYS.LINE_BOT_TARGET_USER_ID,
    category: 'line',
    label: 'LINE 預設推播目標 User ID',
    description: '接收推播的 LINE User ID（預設為本人帳號）',
    isSecret: false,
    defaultPlain: '',
  },
  {
    key: SETTING_KEYS.TELEGRAM_BOT_TOKEN,
    category: 'telegram',
    label: 'Telegram Bot Token',
    description: 'n8n 發送 Telegram 通知所使用的 Bot Token',
    isSecret: true,
  },
  {
    key: SETTING_KEYS.TELEGRAM_CHAT_ID,
    category: 'telegram',
    label: 'Telegram Chat ID',
    description: '接收 Telegram 通知的聊天室 / 個人 Chat ID',
    isSecret: false,
    defaultPlain: '',
  },
  {
    key: SETTING_KEYS.EMAIL_RESEND_API_KEY,
    category: 'email',
    label: 'Resend API Key',
    description: 'n8n 呼叫 Resend HTTP API (api.resend.com) 寄送通知信所使用的 API Key（re_...）',
    isSecret: true,
  },
  {
    key: SETTING_KEYS.EMAIL_FROM,
    category: 'email',
    label: '寄件人 Email (From)',
    description: '需為 Resend 已驗證網域（例如 EZ-Notify <noreply@lifeops.cc>；測試可用 onboarding@resend.dev）',
    isSecret: false,
    defaultPlain: '',
  },
  {
    key: SETTING_KEYS.EMAIL_TO,
    category: 'email',
    label: '收件人 Email (To)',
    description: '接收通知的 Email 地址（多個收件人請以逗號分隔）',
    isSecret: false,
    defaultPlain: '',
  },
];

export const SETTING_DEFINITION_MAP = new Map(
  SETTING_DEFINITIONS.map((def) => [def.key, def]),
);
