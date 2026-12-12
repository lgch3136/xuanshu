const AI_ERROR_MESSAGES: Record<string, string> = {
  'local-not-enabled': '本地核对未开启，请刷新模型列表后重新选择。',
  'codex-access-required': '这台设备还没有 GPT 使用权限。请在 Mac 上点“玄枢开关”→“复制手机地址”，再用这台设备打开该地址一次。',
  'provider-busy': '上一条智能解读仍在整理中，请稍后再试。',
  'rate-limited': '提问有些频繁，请稍等片刻再试。',
  'same-origin-required': '当前页面不是由玄枢服务直接打开，请从玄枢首页重新进入。',
  'request-too-large': '本次问题内容过长，请缩短后再试。',
  'model-unavailable': '此模型暂不可用，请刷新模型列表后重新选择。',
  'reasoning-unavailable': '这个型号不支持所选思考强度，请重新选择。',
  'model-catalog-unavailable': '暂时无法读取本机 GPT 模型，请刷新模型列表或切换 DeepSeek。',
  'codex-login-required': '本机 ChatGPT 登录已失效，请先在 Codex 重新登录，再回来重试。',
  'provider-timeout': '模型本次等待超时，尚未生成完整解读。可以重试或降低思考强度。',
  'provider-error': '模型本次调用失败，未生成解读。请重试或选择其他模型。',
  'provider-not-configured': '所选模型服务尚未配置，请选择其他模型。',
};

export function getAiResponseErrorMessage(response: Response, fallback: string) {
  const code = response.headers.get('X-AI-Error') ?? '';
  return AI_ERROR_MESSAGES[code] ?? fallback;
}
