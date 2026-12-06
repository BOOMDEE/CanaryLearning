import { buildPodcastScript, type PodcastProject } from './model.ts';

interface ScriptPreviewProps {
  project: PodcastProject;
  copyFeedback: { kind: 'success' | 'error'; message: string } | null;
  onCopy: () => void;
}

export function ScriptPreview({ project, copyFeedback, onCopy }: ScriptPreviewProps) {
  const hasSegments = project.segments.length > 0;
  const script = hasSegments ? buildPodcastScript(project) : '';

  return (
    <section className="podcast-preview" aria-labelledby="podcast-preview-title">
      <div className="podcast-preview-heading">
        <div>
          <span className="section-kicker">当前内容 · 按段落顺序合并</span>
          <h3 id="podcast-preview-title">完整脚本预览</h3>
        </div>
        <button
          className="button button-secondary"
          type="button"
          disabled={!hasSegments}
          onClick={onCopy}
        >
          复制完整脚本
        </button>
      </div>
      {hasSegments ? (
        <pre className="podcast-preview-text" aria-label="合并后的播客脚本预览">{script}</pre>
      ) : (
        <p className="podcast-preview-empty" role="status">
          此项目还没有文本段落。添加段落后，这里会显示合并后的脚本。
        </p>
      )}
      {copyFeedback && (
        <p
          className={`podcast-copy-feedback podcast-copy-${copyFeedback.kind}`}
          role={copyFeedback.kind === 'error' ? 'alert' : 'status'}
          aria-live={copyFeedback.kind === 'error' ? 'assertive' : 'polite'}
        >
          {copyFeedback.message}
        </p>
      )}
    </section>
  );
}
