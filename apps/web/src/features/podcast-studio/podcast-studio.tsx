import { useEffect, useState } from 'react';
import { LOCAL_DATA_CHANGED_EVENT } from '../../shared/local-data-events.ts';
import { isScopedLearningStorageEvent } from '../../shared/scoped-storage.ts';
import {
  buildPodcastScript,
  createPodcastProject,
  createPodcastSegment,
  deletePodcastProject,
  deletePodcastSegment,
  movePodcastSegment,
  updatePodcastProject,
  updatePodcastProjectSegments,
  updatePodcastSegment,
  type PodcastProject,
  type PodcastSegment,
  type PodcastSegmentFields,
} from './model.ts';
import { loadPodcastProjects, PODCAST_PROJECTS_STORAGE_KEY, savePodcastProjects } from './storage.ts';
import { PodcastProjectForm } from './project-form';
import { PodcastProjectList } from './project-list';
import { PodcastSegmentForm } from './segment-form';
import { PodcastSegmentList } from './segment-list';
import { ScriptPreview } from './script-preview';

export function PodcastStudio() {
  const [initialState] = useState(() => loadPodcastProjects());
  const [projects, setProjects] = useState<PodcastProject[]>(initialState.projects);
  const [storageWarning, setStorageWarning] = useState(initialState.warning);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(
    initialState.projects[0]?.id ?? null,
  );
  const [projectFormMode, setProjectFormMode] = useState<'create' | 'edit' | null>(
    initialState.projects.length === 0 ? 'create' : null,
  );
  const [editingSegmentId, setEditingSegmentId] = useState<string | null>(null);
  const [showNewSegmentForm, setShowNewSegmentForm] = useState(false);
  const [pendingDeleteProjectId, setPendingDeleteProjectId] = useState<string | null>(null);
  const [pendingDeleteSegmentId, setPendingDeleteSegmentId] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const activeProject = projects.find((project) => project.id === activeProjectId) ?? null;

  useEffect(() => {
    function refreshProjects(message: string) {
      const latestState = loadPodcastProjects();
      setProjects(latestState.projects);
      setStorageWarning(latestState.warning);
      setActiveProjectId((currentId) =>
        latestState.projects.some((project) => project.id === currentId)
          ? currentId
          : latestState.projects[0]?.id ?? null,
      );
      setProjectFormMode(latestState.projects.length === 0 ? 'create' : null);
      setEditingSegmentId(null);
      setShowNewSegmentForm(false);
      setPendingDeleteProjectId(null);
      setPendingDeleteSegmentId(null);
      setCopyFeedback(null);
      setAnnouncement(message);
    }

    function handleStorageChange(event: StorageEvent) {
      if (!isScopedLearningStorageEvent(event.key, [PODCAST_PROJECTS_STORAGE_KEY])) return;
      refreshProjects('播客脚本项目已在其他标签页更新。');
    }

    function handleLocalDataChange() {
      refreshProjects('本地播客脚本项目已更新。');
    }

    window.addEventListener(LOCAL_DATA_CHANGED_EVENT, handleLocalDataChange);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener(LOCAL_DATA_CHANGED_EVENT, handleLocalDataChange);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  function commitProjects(nextProjects: PodcastProject[], successMessage: string): boolean {
    if (storageWarning) {
      const message = '本次操作未保存；请先恢复或修复本地数据后刷新重试。';
      setStorageWarning((currentWarning) =>
        currentWarning?.includes(message) ? currentWarning : `${currentWarning} ${message}`,
      );
      setAnnouncement('播客脚本未保存；本地数据未能完整读取。');
      return false;
    }
    try {
      savePodcastProjects(nextProjects);
      setProjects(nextProjects);
      setStorageWarning(null);
      setAnnouncement(successMessage);
      return true;
    } catch {
      setStorageWarning('无法保存到此浏览器。请检查存储空间或浏览器设置；这次操作尚未保存。');
      setAnnouncement('播客脚本未保存。');
      return false;
    }
  }

  function handleSaveProject(title: string): boolean {
    if (projectFormMode === 'edit' && activeProject) {
      const nextProjects = updatePodcastProject(projects, activeProject.id, { title });
      if (!commitProjects(nextProjects, `已更新项目：${title}`)) return false;
      setProjectFormMode(null);
      setPendingDeleteProjectId(null);
      return true;
    }

    const project = createPodcastProject({ title });
    const nextProjects = [...projects, project];
    if (!commitProjects(nextProjects, `已创建项目：${project.title}`)) return false;
    setActiveProjectId(project.id);
    setProjectFormMode(null);
    setEditingSegmentId(null);
    setShowNewSegmentForm(false);
    return true;
  }

  function handleDeleteProject(projectId: string) {
    const project = projects.find((item) => item.id === projectId);
    if (!project) return;
    const nextProjects = deletePodcastProject(projects, projectId);
    if (!commitProjects(nextProjects, `已删除项目：${project.title}`)) return;
    const nextProjectId = nextProjects[0]?.id ?? null;
    setActiveProjectId(nextProjectId);
    setProjectFormMode(nextProjectId === null ? 'create' : null);
    setPendingDeleteProjectId(null);
    setEditingSegmentId(null);
    setShowNewSegmentForm(false);
    setPendingDeleteSegmentId(null);
  }

  function commitSegments(nextSegments: PodcastSegment[], message: string): boolean {
    if (!activeProject) return false;
    const nextProjects = updatePodcastProjectSegments(projects, activeProject.id, nextSegments);
    return commitProjects(nextProjects, message);
  }

  function handleSaveNewSegment(fields: PodcastSegmentFields): boolean {
    if (!activeProject) return false;
    const segment = createPodcastSegment(fields);
    if (!commitSegments([...activeProject.segments, segment], `已添加段落：${segment.title}`)) return false;
    setShowNewSegmentForm(false);
    setPendingDeleteSegmentId(null);
    return true;
  }

  function handleSaveEditedSegment(segmentId: string, title: string, body: string): boolean {
    if (!activeProject) return false;
    const nextSegments = updatePodcastSegment(activeProject.segments, segmentId, { title, body });
    if (!commitSegments(nextSegments, `已更新段落：${title}`)) return false;
    setEditingSegmentId(null);
    setPendingDeleteSegmentId(null);
    return true;
  }

  function handleDeleteSegment(segmentId: string) {
    if (!activeProject) return;
    const segment = activeProject.segments.find((item) => item.id === segmentId);
    if (!segment) return;
    if (commitSegments(deletePodcastSegment(activeProject.segments, segmentId), `已删除段落：${segment.title}`)) {
      setPendingDeleteSegmentId(null);
      if (editingSegmentId === segmentId) setEditingSegmentId(null);
      setShowNewSegmentForm(false);
    }
  }

  function handleMoveSegment(segmentId: string, direction: 'up' | 'down') {
    if (!activeProject) return;
    const moved = movePodcastSegment(activeProject.segments, segmentId, direction);
    if (moved === activeProject.segments) return;
    const segment = moved.find((item) => item.id === segmentId);
    commitSegments(moved, segment ? `已调整段落顺序：${segment.title}` : '已调整段落顺序。');
    setPendingDeleteSegmentId(null);
  }

  async function handleCopyScript() {
    if (!activeProject || activeProject.segments.length === 0) return;
    const script = buildPodcastScript(activeProject);
    if (typeof navigator.clipboard?.writeText !== 'function') {
      setCopyFeedback({
        kind: 'error',
        message: '当前浏览器不支持剪贴板写入；脚本没有复制。你可以选中预览文本手动复制。',
      });
      return;
    }

    try {
      await navigator.clipboard.writeText(script);
      setCopyFeedback({ kind: 'success', message: '完整脚本已复制到剪贴板。' });
    } catch {
      setCopyFeedback({
        kind: 'error',
        message: '剪贴板权限被拒绝或复制失败；脚本没有复制。你可以选中预览文本手动复制。',
      });
    }
  }

  const formProject = projectFormMode === 'edit' ? activeProject : null;

  return (
    <section id="podcast-studio" className="podcast-section" aria-labelledby="podcast-studio-title">
      <div className="podcast-section-heading">
        <div className="podcast-heading-copy">
          <span className="section-kicker">手动脚本 · 本地编辑</span>
          <h2 id="podcast-studio-title">Podcast Studio</h2>
          <p>把你自己写的文本整理成有顺序的播客脚本，并预览合并后的全文。</p>
        </div>
      </div>

      <aside className="podcast-disclosure" aria-label="Podcast Studio 保存方式与功能边界">
        <strong>内容由你手动编写</strong>
        <p>
          项目仅保存在此浏览器，不上传也不跨设备同步；目前不包含教材或笔记转换、AI 改写、音频生成、录音、播放或转写。脚本和段落可通过 schema v2 JSON 在本地备份与恢复；旧 schema v1 备份不包含 Podcast Studio。
        </p>
      </aside>

      {storageWarning && <p className="storage-warning podcast-warning" role="alert">{storageWarning}</p>}

      <div className="podcast-layout">
        <section className="podcast-project-library" aria-labelledby="podcast-projects-title">
          <div className="podcast-library-heading">
            <div>
              <span className="section-kicker">你的内容</span>
              <h3 id="podcast-projects-title">脚本项目</h3>
            </div>
            <p className="podcast-project-count" aria-live="polite">{projects.length} 个项目</p>
          </div>
          <PodcastProjectList
            projects={projects}
            activeProjectId={activeProject?.id ?? null}
            onSelect={(project) => {
              setActiveProjectId(project.id);
              setProjectFormMode(null);
              setEditingSegmentId(null);
              setShowNewSegmentForm(false);
              setPendingDeleteProjectId(null);
              setPendingDeleteSegmentId(null);
              setCopyFeedback(null);
            }}
          />
          <button
            className="button button-secondary podcast-new-project"
            type="button"
            onClick={() => {
              setProjectFormMode('create');
              setPendingDeleteProjectId(null);
              setEditingSegmentId(null);
              setShowNewSegmentForm(false);
            }}
          >
            新建项目
          </button>
        </section>

        <div className="podcast-workspace">
          {projectFormMode ? (
            <PodcastProjectForm
              key={`${projectFormMode}-${formProject?.id ?? 'new'}`}
              project={formProject}
              onSave={handleSaveProject}
              onCancel={() => setProjectFormMode(null)}
            />
          ) : activeProject ? (
            <>
              <section className="podcast-project-detail" aria-labelledby="podcast-active-project-title">
                <div className="podcast-active-project-heading">
                  <div className="podcast-active-project-copy">
                    <span className="section-kicker">当前项目</span>
                    <h3 id="podcast-active-project-title">{activeProject.title}</h3>
                  </div>
                  <div className="podcast-project-actions">
                    <button
                      className="button button-tertiary"
                      type="button"
                      onClick={() => {
                        setProjectFormMode('edit');
                        setEditingSegmentId(null);
                        setShowNewSegmentForm(false);
                        setPendingDeleteProjectId(null);
                      }}
                    >
                      编辑项目
                    </button>
                    {pendingDeleteProjectId === activeProject.id ? (
                      <>
                        <button
                          className="button button-danger"
                          type="button"
                          onClick={() => handleDeleteProject(activeProject.id)}
                        >
                          确认删除项目
                        </button>
                        <button className="button button-tertiary" type="button" onClick={() => setPendingDeleteProjectId(null)}>
                          取消
                        </button>
                      </>
                    ) : (
                      <button
                        className="button button-tertiary"
                        type="button"
                        onClick={() => setPendingDeleteProjectId(activeProject.id)}
                        aria-label={`删除项目：${activeProject.title}`}
                      >
                        删除项目
                      </button>
                    )}
                  </div>
                </div>

                <div className="podcast-segments">
                  <div className="podcast-segments-heading">
                    <div>
                      <span className="section-kicker">手动整理顺序</span>
                      <h4>文本段落</h4>
                    </div>
                    <p aria-live="polite">{activeProject.segments.length} 个段落</p>
                  </div>

                  {activeProject.segments.length === 0 ? (
                    <div className="podcast-empty-state" role="status">
                      <h5>这个项目还没有段落</h5>
                      <p>添加第一段文本；保存后可继续编辑、排序并预览完整脚本。</p>
                    </div>
                  ) : (
                    <PodcastSegmentList
                      segments={activeProject.segments}
                      editingSegmentId={editingSegmentId}
                      pendingDeleteId={pendingDeleteSegmentId}
                      onEdit={(segment) => {
                        setEditingSegmentId(segment.id);
                        setShowNewSegmentForm(false);
                        setPendingDeleteSegmentId(null);
                      }}
                      onSaveEdit={handleSaveEditedSegment}
                      onCancelEdit={() => setEditingSegmentId(null)}
                      onMove={handleMoveSegment}
                      onRequestDelete={(segmentId) => {
                        setPendingDeleteSegmentId(segmentId);
                        setEditingSegmentId(null);
                        setShowNewSegmentForm(false);
                      }}
                      onConfirmDelete={handleDeleteSegment}
                      onCancelDelete={() => setPendingDeleteSegmentId(null)}
                    />
                  )}

                  {showNewSegmentForm ? (
                    <PodcastSegmentForm
                      key="new-podcast-segment"
                      segment={null}
                      onSave={handleSaveNewSegment}
                      onCancel={() => setShowNewSegmentForm(false)}
                    />
                  ) : (
                    <button
                      className="button button-secondary podcast-add-segment"
                      type="button"
                      onClick={() => {
                        setShowNewSegmentForm(true);
                        setEditingSegmentId(null);
                        setPendingDeleteSegmentId(null);
                      }}
                    >
                      添加文本段落
                    </button>
                  )}
                </div>
              </section>
              <ScriptPreview project={activeProject} copyFeedback={copyFeedback} onCopy={handleCopyScript} />
            </>
          ) : (
            <div className="podcast-empty-workspace" role="status">
              <h3>选择一个脚本项目</h3>
              <p>新建项目后，段落编辑和完整脚本预览会显示在这里。</p>
            </div>
          )}
        </div>
      </div>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</p>
    </section>
  );
}
