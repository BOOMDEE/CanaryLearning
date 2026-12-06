export const MAX_PODCAST_PROJECT_TITLE_LENGTH = 120;
export const MAX_PODCAST_SEGMENT_TITLE_LENGTH = 120;
export const MAX_PODCAST_SEGMENT_BODY_LENGTH = 20_000;

export interface PodcastProjectFields {
  title: string;
}

export interface PodcastSegmentFields {
  title: string;
  body: string;
}

export interface PodcastSegment extends PodcastSegmentFields {
  id: string;
}

export interface PodcastProject extends PodcastProjectFields {
  id: string;
  createdAt: string;
  updatedAt: string;
  segments: PodcastSegment[];
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function hasExactKeys(value: Record<string, unknown>, expectedKeys: readonly string[]): boolean {
  const actualKeys = Object.keys(value);
  return (
    actualKeys.length === expectedKeys.length &&
    expectedKeys.every((key) => Object.hasOwn(value, key)) &&
    actualKeys.every((key) => expectedKeys.includes(key))
  );
}

export function isPodcastSegment(value: unknown): value is PodcastSegment {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const segment = value as Record<string, unknown>;
  return (
    hasExactKeys(segment, ['id', 'title', 'body']) &&
    typeof segment.id === 'string' &&
    segment.id.trim().length > 0 &&
    typeof segment.title === 'string' &&
    segment.title.trim().length > 0 &&
    segment.title === segment.title.trim() &&
    segment.title.length <= MAX_PODCAST_SEGMENT_TITLE_LENGTH &&
    typeof segment.body === 'string' &&
    segment.body.trim().length > 0 &&
    segment.body.length <= MAX_PODCAST_SEGMENT_BODY_LENGTH
  );
}

export function isPodcastProject(value: unknown): value is PodcastProject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const project = value as Record<string, unknown>;
  if (
    !hasExactKeys(project, ['id', 'title', 'createdAt', 'updatedAt', 'segments']) ||
    typeof project.id !== 'string' ||
    project.id.trim().length === 0 ||
    typeof project.title !== 'string' ||
    project.title.trim().length === 0 ||
    project.title !== project.title.trim() ||
    project.title.length > MAX_PODCAST_PROJECT_TITLE_LENGTH ||
    typeof project.createdAt !== 'string' ||
    !Number.isFinite(Date.parse(project.createdAt)) ||
    typeof project.updatedAt !== 'string' ||
    !Number.isFinite(Date.parse(project.updatedAt)) ||
    !Array.isArray(project.segments) ||
    !project.segments.every(isPodcastSegment)
  ) {
    return false;
  }
  const segments = project.segments as PodcastSegment[];
  return new Set(segments.map((segment) => segment.id)).size === segments.length;
}

export function createPodcastProject(fields: PodcastProjectFields): PodcastProject {
  const now = new Date().toISOString();
  return {
    id: createId('podcast-project'),
    title: fields.title.trim(),
    createdAt: now,
    updatedAt: now,
    segments: [],
  };
}

export function updatePodcastProject(
  projects: PodcastProject[],
  projectId: string,
  fields: PodcastProjectFields,
): PodcastProject[] {
  return projects.map((project) =>
    project.id === projectId
      ? { ...project, title: fields.title.trim(), updatedAt: new Date().toISOString() }
      : project,
  );
}

export function updatePodcastProjectSegments(
  projects: PodcastProject[],
  projectId: string,
  segments: PodcastSegment[],
): PodcastProject[] {
  return projects.map((project) =>
    project.id === projectId
      ? { ...project, segments: [...segments], updatedAt: new Date().toISOString() }
      : project,
  );
}

export function deletePodcastProject(
  projects: PodcastProject[],
  projectId: string,
): PodcastProject[] {
  return projects.filter((project) => project.id !== projectId);
}

export function createPodcastSegment(fields: PodcastSegmentFields): PodcastSegment {
  return {
    id: createId('podcast-segment'),
    title: fields.title.trim(),
    body: fields.body.trim(),
  };
}

export function updatePodcastSegment(
  segments: PodcastSegment[],
  segmentId: string,
  fields: PodcastSegmentFields,
): PodcastSegment[] {
  return segments.map((segment) =>
    segment.id === segmentId
      ? { ...segment, title: fields.title.trim(), body: fields.body.trim() }
      : segment,
  );
}

export function deletePodcastSegment(
  segments: PodcastSegment[],
  segmentId: string,
): PodcastSegment[] {
  return segments.filter((segment) => segment.id !== segmentId);
}

export function movePodcastSegment(
  segments: PodcastSegment[],
  segmentId: string,
  direction: 'up' | 'down',
): PodcastSegment[] {
  const currentIndex = segments.findIndex((segment) => segment.id === segmentId);
  const nextIndex = currentIndex + (direction === 'up' ? -1 : 1);
  if (currentIndex < 0 || nextIndex < 0 || nextIndex >= segments.length) return segments;

  const reordered = [...segments];
  [reordered[currentIndex], reordered[nextIndex]] = [reordered[nextIndex], reordered[currentIndex]];
  return reordered;
}

export function buildPodcastScript(project: PodcastProject): string {
  const sections = [
    `# ${project.title}`,
    ...project.segments.map((segment) => `## ${segment.title}\n\n${segment.body.trim()}`),
  ];
  return sections.join('\n\n');
}
