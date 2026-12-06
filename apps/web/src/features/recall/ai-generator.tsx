import { useEffect, useState, type FormEvent } from 'react';
import {
  ApiRequestError,
  getRecallAiConfig,
  generateRecallAiDrafts,
  type RecallAiConfigResponse,
  type RecallAiSettings,
} from '../auth/auth-api';
import { loadRecallAiSettings, saveRecallAiSettings } from './ai-settings';
import {
  MAX_RECALL_SOURCE_LENGTH,
  MIN_RECALL_SOURCE_LENGTH,
  type RecallAiDraft,
} from './model';

interface RecallAiGeneratorProps {
  expectedGithubId: string;
  disabled: boolean;
  onAddSelected: (drafts: RecallAiDraft[]) => boolean;
}

export function RecallAiGenerator({
  expectedGithubId,
  disabled,
  onAddSelected,
}: RecallAiGeneratorProps) {
  const [sourceText, setSourceText] = useState('');
  const [drafts, setDrafts] = useState<RecallAiDraft[]>([]);
  const [selected, setSelected] = useState<boolean[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState('');
  const [sourceInputInvalid, setSourceInputInvalid] = useState(false);
  const [status, setStatus] = useState('');
  const [config, setConfig] = useState<RecallAiConfigResponse | null>(null);
  const [settings, setSettings] = useState<RecallAiSettings>({
    model: '@cf/zai-org/glm-4.7-flash',
    temperature: 0.2,
    outputTokens: 900,
  });
  const [configNotice, setConfigNotice] = useState('');

  const selectedCount = selected.filter(Boolean).length;
  const canSubmit = sourceText.trim().length >= MIN_RECALL_SOURCE_LENGTH;

  useEffect(() => {
    let cancelled = false;
    setConfigNotice('');
    const saved = loadRecallAiSettings(expectedGithubId);
    getRecallAiConfig(expectedGithubId)
      .then((remoteConfig) => {
        if (cancelled) return;
        setConfig(remoteConfig);
        const model = remoteConfig.models.some((choice) => choice.id === saved?.model)
          ? saved!.model!
          : remoteConfig.defaults.model;
        const temperature = typeof saved?.temperature === 'number' &&
          saved.temperature >= remoteConfig.ranges.temperature.min &&
          saved.temperature <= remoteConfig.ranges.temperature.max
          ? saved.temperature
          : remoteConfig.defaults.temperature;
        const savedOutputTokens = saved?.outputTokens;
        const outputTokens = typeof savedOutputTokens === 'number' &&
          Number.isSafeInteger(savedOutputTokens) &&
          savedOutputTokens >= remoteConfig.ranges.outputTokens.min &&
          savedOutputTokens <= remoteConfig.ranges.outputTokens.max
          ? savedOutputTokens
          : remoteConfig.defaults.outputTokens;
        setSettings({ model, temperature, outputTokens });
      })
      .catch(() => {
        if (cancelled) return;
        setConfig(null);
        setSettings({ model: '@cf/zai-org/glm-4.7-flash', temperature: 0.2, outputTokens: 900 });
        setConfigNotice('模型配置暂时无法读取，已安全使用服务器默认的 GLM-4.7 Flash；本次偏好不会提交。');
      });
    return () => { cancelled = true; };
  }, [expectedGithubId]);

  function updateSettings(next: RecallAiSettings) {
    setSettings(next);
    try {
      saveRecallAiSettings(expectedGithubId, next);
    } catch {
      setConfigNotice('浏览器无法保存模型偏好；本次仍可生成，但刷新后会恢复默认值。');
    }
  }

  async function handleGenerate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedSource = sourceText.trim();
    if (cleanedSource.length < MIN_RECALL_SOURCE_LENGTH) {
      setError(`请至少提供 ${MIN_RECALL_SOURCE_LENGTH} 个字符的学习文本。`);
      setSourceInputInvalid(true);
      return;
    }
    if (cleanedSource.length > MAX_RECALL_SOURCE_LENGTH) {
      setError(`学习文本不能超过 ${MAX_RECALL_SOURCE_LENGTH} 个字符。`);
      setSourceInputInvalid(true);
      return;
    }

    setError('');
    setSourceInputInvalid(false);
    setStatus('');
    setIsGenerating(true);
    try {
      const result = await generateRecallAiDrafts(cleanedSource, expectedGithubId, settings);
      setDrafts(result.drafts);
      setSelected(result.drafts.map(() => true));
      setStatus(`已生成 ${result.drafts.length} 道 AI 草稿；请核对题目、答案和原文依据。`);
    } catch (requestError) {
      setError(
        requestError instanceof ApiRequestError
          ? requestError.message
          : '生成请求未完成；若请求已到达服务器，可能已计入每日用量。请检查网络状态后再决定是否重试。',
      );
    } finally {
      setIsGenerating(false);
    }
  }

  function handleAddSelected() {
    const selectedDrafts = drafts.filter((_, index) => selected[index]);
    if (selectedDrafts.length === 0) return;
    if (!onAddSelected(selectedDrafts)) return;

    setDrafts([]);
    setSelected([]);
    setSourceText('');
    setError('');
    setSourceInputInvalid(false);
    setStatus(`已将 ${selectedDrafts.length} 张草稿加入问答卡；练习前仍可逐张编辑。`);
  }

  return (
    <section className="recall-ai-generator" aria-labelledby="recall-ai-title">
      <div className="recall-ai-heading">
        <span className="composer-kicker">Cloudflare Workers AI</span>
        <h3 id="recall-ai-title">从一段文字生成练习草稿</h3>
        <p>把正在学的内容变成可核对的主动回忆题，再由你决定哪些值得留下。</p>
      </div>

      <aside className="recall-ai-disclosure" aria-label="AI 数据与用量说明">
        <strong>发送前请知悉</strong>
        <p>
          只有点击发送按钮后，文本才会发给 Cloudflare Workers AI（你选择的模型）用于这一次生成。请勿粘贴敏感个人信息或无权分享的材料。
          Cloudflare 表示标准推理仅在处理所需期间处理输入与输出、不用于训练；可能保留不含文本内容的运维元数据。详见
          {' '}
          <a href="https://developers.cloudflare.com/workers-ai/platform/data-usage/" target="_blank" rel="noreferrer">
            数据使用说明
          </a>。
        </p>
        <p>
          原文不会保存到 CanaryLearning 学习数据；生成草稿也只在本页内存中，只有你选择加入后才保存为本机问答卡，云同步仍遵循原有设置。每账号每日 5 次、全项目每日 50 次（UTC）。Workers AI 每日共享免费额度为 10,000 Neurons；超出后在 Paid 计划可能收费，且其他项目会共用账户额度。详见
          {' '}
          <a href="https://developers.cloudflare.com/workers-ai/platform/pricing/" target="_blank" rel="noreferrer">
            官方价格说明
          </a>。
        </p>
      </aside>

      <fieldset className="recall-ai-settings" disabled={disabled || isGenerating || drafts.length > 0}>
        <legend>生成模型与参数</legend>
        <label htmlFor="recall-ai-model">模型</label>
        <select
          id="recall-ai-model"
          value={settings.model}
          onChange={(event) => updateSettings({ ...settings, model: event.target.value as RecallAiSettings['model'] })}
          aria-describedby="recall-ai-model-hint"
        >
          {(config?.models ?? [{
            id: '@cf/zai-org/glm-4.7-flash' as const,
            label: 'GLM-4.7 Flash',
            outputParameter: 'max_completion_tokens' as const,
            maxOutputTokens: 900,
            pricingNotice: '默认、较低成本选项；价格以 Cloudflare 官方页面为准。',
          }]).map((choice) => (
            <option value={choice.id} key={choice.id}>{choice.label}</option>
          ))}
        </select>
        <p id="recall-ai-model-hint" className="field-hint">
          {config?.models.find((choice) => choice.id === settings.model)?.pricingNotice ?? '默认使用较低成本的 GLM；价格以 Cloudflare 官方页面为准。'}
        </p>
        <label htmlFor="recall-ai-temperature">温度（{settings.temperature.toFixed(1)}）</label>
        <input
          id="recall-ai-temperature"
          type="range"
          min={config?.ranges.temperature.min ?? 0}
          max={config?.ranges.temperature.max ?? 1}
          step={config?.ranges.temperature.step ?? 0.1}
          value={settings.temperature}
          onChange={(event) => updateSettings({ ...settings, temperature: Number(event.target.value) })}
          aria-describedby="recall-ai-parameter-hint"
        />
        <label htmlFor="recall-ai-output-tokens">输出上限（{settings.outputTokens} tokens）</label>
        <input
          id="recall-ai-output-tokens"
          type="range"
          min={config?.ranges.outputTokens.min ?? 100}
          max={config?.ranges.outputTokens.max ?? 900}
          step={config?.ranges.outputTokens.step ?? 50}
          value={settings.outputTokens}
          onChange={(event) => updateSettings({ ...settings, outputTokens: Number(event.target.value) })}
          aria-describedby="recall-ai-parameter-hint"
        />
        <p id="recall-ai-parameter-hint" className="field-hint">温度范围 0–1；输出上限 100–900。Llama 为明确选择的高成本选项，实际价格可能变化。</p>
      </fieldset>
      {configNotice && <p className="recall-ai-message" role="status">{configNotice}</p>}

      {disabled && (
        <p className="recall-ai-message" role="status">
          本地学习数据当前无法完整读取，AI 生成已暂停，以免草稿无法保存。
        </p>
      )}

      <form className="recall-ai-form" onSubmit={handleGenerate}>
        <label htmlFor="recall-ai-source">学习文本</label>
        <textarea
          id="recall-ai-source"
          name="recall-ai-source"
          rows={7}
          value={sourceText}
          maxLength={MAX_RECALL_SOURCE_LENGTH}
          disabled={disabled || isGenerating || drafts.length > 0}
          onChange={(event) => {
            setSourceText(event.target.value);
            setError('');
            setSourceInputInvalid(false);
          }}
          placeholder="粘贴一段你正在学习的短文本。生成的问题、答案和依据会先供你检查，不会自动加入卡片。"
          aria-invalid={sourceInputInvalid}
          aria-describedby={error ? 'recall-ai-source-hint recall-ai-error' : 'recall-ai-source-hint'}
        />
        <div className="recall-ai-field-meta">
          <p id="recall-ai-source-hint" className="field-hint">
            {drafts.length > 0
              ? '如需更换材料，请先清除当前草稿。'
              : `${MIN_RECALL_SOURCE_LENGTH}–${MAX_RECALL_SOURCE_LENGTH} 个字符；内容仅保留在当前页面，离开或刷新后清除。`}
          </p>
          <span aria-live="polite">{sourceText.trim().length}/{MAX_RECALL_SOURCE_LENGTH}</span>
        </div>
        {error && <p id="recall-ai-error" className="field-error recall-ai-error" role="alert">{error}</p>}
        <div className="recall-ai-actions">
          <button
            className="button button-primary"
            type="submit"
            disabled={disabled || isGenerating || !canSubmit}
          >
            {isGenerating
              ? '正在请求 Cloudflare AI…'
              : drafts.length > 0
                ? '重新生成（会再次计入用量）'
                : '发送文本并生成草稿'}
          </button>
          {drafts.length > 0 && (
            <button
              className="button button-tertiary"
              type="button"
              onClick={() => {
                setDrafts([]);
                setSelected([]);
                setStatus('已清除本页草稿。');
              }}
            >
              清除草稿
            </button>
          )}
        </div>
      </form>

      {drafts.length > 0 && (
        <section className="recall-ai-review" aria-labelledby="recall-ai-review-title">
          <div className="recall-ai-review-heading">
            <div>
              <span className="section-kicker">人工核对</span>
              <h4 id="recall-ai-review-title">生成的题目草稿</h4>
            </div>
            <span className="recall-ai-selected-count" aria-live="polite">已选 {selectedCount} / {drafts.length}</span>
          </div>
          <ul className="recall-ai-draft-list">
            {drafts.map((draft, index) => (
              <li className="recall-ai-draft" key={`${index}-${draft.question}`}>
                <label className="recall-ai-draft-select" htmlFor={`recall-ai-select-${index}`}>
                  <input
                    id={`recall-ai-select-${index}`}
                    type="checkbox"
                    checked={Boolean(selected[index])}
                    onChange={(event) => {
                      setSelected((current) => current.map((value, itemIndex) =>
                        itemIndex === index ? event.target.checked : value,
                      ));
                    }}
                  />
                  <span>加入问答卡</span>
                </label>
                <div className="recall-ai-draft-content">
                  <h5>{draft.question}</h5>
                  <p><strong>参考答案</strong>{draft.answer}</p>
                  <blockquote><strong>原文依据</strong>{draft.evidence}</blockquote>
                </div>
              </li>
            ))}
          </ul>
          <div className="recall-ai-actions">
            <button
              className="button button-primary"
              type="button"
              disabled={selectedCount === 0 || disabled}
              onClick={handleAddSelected}
            >
              加入选中的 {selectedCount} 张卡片
            </button>
          </div>
        </section>
      )}

      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {isGenerating ? '正在请求 Cloudflare Workers AI。' : status}
      </p>
    </section>
  );
}
