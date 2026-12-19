export interface EventFlexInput {
  message: string;
  imgUrl?: string | null;
  altText?: string;
}

export function buildEventFlexBubble(
  input: Pick<EventFlexInput, 'message' | 'imgUrl'>,
): Record<string, unknown> {
  const messageText = input.message.trim() || '排程提醒';
  const bubble: Record<string, unknown> = {
    type: 'bubble',
    size: 'hecto',
    body: {
      type: 'box',
      layout: 'vertical',
      paddingAll: '20px',
      contents: [
        {
          type: 'box',
          layout: 'vertical',
          spacing: 'sm',
          contents: [
            {
              type: 'text',
              text: messageText,
              size: 'lg',
              color: '#000000',
              wrap: true,
            },
          ],
        },
      ],
    },
  };

  if (input.imgUrl && /^https?:\/\//i.test(input.imgUrl.trim())) {
    bubble['hero'] = {
      type: 'image',
      url: input.imgUrl.trim(),
      size: 'full',
      aspectRatio: '16:9',
      aspectMode: 'cover',
      gravity: 'top',
      margin: 'none',
    };
  }

  return bubble;
}

export function buildEventFlexMessage(input: EventFlexInput) {
  const bubble = buildEventFlexBubble(input);

  const clipboardText = JSON.stringify(bubble);
  (bubble['body'] as Record<string, unknown>)['action'] = {
    type: 'clipboard',
    clipboardText,
  };
  if (bubble['hero']) {
    (bubble['hero'] as Record<string, unknown>)['action'] = {
      type: 'clipboard',
      clipboardText,
    };
  }

  return [
    {
      type: 'flex',
      altText: input.altText ?? '熊本熊📢',
      contents: bubble,
    },
  ];
}
