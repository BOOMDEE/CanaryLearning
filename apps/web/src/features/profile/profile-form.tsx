import { useState, type FormEvent } from 'react';
import { EMPTY_USER_PROFILE, validateUserProfile, type UserProfile } from './model.ts';

interface ProfileFormProps {
  initialProfile?: UserProfile | null;
  onSave: (profile: UserProfile) => void | Promise<void>;
  submitLabel?: string;
}

export function ProfileForm({
  initialProfile = null,
  onSave,
  submitLabel = '保存 Profile',
}: ProfileFormProps) {
  const [profile, setProfile] = useState<UserProfile>(initialProfile ?? EMPTY_USER_PROFILE);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function update(field: keyof UserProfile, value: string) {
    setProfile((current) => ({ ...current, [field]: value }));
    if (error) setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationError = validateUserProfile(profile);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(profile);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Profile 保存失败，请稍后重试。');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="auth-panel" onSubmit={handleSubmit} noValidate aria-labelledby="profile-form-title">
      <div className="auth-panel-heading">
        <span className="auth-step" aria-hidden="true">02</span>
        <div>
          <h2 id="profile-form-title">先认识你的学习方式</h2>
          <p>这些信息只保存在当前账号的本机 Profile 中，之后可以在 Profile 页面修改。</p>
        </div>
      </div>

      {error && <p className="auth-alert" role="alert">{error}</p>}

      <div className="profile-form-fields">
        <label>
          <span>Agent 名</span>
          <input
            required
            value={profile.agentName}
            onChange={(event) => update('agentName', event.target.value)}
            placeholder="例如：小 Canary"
            autoComplete="off"
          />
          <small>你希望学习助手使用的名字。</small>
        </label>
        <label>
          <span>我希望被称呼为</span>
          <input
            required
            value={profile.userName}
            onChange={(event) => update('userName', event.target.value)}
            placeholder="例如：小林"
            autoComplete="nickname"
          />
        </label>
        <label>
          <span>学习阶段</span>
          <input
            required
            list="learning-stage-options"
            value={profile.learningStage}
            onChange={(event) => update('learningStage', event.target.value)}
            placeholder="请选择或填写"
          />
          <datalist id="learning-stage-options">
            <option value="小学" />
            <option value="初中" />
            <option value="高中" />
            <option value="大学" />
            <option value="职业学习" />
            <option value="成人自学" />
            <option value="其他" />
          </datalist>
        </label>
        <label>
          <span>科目或主题</span>
          <input
            required
            value={profile.subjects}
            onChange={(event) => update('subjects', event.target.value)}
            placeholder="例如：英语、概率论"
          />
          <small>可以填写多个，用逗号或顿号分隔。</small>
        </label>
        <label>
          <span>学习目标</span>
          <textarea
            required
            rows={3}
            value={profile.learningGoal}
            onChange={(event) => update('learningGoal', event.target.value)}
            placeholder="例如：建立每周稳定复习的习惯"
          />
        </label>
      </div>

      <button className="button button-primary" type="submit" disabled={saving}>
        {saving ? '正在保存……' : submitLabel}
      </button>
    </form>
  );
}
