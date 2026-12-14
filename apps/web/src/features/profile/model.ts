export interface UserProfile {
  agentName: string;
  userName: string;
  learningStage: string;
  subjects: string;
  learningGoal: string;
}

export const EMPTY_USER_PROFILE: UserProfile = {
  agentName: '',
  userName: '',
  learningStage: '',
  subjects: '',
  learningGoal: '',
};

export function normalizeUserProfile(value: UserProfile): UserProfile {
  return {
    agentName: value.agentName.trim(),
    userName: value.userName.trim(),
    learningStage: value.learningStage.trim(),
    subjects: value.subjects.trim(),
    learningGoal: value.learningGoal.trim(),
  };
}

export function validateUserProfile(value: UserProfile): string | null {
  const profile = normalizeUserProfile(value);
  if (!profile.agentName) return '请填写 Agent 名。';
  if (!profile.userName) return '请填写你的称呼。';
  if (!profile.learningStage) return '请选择或填写学习阶段。';
  if (!profile.subjects) return '请填写正在学习的科目或主题。';
  if (!profile.learningGoal) return '请填写学习目标。';
  return null;
}

export function isUserProfile(value: unknown): value is UserProfile {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.agentName === 'string' &&
    typeof record.userName === 'string' &&
    typeof record.learningStage === 'string' &&
    typeof record.subjects === 'string' &&
    typeof record.learningGoal === 'string'
  );
}
