import type { PodcastProject } from './model.ts';

interface PodcastProjectListProps {
  projects: PodcastProject[];
  activeProjectId: string | null;
  onSelect: (project: PodcastProject) => void;
}

export function PodcastProjectList({ projects, activeProjectId, onSelect }: PodcastProjectListProps) {
  if (projects.length === 0) {
    return (
      <div className="podcast-empty-state" role="status">
        <h4>还没有播客脚本项目</h4>
        <p>新建一个项目，再手动添加脚本段落。这里不会预置示例节目。</p>
      </div>
    );
  }

  return (
    <ul className="podcast-project-list">
      {projects.map((project) => (
        <li key={project.id}>
          <button
            className={`podcast-project-select${project.id === activeProjectId ? ' is-active' : ''}`}
            type="button"
            aria-pressed={project.id === activeProjectId}
            onClick={() => onSelect(project)}
          >
            <span className="podcast-project-select-title">{project.title}</span>
            <span className="podcast-project-select-count">{project.segments.length} 个段落</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
