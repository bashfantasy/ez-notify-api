export const SETTING_KEYS = {
  LIFF_ID: 'liff.id',
  APP_DEFAULT_IMAGE_URL: 'app.default_image_url',
  APP_CLIPBOARD_BASE_URL: 'app.clipboard_base_url',
  APP_TIMEZONE: 'app.timezone',
  APP_DEFAULT_CHANNELS: 'app.default_channels',

  IMGBB_API_KEY: 'imgbb.api_key',
  LINK_PREVIEW_API_KEY: 'link_preview.api_key',

  N8N_INTERNAL_API_KEY: 'n8n.internal_api_key',
  N8N_TEST_WEBHOOK_URL: 'n8n.test_webhook_url',

  LINE_BOT_CHANNEL_ACCESS_TOKEN: 'line_bot.channel_access_token',
  LINE_BOT_TARGET_USER_ID: 'line_bot.target_user_id',

  TELEGRAM_BOT_TOKEN: 'telegram.bot_token',
  TELEGRAM_CHAT_ID: 'telegram.chat_id',

  EMAIL_SMTP_HOST: 'email.smtp_host',
  EMAIL_SMTP_PORT: 'email.smtp_port',
  EMAIL_SMTP_USER: 'email.smtp_user',
  EMAIL_SMTP_PASS: 'email.smtp_pass',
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
    key: SETTING_KEYS.IMGBB_API_KEY,
    category: 'integrations',
    label: 'ImgBB API Key',
    description: '後端代理圖片上傳至 ImgBB 圖床所使用的金鑰',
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
    key: SETTING_KEYS.EMAIL_SMTP_HOST,
    category: 'email',
    label: 'Email SMTP 主機',
    description: 'n8n 寄送 Email 通知所使用的 SMTP Host',
    isSecret: false,
    defaultPlain: '',
  },
  {
    key: SETTING_KEYS.EMAIL_SMTP_PORT,
    category: 'email',
    label: 'Email SMTP Port',
    description: 'SMTP 連接埠（例如 587 或 465）',
    isSecret: false,
    defaultPlain: '587',
  },
  {
    key: SETTING_KEYS.EMAIL_SMTP_USER,
    category: 'email',
    label: 'Email SMTP 帳號',
    description: 'SMTP 登入帳號',
    isSecret: false,
    defaultPlain: '',
  },
  {
    key: SETTING_KEYS.EMAIL_SMTP_PASS,
    category: 'email',
    label: 'Email SMTP 密碼 / App Password',
    description: 'SMTP 登入密碼或應用程式密碼',
    isSecret: true,
  },
  {
    key: SETTING_KEYS.EMAIL_FROM,
    category: 'email',
    label: '寄件人 Email',
    description: '通知信件顯示的 From 地址',
    isSecret: false,
    defaultPlain: '',
  },
  {
    key: SETTING_KEYS.EMAIL_TO,
    category: 'email',
    label: '收件人 Email',
    description: '接收通知的 Email 地址',
    isSecret: false,
    defaultPlain: '',
  },
];

export const SETTING_DEFINITION_MAP = new Map(
  SETTING_DEFINITIONS.map((def) => [def.key, def]),
);
