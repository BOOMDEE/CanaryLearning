import { useEffect, useState, type ChangeEvent } from 'react';
import {
  generateClozeAiExercises,
  getRecallAiConfig,
  type ClozeAiExerciseDraft,
  type RecallAiConfigResponse,
  type RecallAiSettings,
} from '../auth/auth-api';
import { loadRecallAiSettings } from '../recall/ai-settings';
import {
  MAX_OUTLINE_UPLOAD_BYTES,
  normalizeOutlineTitle,
  toRecallAnswer,
  toRecallQuestion,
  validateClozeDrafts,
  validateOutlineText,
} from './model';

interface ClozeStudioProps {
  expectedGithubId: string;
  onAddToRecall: (exercises: ClozeAiExerciseDraft[]) => boolean;
  onGoToRecall: () => void;
}

function settingsForAccount(
  githubId: string,
  defaults: RecallAiSettings,
  config: RecallAiConfigResponse,
): RecallAiSettings {
  const saved = loadRecallAiSettings(githubId);
  const allowedModels = new Set(config.models.map((model) => model.id));
  const model = saved?.model && allowedModels.has(saved.model) ? saved.model : defaults.model;
  const temperature =
    typeof saved?.temperature === 'number' && saved.temperature >= 0 && saved.temperature <= 1
      ? saved.temperature
      : defaults.temperature;
  const outputTokens =
    typeof saved?.outputTokens === 'number' &&
    Number.isSafeInteger(saved.outputTokens) &&
    saved.outputTokens >= config.ranges.outputTokens.min &&
    saved.outputTokens <= config.ranges.outputTokens.max
      ? saved.outputTokens
      : defaults.outputTokens;
  return { model, temperature, outputTokens };
}

export function ClozeStudio({ expectedGithubId, onAddToRecall, onGoToRecall }: ClozeStudioProps) {
  const [title, setTitle] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [exercises, setExercises] = useState<ClozeAiExerciseDraft[]>([]);
  const [settings, setSettings] = useState<RecallAiSettings | null>(null);
  const [config, setConfig] = useState<RecallAiConfigResponse | null>(null);
  const [configNotice, setConfigNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [addedCount, setAddedCount] = useState(0);
  const [includeAnswers, setIncludeAnswers] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getRecallAiConfig(expectedGithubId)
      .then((nextConfig) => {
        if (cancelled) return;
        setConfig(nextConfig);
        setSettings(settingsForAccount(expectedGithubId, nextConfig.defaults, nextConfig));
      })
      .catch(() => {
        if (cancelled) return;
        const fallback: RecallAiConfigResponse = {
          defaults: { model: '@cf/zai-org/glm-4.7-flash', temperature: 0.2, outputTokens: 900 },
          ranges: {
            temperature: { min: 0, max: 1, step: 0.1 },
            outputTokens: { min: 100, max: 900, step: 50 },
          },
          models: [
            {
              id: '@cf/zai-org/glm-4.7-flash',
              label: 'GLM-4.7 Flash',
              outputParameter: 'max_completion_tokens',
              maxOutputTokens: 900,
              pricingNotice: '默认、较低成本选项；价格以 Cloudflare 官方页面为准。',
            },
            {
              id: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
              label: 'Llama 3.3 70B Instruct FP8 Fast',
              outputParameter: 'max_tokens',
              maxOutputTokens: 900,
              pricingNotice: '明确选择后启用；通常明显高于 GLM，价格以 Cloudflare 官方页面为准。',
            },
          ],
        };
        setConfig(fallback);
        setSettings(settingsForAccount(expectedGithubId, fallback.defaults, fallback));
        setConfigNotice('暂时无法读取模型配置；本次将使用 GLM 默认参数。你仍可在 Recall Studio 查看或更改 AI 设置。');
      });
    return () => {
      cancelled = true;
    };
  }, [expectedGithubId]);

  function clearGeneratedState() {
    setExercises([]);
    setAddedCount(0);
    setError(null);
    setNotice('');
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    event.currentTarget.value = '';
    if (!/\.(txt|md|markdown)$/iu.test(file.name)) {
      setError('目前仅支持 .txt、.md 或 .markdown 纯文本提纲。');
      return;
    }
    if (file.size > MAX_OUTLINE_UPLOAD_BYTES) {
      setError('文件不能超过 20 KiB；可删除多余内容后重新上传。');
      return;
    }
    try {
      const text = await file.text();
      setTitle((current) => current.trim() ? current : normalizeOutlineTitle(file.name));
      setSourceText(text.replace(/^\uFEFF/u, ''));
      clearGeneratedState();
      setError(validateOutlineText(text));
      setNotice(`已在本机读取“${normalizeOutlineTitle(file.name)}”。原始文件不会自动保存。`);
    } catch {
      setError('无法读取该文件；请尝试另存为 UTF-8 的 .txt 或 Markdown 文件。');
    }
  }

  async function handleGenerate() {
    const validation = validateOutlineText(sourceText);
    if (validation) {
      setError(validation);
      return;
    }
    if (!settings) {
      setError('模型配置仍在读取，请稍后重试。');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice('正在根据提纲生成可核对的填空草稿……');
    setExercises([]);
    setAddedCount(0);
    try {
      const response = await generateClozeAiExercises(sourceText.trim(), expectedGithubId, settings);
      const parsed = validateClozeDrafts(response.exercises, sourceText.trim());
      if (!parsed.valid) throw new Error(parsed.message);
      setExercises(parsed.exercises);
      setNotice(`已生成 ${parsed.exercises.length} 道填空草稿。请逐题核对后再加入练习。`);
    } catch (generationError) {
      setError(generationError instanceof Error ? generationError.message : '生成失败，请稍后重试。');
      setNotice('');
    } finally {
      setBusy(false);
    }
  }

  function handleAddToRecall() {
    if (exercises.length === 0) return;
    if (onAddToRecall(exercises)) {
      setAddedCount(exercises.length);
      setNotice(`已将 ${exercises.length} 张填空卡加入 Recall Studio；原始提纲仍未保存。`);
      setError(null);
    } else {
      setError('无法写入 Recall Studio 本地卡片；请检查当前本地数据状态后重试。');
    }
  }

  const selectedModel = config?.models.find((model) => model.id === settings?.model);

  return (
    <section className="cloze-studio" aria-labelledby="cloze-title">
      <header className="feature-heading">
        <div>
          <span className="section-kicker">从自己的材料出发</span>
          <h2 id="cloze-title">提纲挖空</h2>
          <p>上传纯文本或粘贴提纲，让 Workers AI 从原文中挖出重点；每道题都需能逐字对照原文。</p>
        </div>
      </header>

      <aside className="cloze-disclosure" aria-label="提纲处理范围">
        <strong>先看数据范围</strong>
        <p>只有点击生成后，提纲文本才会发送到所选 Workers AI 模型。上传的文件只在本机临时读取；草稿在你选择加入练习前不会保存。</p>
      </aside>
      {configNotice && <p className="inline-notice" role="status">{configNotice}</p>}
      {selectedModel && (
        <p className="cloze-model-note">
          当前使用：{selectedModel.label} · {selectedModel.pricingNotice} 模型与参数可在 Recall Studio 调整。
        </p>
      )}

      <div className="cloze-input-layout">
        <section className="cloze-editor" aria-labelledby="cloze-source-title">
          <div className="cloze-editor-heading">
            <span className="section-kicker">学习材料</span>
            <h3 id="cloze-source-title">准备你的提纲</h3>
          </div>
          <label className="field-label" htmlFor="outline-title">学习单元名称</label>
          <input
            id="outline-title"
            className="text-input"
            value={title}
            maxLength={120}
            onChange={(event) => setTitle(event.currentTarget.value)}
            placeholder="例如：光合作用基础"
          />
          <label className="field-label" htmlFor="outline-file">上传提纲（TXT / Markdown，最多 20 KiB）</label>
          <input
            id="outline-file"
            className="file-input"
            type="file"
            accept=".txt,.md,.markdown,text/plain,text/markdown"
            onChange={(event) => void handleFileChange(event)}
          />
          <label className="field-label" htmlFor="outline-text">或粘贴提纲正文</label>
          <textarea
            id="outline-text"
            className="outline-textarea"
            rows={12}
            value={sourceText}
            onChange={(event) => {
              setSourceText(event.currentTarget.value);
              clearGeneratedState();
              setError(validateOutlineText(event.currentTarget.value));
            }}
            placeholder="粘贴一段至少 80 个字符的提纲，保留定义、过程和关键事实，生成结果会更容易核对。"
            aria-describedby="outline-length-hint"
          />
          <p id="outline-length-hint" className="field-hint">
            {sourceText.trim().length} / 4,000 字符 · 最少 80 字符
          </p>
          {error && <p className="cloze-error" role="alert">{error}</p>}
          <button
            className="button button-primary cloze-generate-button"
            type="button"
            disabled={busy || !settings || Boolean(validateOutlineText(sourceText))}
            onClick={() => void handleGenerate()}
          >
            {busy ? '正在生成……' : 'AI 挖空重点'}
          </button>
        </section>

        <section className="cloze-preview-panel" aria-labelledby="cloze-preview-title" aria-live="polite">
          <div className="cloze-preview-heading">
            <div>
              <span className="section-kicker">先预览，再保存</span>
              <h3 id="cloze-preview-title">填空练习预览</h3>
            </div>
            {exercises.length > 0 && <span className="cloze-count">{exercises.length} 道题</span>}
          </div>
          {exercises.length === 0 ? (
            <div className="cloze-empty-state">
              <p>生成后的题目会出现在这里。原文依据无法核对的题目会被拒绝，不会保存。</p>
            </div>
          ) : (
            <>
              <div className={`cloze-print-area${includeAnswers ? ' include-answer-key' : ''}`} id="cloze-print-area">
                <header className="cloze-print-heading">
                  <h2>{title.trim() || '填空练习'}</h2>
                  <p>姓名：________________　日期：________________</p>
                </header>
                <ol className="cloze-exercise-list">
                  {exercises.map((exercise, index) => (
                    <li key={`${index}-${exercise.sentence}`}>
                      <p className="cloze-sentence">{exercise.sentence}</p>
                      <p className="cloze-answer-key">答案 {index + 1}：{exercise.answer}</p>
                      <details className="cloze-evidence cloze-screen-only">
                        <summary>查看答案与原文依据</summary>
                        <p><strong>答案：</strong>{exercise.answer}</p>
                        <p><strong>原文依据：</strong>{exercise.evidence}</p>
                      </details>
                    </li>
                  ))}
                </ol>
              </div>
              <div className="cloze-actions cloze-screen-only">
                <label className="print-answer-toggle">
                  <input
                    type="checkbox"
                    checked={includeAnswers}
                    onChange={(event) => setIncludeAnswers(event.currentTarget.checked)}
                  />
                  打印时附答案
                </label>
                <button className="button button-secondary" type="button" onClick={() => window.print()}>
                  打印练习
                </button>
                {addedCount === 0 ? (
                  <button className="button button-primary" type="button" onClick={handleAddToRecall}>
                    加入 Recall 练习
                  </button>
                ) : (
                  <button className="button button-secondary" type="button" onClick={onGoToRecall}>
                    已加入 {addedCount} 张 · 去练习
                  </button>
                )}
              </div>
              <p className="cloze-notice" role="status">{notice}</p>
            </>
          )}
        </section>
      </div>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{notice}</p>
    </section>
  );
}

export function clozeDraftToRecallText(exercise: ClozeAiExerciseDraft) {
  return { question: toRecallQuestion(exercise), answer: toRecallAnswer(exercise) };
}
