import React, { useState, useEffect, useCallback, FormEvent } from 'react';
import { ShareStudioWidget, fmtMinutes } from './ShareCardStudio';
import type {
  ChallengeItem,
  ChallengeDetailResponse,
  ChallengeTask,
  ChallengeLeaderboardRow,
  ChallengeMembersResponse,
} from '../types/challenges';

interface ChallengesPageProps {
  token: string;
  onNavigate: (path: string) => void;
  onMessage: (msg: string) => void;
  onError: (err: string) => void;
  initialChallengeId?: string | null;
  SuperbikeComponent: React.ComponentType<{ progressPercent: number; alwaysOn?: boolean; carTheme?: 'black' | 'emerald' | 'amber' | 'cyan'; label?: string }>;
  IconComponent: React.ComponentType<{ name: any; size?: number; className?: string; style?: React.CSSProperties }>;
  dateLabel: (d: string, opts?: Intl.DateTimeFormatOptions) => string;
}

function isValidHttpUrl(str: string): boolean {
  try {
    const url = new URL(str);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function formatChallengeDayDate(startDateStr: string | undefined, dayNumber: number): { label: string; full: string } {
  if (!startDateStr) return { label: `Day ${dayNumber}`, full: `Day ${dayNumber}` };
  try {
    const clean = startDateStr.slice(0, 10);
    const [y, m, d] = clean.split('-').map(Number);
    if (!y || !m || !d) return { label: `Day ${dayNumber}`, full: `Day ${dayNumber}` };
    const dateObj = new Date(Date.UTC(y, m - 1, d + (dayNumber - 1), 12, 0, 0));
    const shortStr = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    const fullStr = dateObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
    return { label: shortStr, full: fullStr };
  } catch {
    return { label: `Day ${dayNumber}`, full: `Day ${dayNumber}` };
  }
}

export function ChallengesPage({
  token,
  onNavigate,
  onMessage,
  onError,
  initialChallengeId,
  SuperbikeComponent,
  IconComponent,
  dateLabel,
}: ChallengesPageProps) {
  // Navigation / View state
  const [selectedChallengeId, setSelectedChallengeId] = useState<string | null>(initialChallengeId || null);
  const [activeTab, setActiveTab] = useState<'discover' | 'mine' | 'created'>('discover');

  const selectChallenge = useCallback((id: string | null) => {
    setSelectedChallengeId(id);
    if (id) {
      setDetailTab('today');
      onNavigate(`/challenges/${id}`);
    } else {
      onNavigate('/challenges');
    }
  }, [onNavigate]);

  useEffect(() => {
    if (initialChallengeId !== undefined) {
      setSelectedChallengeId(initialChallengeId || null);
    }
  }, [initialChallengeId]);

  // Discover list state
  const [discoverList, setDiscoverList] = useState<ChallengeItem[]>([]);
  const [discoverCursor, setDiscoverCursor] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingDiscover, setLoadingDiscover] = useState(false);

  // My / Created lists state
  const [myList, setMyList] = useState<ChallengeItem[]>([]);
  const [createdList, setCreatedList] = useState<ChallengeItem[]>([]);
  const [loadingLists, setLoadingLists] = useState(false);

  // Join by code input
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joiningByCode, setJoiningByCode] = useState(false);

  // Create Challenge Wizard state
  const [isCreatingChallenge, setIsCreatingChallenge] = useState(false);
  const [createStep, setCreateStep] = useState<1 | 2 | 3>(1);
  const [createTitle, setCreateTitle] = useState('');
  const [createDesc, setCreateDesc] = useState('');
  const [createDuration, setCreateDuration] = useState<number>(30);
  const [createStartDate, setCreateStartDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [createVisibility, setCreateVisibility] = useState<'public' | 'private'>('public');
  const [createNotesVisibility, setCreateNotesVisibility] = useState<'private' | 'everyone'>('private');
  const [createMaxParticipants, setCreateMaxParticipants] = useState<number>(500);
  const [creating, setCreating] = useState(false);
  const [createdCodeResult, setCreatedCodeResult] = useState<string | null>(null);
  const [createdChallengeId, setCreatedChallengeId] = useState<string | null>(null);

  // Single Challenge Detail View state
  const [detailData, setDetailData] = useState<ChallengeDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailTab, setDetailTab] = useState<'today' | 'days' | 'members' | 'leaderboard' | 'manage'>('today');
  const [selectedDayNumber, setSelectedDayNumber] = useState<number>(1);

  // Enrolled members state
  const [membersData, setMembersData] = useState<ChallengeMembersResponse | null>(null);
  const [loadingMembers, setLoadingMembers] = useState(false);

  // Leaderboard in detail view
  const [leaderboardRows, setLeaderboardRows] = useState<ChallengeLeaderboardRow[]>([]);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(false);

  // Manage tab: Progress matrix
  const [progressMatrix, setProgressMatrix] = useState<{ days: any[]; participants: any[]; progressMatrix: Record<string, any> } | null>(null);
  const [loadingMatrix, setLoadingMatrix] = useState(false);

  // Simple 4-Field Task Planner state
  const [newDayNumber, setNewDayNumber] = useState<number>(2);
  const [newDayTitle, setNewDayTitle] = useState('');
  const [newDayAnnouncement, setNewDayAnnouncement] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskUrl, setNewTaskUrl] = useState('');
  const [newTaskInfo, setNewTaskInfo] = useState('');
  const [newTaskMinutes, setNewTaskMinutes] = useState<string>('30');
  const [addingTask, setAddingTask] = useState(false);
  const [bulkText, setBulkText] = useState('');

  // Start Date inline editing state
  const [editingStartDate, setEditingStartDate] = useState(false);
  const [tempStartDate, setTempStartDate] = useState('');
  const [savingStartDate, setSavingStartDate] = useState(false);

  // Challenge Day Social Share Modal state
  const [sharingDayModal, setSharingDayModal] = useState(false);

  /* ─── API Helper ───────────────────────────────────────────────────────── */
  const apiCall = useCallback(async <T,>(path: string, options: RequestInit = {}): Promise<T> => {
    const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const url = path.startsWith('http://') || path.startsWith('https://')
      ? path
      : apiBase ? `${apiBase}${cleanPath}` : cleanPath;

    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed.');
    return data as T;
  }, [token]);

  /* ─── Load Feeds ───────────────────────────────────────────────────────── */
  const loadDiscover = useCallback(async (isLoadMore = false) => {
    setLoadingDiscover(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (isLoadMore && discoverCursor) params.set('cursor', discoverCursor);
      params.set('limit', '10');

      const data = await apiCall<{ challenges: ChallengeItem[]; nextCursor: string | null }>(
        `/api/challenges/public?${params.toString()}`
      );
      if (isLoadMore) {
        setDiscoverList((prev) => [...prev, ...data.challenges]);
      } else {
        setDiscoverList(data.challenges);
      }
      setDiscoverCursor(data.nextCursor);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not load challenges feed.');
    } finally {
      setLoadingDiscover(false);
    }
  }, [apiCall, searchQuery, discoverCursor, onError]);

  const loadMyAndCreated = useCallback(async () => {
    setLoadingLists(true);
    try {
      const [mineRes, createdRes] = await Promise.all([
        apiCall<{ challenges: ChallengeItem[] }>('/api/challenges/mine'),
        apiCall<{ challenges: ChallengeItem[] }>('/api/challenges/created'),
      ]);
      setMyList(mineRes.challenges || []);
      setCreatedList(createdRes.challenges || []);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not load your challenges.');
    } finally {
      setLoadingLists(false);
    }
  }, [apiCall, onError]);

  useEffect(() => {
    if (!selectedChallengeId) {
      if (activeTab === 'discover') void loadDiscover();
      else void loadMyAndCreated();
    }
  }, [selectedChallengeId, activeTab, loadDiscover, loadMyAndCreated]);

  /* ─── Load Challenge Detail ────────────────────────────────────────────── */
  const loadChallengeDetail = useCallback(async (id: string, preserveSelectedDay: boolean = false) => {
    setLoadingDetail(true);
    try {
      const data = await apiCall<ChallengeDetailResponse>(`/api/challenges/${id}`);
      setDetailData(data);
      if (!preserveSelectedDay) {
        setSelectedDayNumber(data.currentDayNumber || 1);
      }
      setNewDayNumber((data.days?.length || 1) + 1);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Challenge not found or private.');
      selectChallenge(null);
    } finally {
      setLoadingDetail(false);
    }
  }, [apiCall, onError, selectChallenge]);

  useEffect(() => {
    if (selectedChallengeId) {
      void loadChallengeDetail(selectedChallengeId);
    }
  }, [selectedChallengeId, loadChallengeDetail]);

  /* ─── Load Leaderboard for Detail ──────────────────────────────────────── */
  const loadLeaderboardData = useCallback(async (id: string) => {
    setLoadingLeaderboard(true);
    try {
      const data = await apiCall<{ leaderboard: ChallengeLeaderboardRow[] }>(`/api/challenges/${id}/leaderboard`);
      setLeaderboardRows(data.leaderboard || []);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not load leaderboard.');
    } finally {
      setLoadingLeaderboard(false);
    }
  }, [apiCall, onError]);

  useEffect(() => {
    if (selectedChallengeId && detailTab === 'leaderboard') {
      void loadLeaderboardData(selectedChallengeId);
    }
  }, [selectedChallengeId, detailTab, loadLeaderboardData]);

  /* ─── Load Enrolled Members ────────────────────────────────────────────── */
  const loadMembersData = useCallback(async (id: string) => {
    setLoadingMembers(true);
    try {
      const data = await apiCall<ChallengeMembersResponse>(`/api/challenges/${id}/participants`);
      setMembersData(data);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not load members list.');
    } finally {
      setLoadingMembers(false);
    }
  }, [apiCall, onError]);

  useEffect(() => {
    if (selectedChallengeId && (detailTab === 'members' || detailTab === 'manage')) {
      void loadMembersData(selectedChallengeId);
    }
  }, [selectedChallengeId, detailTab, loadMembersData]);

  /* ─── Ban / Remove Member (Organizer Only) ──────────────────────────────── */
  const handleRemoveMember = async (targetUserId: string, targetName: string) => {
    if (!selectedChallengeId) return;
    if (!window.confirm(`Are you sure you want to ban/remove "${targetName}" from this challenge? They will lose access immediately.`)) {
      return;
    }
    try {
      const res = await apiCall<{ message: string }>(`/api/challenges/${selectedChallengeId}/participants/${targetUserId}`, {
        method: 'DELETE',
      });
      onMessage(res.message);
      void loadMembersData(selectedChallengeId);
      void loadChallengeDetail(selectedChallengeId);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not remove member.');
    }
  };

  /* ─── Load Progress Matrix for Manage ──────────────────────────────────── */
  const loadMatrixData = useCallback(async (id: string) => {
    setLoadingMatrix(true);
    try {
      const data = await apiCall<{ days: any[]; participants: any[]; progressMatrix: Record<string, any> }>(
        `/api/challenges/${id}/progress`
      );
      setProgressMatrix(data);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not load progress matrix.');
    } finally {
      setLoadingMatrix(false);
    }
  }, [apiCall, onError]);

  useEffect(() => {
    if (selectedChallengeId && detailTab === 'manage') {
      void loadMatrixData(selectedChallengeId);
    }
  }, [selectedChallengeId, detailTab, loadMatrixData]);

  /* ─── Join By Code ─────────────────────────────────────────────────────── */
  const handleJoinByCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!joinCodeInput.trim()) return;
    setJoiningByCode(true);
    try {
      const res = await apiCall<{ message: string; challengeId: string }>('/api/challenges/join', {
        method: 'POST',
        body: JSON.stringify({ code: joinCodeInput.trim() }),
      });
      onMessage(res.message);
      setJoinCodeInput('');
      selectChallenge(res.challengeId);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Invalid code or join failed.');
    } finally {
      setJoiningByCode(false);
    }
  };

  /* ─── One-Click Join Public ────────────────────────────────────────────── */
  const handleOneClickJoin = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      const res = await apiCall<{ message: string }>(`/api/challenges/${id}/join`, { method: 'POST' });
      onMessage(res.message);
      selectChallenge(id);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not join challenge.');
    }
  };

  /* ─── Create Challenge Multi-step ──────────────────────────────────────── */
  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!createTitle.trim()) {
      onError('Title is required.');
      return;
    }
    setCreating(true);
    try {
      const res = await apiCall<{ challenge: ChallengeItem }>('/api/challenges', {
        method: 'POST',
        body: JSON.stringify({
          title: createTitle.trim(),
          description: createDesc.trim(),
          durationDays: Number(createDuration),
          startDate: createStartDate,
          visibility: createVisibility,
          notesVisibility: createNotesVisibility,
          maxParticipants: Number(createMaxParticipants),
        }),
      });
      onMessage('Challenge created successfully!');
      setCreatedCodeResult(res.challenge.join_code || null);
      setCreatedChallengeId(res.challenge.id);
      setCreateStep(3);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not create challenge.');
    } finally {
      setCreating(false);
    }
  };

  /* ─── Optimistic Sub-200ms Task Check-in ────────────────────────────────── */
  const handleCheckin = async (
    task: ChallengeTask,
    newStatus: 'pending' | 'done' | 'partial' | 'not_done',
    newPartialPct = 0,
    newNote = task.my_note || ''
  ) => {
    if (!selectedChallengeId || !detailData) return;

    // Snapshot for optimistic rollback
    const previousDetail = detailData;

    // 1. Immediate optimistic UI update (<5ms)
    setDetailData((prev) => {
      if (!prev) return prev;
      const updatedDays = prev.days.map((day) => ({
        ...day,
        tasks: day.tasks.map((t) => {
          if (t.id === task.id) {
            return {
              ...t,
              my_status: newStatus,
              my_partial_pct: newStatus === 'done' ? 100 : newStatus === 'partial' ? newPartialPct : 0,
              my_note: newNote,
            };
          }
          return t;
        }),
      }));

      // Recompute stats
      let completedSoFar = 0;
      let totalTasksSoFar = 0;
      for (const d of updatedDays) {
        if (d.day_number <= prev.currentDayNumber) {
          for (const t of d.tasks) {
            totalTasksSoFar++;
            if (t.my_status === 'done') completedSoFar += 1;
            else if (t.my_status === 'partial') completedSoFar += (t.my_partial_pct || 0) / 100;
          }
        }
      }
      const progressSoFar = totalTasksSoFar > 0 ? Math.round((completedSoFar / totalTasksSoFar) * 100) : 0;

      return {
        ...prev,
        days: updatedDays,
        stats: {
          ...prev.stats,
          progressSoFar,
          completedSoFar,
        },
      };
    });

    // 2. Perform background server sync
    try {
      await apiCall(`/api/challenges/${selectedChallengeId}/tasks/${task.id}/checkin`, {
        method: 'PUT',
        body: JSON.stringify({
          status: newStatus,
          partialPct: newStatus === 'done' ? 100 : newStatus === 'partial' ? newPartialPct : 0,
          note: newNote,
        }),
      });
    } catch (err) {
      // Rollback on failure
      setDetailData(previousDetail);
      onError(err instanceof Error ? err.message : 'Check-in failed. Please try again.');
    }
  };

  /* ─── Update Start Date (Organizer) ────────────────────────────────────── */
  const handleUpdateStartDate = async (newStartDate: string) => {
    if (!selectedChallengeId || !newStartDate) return;
    setSavingStartDate(true);
    try {
      await apiCall(`/api/challenges/${selectedChallengeId}`, {
        method: 'PATCH',
        body: JSON.stringify({ startDate: newStartDate }),
      });
      onMessage(`Challenge start date updated to ${newStartDate}. All days updated onwards.`);
      setEditingStartDate(false);
      void loadChallengeDetail(selectedChallengeId, true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not update start date.');
    } finally {
      setSavingStartDate(false);
    }
  };

  /* ─── Plan Task for Selected Day (4 Fields Only) ───────────────────────── */
  const handlePlanTaskSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const title = newTaskTitle.trim();
    if (!selectedChallengeId || !title) {
      onError('Task / Problem Name is required.');
      return;
    }

    const trimmedUrl = newTaskUrl.trim();
    let normalizedUrl: string | undefined = undefined;
    if (trimmedUrl) {
      normalizedUrl = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmedUrl)
        ? trimmedUrl
        : `https://${trimmedUrl}`;
    }

    setAddingTask(true);
    try {
      await apiCall<{ task: ChallengeTask }>(
        `/api/challenges/${selectedChallengeId}/days-by-number/${selectedDayNumber}/tasks`,
        {
          method: 'POST',
          body: JSON.stringify({
            title,
            description: newTaskInfo.trim(),
            linkUrl: normalizedUrl,
            linkLabel: normalizedUrl ? 'Problem Link' : undefined,
            estMinutes: parseInt(newTaskMinutes, 10) || 30,
          }),
        }
      );
      onMessage(`Task "${title}" added to Day ${selectedDayNumber}!`);
      setNewTaskTitle('');
      setNewTaskUrl('');
      setNewTaskInfo('');
      setNewTaskMinutes('30');
      void loadChallengeDetail(selectedChallengeId, true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not add task.');
    } finally {
      setAddingTask(false);
    }
  };

  /* ─── Bulk Add Tasks (Organizer) ───────────────────────────────────────── */
  const handleBulkAdd = async (dayNumber: number) => {
    if (!selectedChallengeId || !bulkText.trim()) return;
    try {
      let targetDayId = detailData?.days.find((x) => x.day_number === dayNumber)?.id;
      if (!targetDayId) {
        const createRes = await apiCall<{ day: { id: string } }>(
          `/api/challenges/${selectedChallengeId}/days`,
          {
            method: 'POST',
            body: JSON.stringify({
              dayNumber,
              title: `Day ${dayNumber}`,
            }),
          }
        );
        targetDayId = createRes.day.id;
      }

      const res = await apiCall<{ addedCount: number }>(
        `/api/challenges/${selectedChallengeId}/days/${targetDayId}/tasks/bulk`,
        {
          method: 'POST',
          body: JSON.stringify({ rawLines: bulkText.trim() }),
        }
      );
      onMessage(`Added ${res.addedCount} task(s) to Day ${dayNumber}.`);
      setBulkText('');
      void loadChallengeDetail(selectedChallengeId);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not bulk add tasks.');
    }
  };

  /* ─── Add Day (Organizer) ──────────────────────────────────────────────── */
  const handleAddDay = async () => {
    if (!selectedChallengeId) return;
    try {
      await apiCall(`/api/challenges/${selectedChallengeId}/days`, {
        method: 'POST',
        body: JSON.stringify({
          dayNumber: newDayNumber,
          title: newDayTitle.trim() || `Day ${newDayNumber}`,
          announcement: newDayAnnouncement.trim(),
        }),
      });
      onMessage(`Day ${newDayNumber} added.`);
      setNewDayTitle('');
      setNewDayAnnouncement('');
      void loadChallengeDetail(selectedChallengeId);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not add day.');
    }
  };

  /* ─── Duplicate Day (Organizer) ────────────────────────────────────────── */
  const handleDuplicateDay = async (dayId: string, targetDay: number) => {
    if (!selectedChallengeId) return;
    try {
      await apiCall(`/api/challenges/${selectedChallengeId}/days/${dayId}/duplicate`, {
        method: 'POST',
        body: JSON.stringify({ targetDayNumber: targetDay }),
      });
      onMessage(`Day duplicated to Day ${targetDay}.`);
      void loadChallengeDetail(selectedChallengeId);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not duplicate day.');
    }
  };

  /* ─── Delete Task (Organizer) ──────────────────────────────────────────── */
  const handleDeleteTask = async (taskId: string) => {
    if (!selectedChallengeId) return;
    try {
      // Check checkins count first
      const countRes = await apiCall<{ checkinCount: number }>(
        `/api/challenges/${selectedChallengeId}/tasks/${taskId}/checkins-count`
      );
      if (countRes.checkinCount > 0) {
        if (!window.confirm(`Warning: ${countRes.checkinCount} participant(s) have check-ins on this task. Delete anyway?`)) {
          return;
        }
      } else {
        if (!window.confirm('Delete this task?')) return;
      }
      await apiCall(`/api/challenges/${selectedChallengeId}/tasks/${taskId}`, { method: 'DELETE' });
      onMessage('Task deleted.');
      void loadChallengeDetail(selectedChallengeId, true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not delete task.');
    }
  };

  /* ─── Regenerate Code (Organizer) ──────────────────────────────────────── */
  const handleRegenerateCode = async () => {
    if (!selectedChallengeId) return;
    if (!window.confirm('Regenerate code? The previous join code will immediately be invalidated.')) return;
    try {
      const res = await apiCall<{ joinCode: string }>(`/api/challenges/${selectedChallengeId}/regenerate-code`, {
        method: 'POST',
      });
      onMessage(`New code generated: ${res.joinCode}`);
      void loadChallengeDetail(selectedChallengeId);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not regenerate code.');
    }
  };

  /* ─── Leave Challenge ──────────────────────────────────────────────────── */
  const handleLeaveChallenge = async () => {
    if (!selectedChallengeId) return;
    if (!window.confirm('Leave this challenge? Your progress will be saved if you rejoin later.')) return;
    try {
      const res = await apiCall<{ message: string }>(`/api/challenges/${selectedChallengeId}/leave`, {
        method: 'POST',
      });
      onMessage(res.message);
      selectChallenge(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not leave challenge.');
    }
  };

  /* ─── Optional Feature: Copy Today's Tasks to Daily Planner ─────────────── */
  const handleCopyTasksToPlanner = async () => {
    if (!selectedChallengeId || !detailData) return;
    const currentDay = detailData.days.find((d) => d.day_number === detailData.currentDayNumber);
    if (!currentDay || !currentDay.tasks.length) {
      onMessage('No tasks on today’s challenge day to copy.');
      return;
    }

    try {
      const todayDate = new Date().toISOString().slice(0, 10);
      let copied = 0;
      for (const t of currentDay.tasks) {
        const noteWithLink = [
          t.description,
          t.link_url ? `Resource: ${t.link_url}` : '',
          `From Challenge: ${detailData.challenge.title} (Day ${currentDay.day_number})`,
        ].filter(Boolean).join('\n');

        await apiCall(`/api/plans/${todayDate}/tasks`, {
          method: 'POST',
          body: JSON.stringify({
            title: t.title,
            notes: noteWithLink,
            estimatedMinutes: t.est_minutes || 30,
          }),
        });
        copied++;
      }
      onMessage(`Copied ${copied} challenge task(s) directly into your Daily Planner!`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not copy tasks to planner.');
    }
  };

  /* ──────────────────────────────────────────────────────────────────────────
     RENDER: SINGLE CHALLENGE DETAIL VIEW
     ────────────────────────────────────────────────────────────────────────── */
  if (selectedChallengeId && loadingDetail && !detailData) {
    return (
      <div className="challenge-detail-view" style={{ padding: 40, textAlign: 'center' }}>
        <div className="loading-lines"><i /><i /><i /></div>
        <p style={{ marginTop: 16, color: 'var(--ink-4)' }}>Loading challenge details...</p>
      </div>
    );
  }

  if (selectedChallengeId && detailData) {
    const { challenge, days, currentDayNumber, stats } = detailData;
    const isOrganizer = challenge.is_organizer;
    const isJoined = challenge.is_joined;
    const activeDay = days.find((d) => d.day_number === selectedDayNumber);
    const selectedDayDate = formatChallengeDayDate(challenge.start_date, selectedDayNumber);

    return (
      <div className="challenge-detail-view">
        {/* Back Button */}
        <button
          type="button"
          className="text-button"
          onClick={() => selectChallenge(null)}
          style={{ width: 'fit-content' }}
        >
          <IconComponent name="arrow" size={13} style={{ transform: 'rotate(180deg)' }} /> Back to all Challenges
        </button>

        {/* Challenge Header Card */}
        <div className="challenge-detail-header">
          <div className="challenge-detail-top">
            <div className="challenge-detail-title-group">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className={`challenge-badge ${challenge.status}`}>{challenge.status}</span>
                <span className={`challenge-badge ${challenge.visibility}`}>{challenge.visibility}</span>
                {isOrganizer && <span className="challenge-badge organizer">Organizer</span>}
              </div>
              <h1>{challenge.title}</h1>
              <div className="challenge-card-author-row" style={{ margin: '4px 0 10px' }}>
                <span className="author-tag-prefix">Author:</span>
                <strong className="author-tag-name">{challenge.organizer_name || challenge.organizer_username}</strong>
                {challenge.organizer_username && (
                  <span className="author-tag-handle">(@{challenge.organizer_username})</span>
                )}
              </div>
              <p className="challenge-detail-desc">{challenge.description || 'No description provided.'}</p>
              <div className="challenge-meta-row" style={{ marginTop: 10 }}>
                <span className="challenge-meta-item">
                  <IconComponent name="calendar" size={13} />
                  <span>Starts <strong>{dateLabel(challenge.start_date)}</strong> · {challenge.duration_days} Days</span>
                </span>
                <span className="challenge-meta-item">
                  <IconComponent name="users" size={13} />
                  <span><strong>{challenge.participant_count}</strong> enrolled (max {challenge.max_participants})</span>
                </span>
              </div>
            </div>

            {/* Actions: Join / Leave / Code */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 10 }}>
              {isOrganizer && challenge.join_code && (
                <div className="challenge-join-code-pill" title="Private Join Code for Organizer to Share">
                  <span>CODE: {challenge.join_code}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(challenge.join_code!);
                      onMessage('Join code copied to clipboard!');
                    }}
                    title="Copy Code"
                  >
                    <IconComponent name="copy" size={14} />
                  </button>
                </div>
              )}

              {!isJoined && (
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => handleOneClickJoin(challenge.id)}
                >
                  <IconComponent name="plus" size={14} /> Join Challenge
                </button>
              )}

              {isJoined && !isOrganizer && (
                <button
                  type="button"
                  className="text-button"
                  onClick={handleLeaveChallenge}
                  style={{ color: 'var(--red, #ef4444)' }}
                >
                  Leave challenge
                </button>
              )}
            </div>
          </div>

          {/* Superbike Progress Bar */}
          <div className="challenge-progress-section">
            <div className="challenge-progress-labels">
              <span>Day {currentDayNumber} of {challenge.duration_days}</span>
              <span>Overall: <strong>{stats.progressSoFar}% completed so far</strong></span>
            </div>
            <div className="hero-prog-bar-container" style={{ margin: '14px 0 4px' }}>
              <div className="hero-prog-bar">
                <div className="hero-prog-bar-fill" style={{ width: `${stats.progressSoFar}%` }} />
              </div>
              <SuperbikeComponent
                progressPercent={stats.progressSoFar}
                alwaysOn={false}
                carTheme="emerald"
                label="Challenge Racer"
              />
            </div>
          </div>
        </div>

        {/* Detail Tabs Bar */}
        <div className="challenges-tabs-bar">
          <button
            type="button"
            className={`challenges-tab-btn ${detailTab === 'today' ? 'active' : ''}`}
            onClick={() => {
              setDetailTab('today');
              setSelectedDayNumber(currentDayNumber);
            }}
          >
            <IconComponent name="spark" size={14} />
            <span>Today's Tasks</span>
          </button>

          <button
            type="button"
            className={`challenges-tab-btn ${detailTab === 'days' ? 'active' : ''}`}
            onClick={() => setDetailTab('days')}
          >
            <IconComponent name="calendar" size={14} />
            <span>All Days ({days.length})</span>
          </button>

          <button
            type="button"
            className={`challenges-tab-btn ${detailTab === 'members' ? 'active' : ''}`}
            onClick={() => setDetailTab('members')}
          >
            <IconComponent name="users" size={14} />
            <span>Enrolled Members ({membersData?.totalMembers ?? challenge.participant_count ?? 1})</span>
          </button>

          <button
            type="button"
            className={`challenges-tab-btn ${detailTab === 'leaderboard' ? 'active' : ''}`}
            onClick={() => setDetailTab('leaderboard')}
          >
            <IconComponent name="trophy" size={14} />
            <span>Leaderboard</span>
          </button>

          {isOrganizer && (
            <button
              type="button"
              className={`challenges-tab-btn ${detailTab === 'manage' ? 'active' : ''}`}
              onClick={() => setDetailTab('manage')}
            >
              <IconComponent name="edit" size={14} />
              <span>Manage Challenge</span>
            </button>
          )}
        </div>

        {/* Tab Content: Daily Curriculum & Tasks */}
        {(detailTab === 'today' || detailTab === 'days') && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* 1. Day Selector Toggle Panel */}
            <div className="challenge-day-picker-panel">
              <div className="day-picker-header">
                <div className="day-picker-title">
                  <div className="eyebrow"><span className="eyebrow-dot" />DAILY SPRINT CURRICULUM</div>
                  <h3>Select Challenge Day</h3>
                </div>

                {/* Challenge Start Date Widget & Planning Onwards */}
                <div className="challenge-start-date-widget">
                  <span className="start-date-label">Start Date:</span>
                  {isOrganizer ? (
                    editingStartDate ? (
                      <div className="start-date-input-group">
                        <input
                          type="date"
                          className="clean-date-input"
                          value={tempStartDate || challenge.start_date}
                          onChange={(e) => setTempStartDate(e.target.value)}
                        />
                        <button
                          type="button"
                          className="primary-button-sm"
                          onClick={() => handleUpdateStartDate(tempStartDate || challenge.start_date)}
                          disabled={savingStartDate}
                        >
                          {savingStartDate ? 'Saving...' : 'Save'}
                        </button>
                        <button
                          type="button"
                          className="secondary-button-sm"
                          onClick={() => setEditingStartDate(false)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="start-date-badge-btn"
                        onClick={() => {
                          setTempStartDate(challenge.start_date);
                          setEditingStartDate(true);
                        }}
                        title="Click to edit Start Date and recalculate all days onwards"
                      >
                        <span>{challenge.start_date}</span>
                        <IconComponent name="edit" size={12} />
                      </button>
                    )
                  ) : (
                    <span className="start-date-badge">{challenge.start_date}</span>
                  )}
                </div>

                {/* Day Select Dropdown for fast jumping */}
                <div className="day-picker-dropdown-wrap">
                  <label htmlFor="day-jump-select">Jump to Day:</label>
                  <select
                    id="day-jump-select"
                    className="day-jump-select"
                    value={selectedDayNumber}
                    onChange={(e) => setSelectedDayNumber(Number(e.target.value))}
                  >
                    {Array.from({ length: challenge.duration_days }, (_, i) => i + 1).map((dayNum) => {
                      const dayTasksCount = days.find((d) => d.day_number === dayNum)?.tasks?.length ?? 0;
                      const isToday = dayNum === currentDayNumber;
                      const { label: dateLabel } = formatChallengeDayDate(challenge.start_date, dayNum);
                      return (
                        <option key={dayNum} value={dayNum}>
                          Day {dayNum} ({dateLabel}) {isToday ? "· TODAY'S TARGET" : ''} {dayTasksCount > 0 ? `· ${dayTasksCount} task(s)` : '· Empty'}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {/* Horizontal Segmented Day Toggle Pills */}
              <div className="challenge-days-selector-bar">
                {Array.from({ length: challenge.duration_days }, (_, i) => i + 1).map((dayNum) => {
                  const isSelected = selectedDayNumber === dayNum;
                  const isToday = currentDayNumber === dayNum;
                  const dayData = days.find((d) => d.day_number === dayNum);
                  const taskCount = dayData?.tasks?.length || 0;
                  const { label: dateLabel } = formatChallengeDayDate(challenge.start_date, dayNum);

                  return (
                    <button
                      key={dayNum}
                      type="button"
                      className={`challenge-day-pill-btn ${isSelected ? 'active' : ''} ${isToday ? 'today-highlight' : ''}`}
                      onClick={() => setSelectedDayNumber(dayNum)}
                    >
                      <div className="pill-top-row">
                        <span className="pill-day-num">Day {dayNum}</span>
                        {isToday && <span className="pill-today-tag">TODAY</span>}
                      </div>
                      <div className="pill-date-sub">{dateLabel}</div>
                      <span className="pill-task-badge">
                        {taskCount > 0 ? `${taskCount} task${taskCount !== 1 ? 's' : ''}` : 'No tasks'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Sequenced Tasks on the Selected Day */}
            <div className="challenge-day-card">
              <div className="challenge-day-card-header">
                <div>
                  <div className="eyebrow">
                    <span className="eyebrow-dot" />
                    {selectedDayNumber === currentDayNumber ? "🎯 TODAY'S TARGET · " : ''}
                    DAY {selectedDayNumber} OF {challenge.duration_days} ({selectedDayDate.full})
                  </div>
                  <h2 style={{ margin: '4px 0', fontSize: 18, color: 'var(--ink)' }}>
                    {activeDay?.title || `Day ${selectedDayNumber}`} Tasks
                  </h2>
                  {activeDay?.announcement && (
                    <div className="challenge-announcement-box">
                      📢 {activeDay.announcement}
                    </div>
                  )}
                </div>

                {/* Actions: Share Today's Log Card & Add to Planner */}
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="primary-button small-primary"
                    onClick={() => setSharingDayModal(true)}
                    title="Export or share an aesthetic daily mission card on Twitter (X) and LinkedIn"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <IconComponent name="spark" size={13} />
                    <span>Share Today's Log</span>
                  </button>

                  <button
                    type="button"
                    className="subtle-button"
                    onClick={handleCopyTasksToPlanner}
                    title="Copy all tasks of this day into your personal Daily Planner"
                  >
                    <IconComponent name="copy" size={13} /> Add to my planner
                  </button>
                </div>
              </div>

              {/* Share Today's Log Modal */}
              {sharingDayModal && activeDay && (
                <div className="challenge-share-modal-overlay" onClick={() => setSharingDayModal(false)}>
                  <div className="challenge-share-modal-content" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="challenge-share-modal-close"
                      onClick={() => setSharingDayModal(false)}
                      aria-label="Close"
                    >
                      ✕
                    </button>
                    <ShareStudioWidget
                      data={{
                        title: `${challenge.title} · Day ${selectedDayNumber}`,
                        eyebrow: `DAY ${selectedDayNumber} OF ${challenge.duration_days} MISSION LOG`,
                        dateFormatted: selectedDayDate.full,
                        completedCount: (activeDay.tasks || []).filter((t) => t.my_status === 'done').length,
                        totalCount: (activeDay.tasks || []).length,
                        plannedMinutes: (activeDay.tasks || []).reduce((sum, t) => sum + (t.est_minutes || 0), 0),
                        completedMinutes: (activeDay.tasks || []).reduce((sum, t) => {
                          if (t.my_status === 'done') return sum + (t.est_minutes || 0);
                          if (t.my_status === 'partial') return sum + Math.round((t.est_minutes || 60) * ((t.my_partial_pct || 50) / 100));
                          return sum;
                        }, 0),
                        tasks: (activeDay.tasks || []).map((t) => {
                          const isDone = t.my_status === 'done';
                          const isPart = t.my_status === 'partial';
                          const est = t.est_minutes || undefined;
                          const act = isDone ? est : isPart ? Math.round((t.est_minutes || 60) * ((t.my_partial_pct || 50) / 100)) : undefined;
                          return {
                            title: t.title,
                            status: isDone ? 'completed' : isPart ? 'partial' : 'pending',
                            progressPercent: isDone ? 100 : isPart ? (t.my_partial_pct || 50) : 0,
                            durationMinutes: t.est_minutes || undefined,
                            estimatedMinutes: est,
                            actualMinutes: act,
                          };
                        }),
                        challengeTitle: challenge.title,
                        dayNumber: selectedDayNumber,
                        totalDays: challenge.duration_days,
                        authorName: challenge.organizer_name || 'Participant',
                      }}
                      authorFullName={challenge.organizer_name || 'Participant'}
                      onMessage={onMessage}
                      onError={onError}
                    />
                  </div>
                </div>
              )}

              {/* Tasks List Sequenced One by One Below Each Other */}
              <div className="challenge-tasks-sequence">
                {activeDay && activeDay.tasks && activeDay.tasks.length > 0 ? (
                  activeDay.tasks.map((task, idx) => {
                    const isComplete = task.my_status === 'done';
                    const isPartial = task.my_status === 'partial';

                    return (
                      <div
                        key={task.id}
                        className={`challenge-task-card ${isComplete ? 'task-completed' : ''}`}
                      >
                        {/* Sequence number badge: #1, #2, etc */}
                        <div className="task-seq-badge">#{idx + 1}</div>

                        {/* Status toggle checkbox */}
                        <button
                          type="button"
                          className={`check-box ${isComplete ? 'checked' : ''}`}
                          onClick={() => handleCheckin(task, isComplete ? 'not_done' : 'done', 100)}
                          title={isComplete ? 'Mark undone' : 'Mark done'}
                        >
                          <IconComponent name="check" size={12} />
                        </button>

                        <div className="task-main-content">
                          <div className="task-title-line">
                            <strong className="task-title-text">{task.title}</strong>
                            {task.est_minutes && (
                              <span className="task-est-badge">
                                <IconComponent name="clock" size={11} /> {task.est_minutes} mins
                              </span>
                            )}
                            {isPartial && (
                              <span className="task-est-badge partial-time-badge" style={{ color: '#fbbf24', background: 'rgba(245, 158, 11, 0.15)' }}>
                                ⏱ {fmtMinutes(Math.round((task.est_minutes || 60) * ((task.my_partial_pct || 50) / 100)))} of {task.est_minutes || 60}m ({task.my_partial_pct || 50}%)
                              </span>
                            )}
                          </div>

                          {/* Problem link & Additional Info */}
                          <div className="task-links-row">
                            {task.link_url && (
                              <a
                                href={task.link_url}
                                target="_blank"
                                rel="noopener noreferrer nofollow"
                                className="task-external-pill problem-link-pill"
                                title="Open Problem Link"
                              >
                                <IconComponent name="external" size={12} />
                                <span>{task.link_label || 'Problem Link'}</span>
                              </a>
                            )}

                            {task.description && (
                              isValidHttpUrl(task.description) ? (
                                <a
                                  href={task.description}
                                  target="_blank"
                                  rel="noopener noreferrer nofollow"
                                  className="task-external-pill resource-link-pill"
                                  title="Open Resource Link"
                                >
                                  <IconComponent name="spark" size={12} />
                                  <span>Resource Link</span>
                                </a>
                              ) : (
                                <span className="task-info-snippet">
                                  ℹ️ {task.description}
                                </span>
                              )
                            )}
                          </div>

                          {/* Participant Note & Partial Percentage */}
                          <div className="task-checkin-bar">
                            <input
                              type="text"
                              className="challenge-task-note-input"
                              placeholder="Add private note for this check-in..."
                              defaultValue={task.my_note || ''}
                              onBlur={(e) => {
                                if (e.target.value !== (task.my_note || '')) {
                                  handleCheckin(task, task.my_status || 'pending', task.my_partial_pct || 0, e.target.value);
                                }
                              }}
                            />
                            <div className="challenge-partial-chip-group">
                              <span className="partial-group-label">Partial:</span>
                              {[25, 50, 75, 90].map((pctVal) => {
                                const isCurrent = isPartial && (task.my_partial_pct || 50) === pctVal;
                                const est = task.est_minutes || 60;
                                const hrsLabel = fmtMinutes(Math.round((est * pctVal) / 100));
                                return (
                                  <button
                                    key={pctVal}
                                    type="button"
                                    className={`challenge-partial-chip ${isCurrent ? 'active' : ''}`}
                                    onClick={() => handleCheckin(task, isCurrent ? 'pending' : 'partial', pctVal)}
                                    title={`Set ${pctVal}% progress (${hrsLabel} added to study hours)`}
                                  >
                                    <span>{pctVal}%</span>
                                    {task.est_minutes ? <small>{hrsLabel}</small> : null}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {/* Delete Task Button (Organizer Only) */}
                        {isOrganizer && (
                          <button
                            type="button"
                            className="task-delete-btn"
                            onClick={() => void handleDeleteTask(task.id)}
                            title="Delete task (Organizer)"
                          >
                            <IconComponent name="trash" size={14} />
                          </button>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div className="empty-day-tasks-box">
                    <IconComponent name="calendar" size={24} />
                    <p>No tasks planned for Day {selectedDayNumber} yet.</p>
                    {isOrganizer && (
                      <small>Fill in the 4 simple fields below to add the first task for Day {selectedDayNumber}.</small>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* 3. Simple 4-Field Task Planner Card (Organizer Only) */}
            {isOrganizer && (
              <div className="challenge-day-card add-task-card">
                <div className="modular-card-header">
                  <div className="modular-card-title-group">
                    <span className="card-squircle-badge"><IconComponent name="plus" size={16} /></span>
                    <div>
                      <div className="eyebrow"><span className="eyebrow-dot" />PLAN FOR DAY {selectedDayNumber} ({selectedDayDate.label})</div>
                      <h3>Add Task to Day {selectedDayNumber}</h3>
                    </div>
                  </div>
                  <span className="field-hint">Only Task Name is required</span>
                </div>

                <form onSubmit={handlePlanTaskSubmit} className="add-task-clean-form">
                  {/* Field 1: Task / Problem Name */}
                  <label className="field-label">
                    1. Task / Problem Name *
                    <input
                      type="text"
                      className="clean-input"
                      placeholder="e.g. Solve LeetCode #1 Two Sum (Only this field is required)"
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      maxLength={120}
                      required
                    />
                  </label>

                  <div className="add-task-grid-row">
                    {/* Field 2: Problem Link (Optional) */}
                    <label className="field-label">
                      2. Problem Link (optional)
                      <input
                        type="text"
                        className="clean-input"
                        placeholder="e.g. leetcode.com/problems/... (optional)"
                        value={newTaskUrl}
                        onChange={(e) => setNewTaskUrl(e.target.value)}
                      />
                    </label>

                    {/* Field 3: Resource Link / Additional Info (Optional) */}
                    <label className="field-label">
                      3. Resource Link / Additional Info (optional)
                      <input
                        type="text"
                        className="clean-input"
                        placeholder="e.g. editorial link or hint (optional)"
                        value={newTaskInfo}
                        onChange={(e) => setNewTaskInfo(e.target.value)}
                        maxLength={1000}
                      />
                    </label>

                    {/* Field 4: Estimated Time */}
                    <label className="field-label">
                      4. Estimated Time
                      <div className="minutes-input-wrap">
                        <input
                          type="number"
                          className="clean-input"
                          min={1}
                          max={1440}
                          placeholder="30"
                          value={newTaskMinutes}
                          onChange={(e) => setNewTaskMinutes(e.target.value)}
                        />
                        <span className="minutes-suffix">mins</span>
                      </div>
                    </label>
                  </div>

                  <div className="add-task-footer-bar">
                    <button
                      type="submit"
                      className="primary-button"
                      disabled={!newTaskTitle.trim() || addingTask}
                    >
                      <IconComponent name="plus" size={14} />
                      {addingTask ? 'Saving Task...' : `Add Task to Day ${selectedDayNumber}`}
                    </button>

                    <span className="add-task-hint-text">
                      Only task name is required. Links are optional and accept any format (e.g. leetcode.com/...).
                    </span>

                    <span style={{ fontSize: 12.5, color: 'var(--ink-4)', marginLeft: 'auto' }}>
                      {activeDay?.tasks ? `${activeDay.tasks.length}/10 tasks on Day ${selectedDayNumber}` : `0/10 tasks on Day ${selectedDayNumber}`}
                    </span>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* Tab Content: Enrolled Members & Moderation */}
        {detailTab === 'members' && (
          <div className="today-card">
            <div className="today-card-header">
              <div>
                <div className="eyebrow"><span className="eyebrow-dot" />COMMUNITY</div>
                <h3>Enrolled Members ({membersData?.totalMembers ?? challenge.participant_count ?? 1})</h3>
              </div>
              <span style={{ fontSize: 13, color: 'var(--ink-4)' }}>
                {isOrganizer ? 'Author Control: Track member progress and ban/remove members' : 'All active participants enrolled in this sprint'}
              </span>
            </div>

            {loadingMembers ? (
              <div className="loading-lines"><i /><i /><i /></div>
            ) : membersData && membersData.members.length > 0 ? (
              <div className="challenge-members-list">
                {membersData.members.map((member) => (
                  <div key={member.userId} className="challenge-member-row">
                    <div className="member-avatar-col">
                      <span className="member-avatar-squircle">
                        {member.fullName.charAt(0).toUpperCase()}
                      </span>
                    </div>

                    <div className="member-info-col">
                      <div className="member-name-row">
                        <strong className="member-full-name">{member.fullName}</strong>
                        <span className="member-username">@{member.username}</span>
                        {member.isOrganizer && (
                          <span className="challenge-badge organizer" style={{ padding: '2px 8px', fontSize: 11 }}>
                            Author / Organizer
                          </span>
                        )}
                      </div>
                      <div className="member-sub-info">
                        <span>Joined {dateLabel(member.joinedAt.slice(0, 10), { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                        <span>•</span>
                        <span>{member.doneTasks} task{member.doneTasks !== 1 ? 's' : ''} completed</span>
                        <span>•</span>
                        <strong style={{ color: 'var(--primary)' }}>{member.progressPct}% progress</strong>
                      </div>
                    </div>

                    {/* Member status progress pill */}
                    <div className="member-progress-col">
                      <div className="member-mini-progress-bar">
                        <div
                          className="member-mini-progress-fill"
                          style={{ width: `${Math.min(100, Math.max(0, member.progressPct))}%` }}
                        />
                      </div>
                      <span className="member-pct-label">{member.progressPct}%</span>
                    </div>

                    {/* Ban / Remove Action (Organizer Only, cannot remove self) */}
                    {isOrganizer && !member.isOrganizer && (
                      <div className="member-actions-col">
                        <button
                          type="button"
                          className="danger-button member-ban-btn"
                          onClick={() => void handleRemoveMember(member.userId, member.fullName)}
                          title="Ban or remove this participant from the challenge"
                        >
                          <IconComponent name="trash" size={12} />
                          <span>Ban / Remove</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ padding: 32, textAlign: 'center', color: 'var(--ink-4)' }}>
                No enrolled members found.
              </div>
            )}
          </div>
        )}

        {/* Tab Content: Leaderboard */}
        {detailTab === 'leaderboard' && (
          <div className="challenge-leaderboard-card">
            <div className="challenge-leaderboard-header">
              <div className="modular-card-title-group">
                <span className="card-squircle-badge"><IconComponent name="trophy" size={16} /></span>
                <div>
                  <div className="eyebrow"><span className="eyebrow-dot" />STANDINGS</div>
                  <h3>Challenge Leaderboard</h3>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 12.5, color: 'var(--ink-4)' }}>Ranked by tasks completed so far</span>
                <button
                  type="button"
                  className="secondary-button-sm"
                  onClick={() => selectedChallengeId && void loadLeaderboardData(selectedChallengeId)}
                  title="Refresh standings"
                >
                  <IconComponent name="rotate" size={12} /> Refresh
                </button>
              </div>
            </div>

            {loadingLeaderboard ? (
              <div className="loading-lines" style={{ padding: 24 }}><i /><i /><i /></div>
            ) : leaderboardRows.length === 0 ? (
              <div className="empty-day-tasks-box" style={{ padding: 40 }}>
                <IconComponent name="trophy" size={32} />
                <p>No activity recorded yet.</p>
                <span>Complete and check in on tasks to take the #1 rank!</span>
              </div>
            ) : (
              <div className="challenge-leaderboard-list">
                {leaderboardRows.map((row) => {
                  const medalClass = row.rank === 1 ? 'rank-1' : row.rank === 2 ? 'rank-2' : row.rank === 3 ? 'rank-3' : '';
                  const getInitials = (name: string) => {
                    const parts = (name || '').trim().split(/\s+/);
                    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
                    return (name || 'U').slice(0, 2).toUpperCase();
                  };

                  return (
                    <div
                      key={row.userId}
                      className={`challenge-leader-row ${row.isCurrentUser ? 'is-current-user' : ''}`}
                    >
                      {/* Rank Box */}
                      <span className={`challenge-rank-box ${medalClass}`}>
                        {row.rank === 1 ? '🥇' : row.rank === 2 ? '🥈' : row.rank === 3 ? '🥉' : `#${row.rank}`}
                      </span>

                      {/* User Avatar */}
                      <span className="challenge-leader-avatar">
                        {getInitials(row.fullName || row.username)}
                      </span>

                      {/* Participant Info */}
                      <div className="challenge-leader-user-col">
                        <div className="challenge-leader-name-row">
                          <span className="challenge-leader-fullname">{row.fullName}</span>
                          <span className="challenge-leader-username">@{row.username}</span>
                          {row.isCurrentUser && <span className="leader-you-pill">YOU</span>}
                          {row.userId === challenge.organizer_id && (
                            <span className="pill-today-tag" style={{ background: 'rgba(168, 85, 247, 0.15)', color: '#9333ea' }}>
                              ORGANIZER
                            </span>
                          )}
                        </div>

                        <div className="challenge-leader-sub-row">
                          <span className="challenge-leader-profession-pill">
                            💼 {row.profession || 'Achiever'}
                          </span>
                        </div>
                      </div>

                      {/* Progress & Stats */}
                      <div className="challenge-leader-stats-col">
                        {/* Mini Progress Bar */}
                        <div className="challenge-leader-prog-bar-wrap">
                          <div className="challenge-leader-prog-bar-track">
                            <div
                              className="challenge-leader-prog-bar-fill"
                              style={{ width: `${Math.min(100, Math.max(0, row.progressPct))}%` }}
                            />
                          </div>
                          <span className="challenge-leader-tasks-done">
                            {row.completedFraction} tasks done
                          </span>
                        </div>

                        {/* Big Percentage */}
                        <div className="challenge-leader-prog-pct">
                          {row.progressPct}%
                        </div>

                        {/* Streak Badge */}
                        {(row.streak ?? 0) > 0 && (
                          <span className="challenge-leader-streak-badge">
                            🔥 {row.streak}d streak
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab Content: Organizer Manage */}
        {detailTab === 'manage' && isOrganizer && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Manage Overview Card */}
            <div className="challenge-day-card">
              <div className="modular-card-header">
                <div className="modular-card-title-group">
                  <span className="card-squircle-badge"><IconComponent name="edit" size={16} /></span>
                  <div>
                    <div className="eyebrow"><span className="eyebrow-dot" />SETTINGS</div>
                    <h3>Organizer Controls</h3>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={handleRegenerateCode}
                >
                  <IconComponent name="rotate" size={14} /> Regenerate Join Code
                </button>

                <button
                  type="button"
                  className="secondary-button"
                  onClick={async () => {
                    const newVis = challenge.visibility === 'public' ? 'private' : 'public';
                    if (window.confirm(`Switch visibility to ${newVis}?`)) {
                      await apiCall(`/api/challenges/${challenge.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ visibility: newVis }),
                      });
                      onMessage(`Visibility changed to ${newVis}.`);
                      void loadChallengeDetail(challenge.id);
                    }
                  }}
                >
                  <IconComponent name="shield" size={14} /> Switch to {challenge.visibility === 'public' ? 'Private' : 'Public'}
                </button>

                <button
                  type="button"
                  className="secondary-button"
                  onClick={async () => {
                    const newStatus = challenge.status === 'active' ? 'closed' : 'active';
                    if (window.confirm(`Set status to ${newStatus}?`)) {
                      await apiCall(`/api/challenges/${challenge.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ status: newStatus }),
                      });
                      onMessage(`Challenge is now ${newStatus}.`);
                      void loadChallengeDetail(challenge.id);
                    }
                  }}
                >
                  <IconComponent name="close" size={14} /> {challenge.status === 'active' ? 'Close Challenge' : 'Reopen Challenge'}
                </button>

                <button
                  type="button"
                  className="danger-button"
                  onClick={async () => {
                    if (window.confirm('Delete this challenge? This permanently removes all tasks, check-ins, and participant records!')) {
                      await apiCall(`/api/challenges/${challenge.id}`, { method: 'DELETE' });
                      onMessage('Challenge deleted.');
                      selectChallenge(null);
                    }
                  }}
                >
                  <IconComponent name="trash" size={14} /> Delete Challenge
                </button>
              </div>
            </div>

            {/* Day Management & Duplication (Organizer) */}
            <div className="challenge-day-card">
              <div className="modular-card-header">
                <div className="modular-card-title-group">
                  <span className="card-squircle-badge"><IconComponent name="calendar" size={16} /></span>
                  <div>
                    <div className="eyebrow"><span className="eyebrow-dot" />DAYS & CURRICULUM</div>
                    <h3>Add or Duplicate Days</h3>
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>
                {/* Add Day Form */}
                <div className="form-stack">
                  <h4 style={{ margin: '0 0 6px', fontSize: 14 }}>Create / Customize Day</h4>
                  <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr', gap: 10 }}>
                    <label className="field-label">
                      Day #
                      <input
                        type="number"
                        min={1}
                        max={challenge.duration_days}
                        value={newDayNumber}
                        onChange={(e) => setNewDayNumber(parseInt(e.target.value, 10) || 1)}
                      />
                    </label>
                    <label className="field-label">
                      Day Title
                      <input
                        type="text"
                        placeholder={`Day ${newDayNumber}`}
                        value={newDayTitle}
                        onChange={(e) => setNewDayTitle(e.target.value)}
                        maxLength={80}
                      />
                    </label>
                  </div>
                  <label className="field-label">
                    Announcement (optional)
                    <input
                      type="text"
                      placeholder="e.g. Focus on dynamic programming today!"
                      value={newDayAnnouncement}
                      onChange={(e) => setNewDayAnnouncement(e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="primary-button"
                    style={{ width: 'fit-content' }}
                    onClick={handleAddDay}
                  >
                    <IconComponent name="plus" size={13} /> Save Day {newDayNumber}
                  </button>
                </div>

                {/* Duplicate Day Form */}
                <div className="form-stack" style={{ borderLeft: '1px solid var(--border)', paddingLeft: 20 }}>
                  <h4 style={{ margin: '0 0 6px', fontSize: 14 }}>Duplicate Day's Tasks</h4>
                  <p style={{ fontSize: 12.5, color: 'var(--ink-4)', margin: '0 0 10px' }}>
                    Copy all tasks from an existing day into a new target day number.
                  </p>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
                    <label className="field-label" style={{ flex: 1 }}>
                      Source Day
                      <select
                        id="dup-src-select"
                        defaultValue={days[0]?.day_number || 1}
                        style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--r-sm)', padding: 8, color: 'var(--ink)', width: '100%' }}
                      >
                        {days.map((d) => (
                          <option key={d.id} value={d.id}>Day {d.day_number}: {d.title}</option>
                        ))}
                      </select>
                    </label>
                    <label className="field-label" style={{ width: 90 }}>
                      Target Day #
                      <input
                        type="number"
                        id="dup-target-input"
                        min={1}
                        max={challenge.duration_days}
                        defaultValue={days.length + 1}
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    className="secondary-button"
                    style={{ width: 'fit-content', marginTop: 8 }}
                    onClick={() => {
                      const srcElem = document.getElementById('dup-src-select') as HTMLSelectElement | null;
                      const targetElem = document.getElementById('dup-target-input') as HTMLInputElement | null;
                      if (srcElem && targetElem) {
                        const targetDay = parseInt(targetElem.value, 10);
                        if (!targetDay) {
                          onError('Please provide a valid target day.');
                          return;
                        }
                        void handleDuplicateDay(srcElem.value, targetDay);
                      }
                    }}
                  >
                    <IconComponent name="copy" size={13} /> Duplicate to Target Day
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Link to Day & Task Planner */}
            <div className="challenge-day-card">
              <div className="modular-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div className="modular-card-title-group">
                  <span className="card-squircle-badge"><IconComponent name="calendar" size={16} /></span>
                  <div>
                    <div className="eyebrow"><span className="eyebrow-dot" />TASK PLANNER</div>
                    <h3>Curriculum & Day Tasks</h3>
                    <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--ink-4)' }}>
                      Plan each day's tasks with problem links, resource links, and estimated time using the simplified 4-field planner.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => setDetailTab('days')}
                  style={{ width: 'fit-content' }}
                >
                  <IconComponent name="calendar" size={14} /> Open Day Planner
                </button>
              </div>

              {/* Bulk Add Textarea */}
              <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
                <div className="eyebrow"><span className="eyebrow-dot" />BULK ADD</div>
                <h4 style={{ margin: '4px 0 8px', fontSize: 15, color: 'var(--ink)' }}>Paste Multiple Tasks (Title | URL)</h4>
                <p style={{ fontSize: 12.5, color: 'var(--ink-4)', margin: '0 0 10px' }}>
                  Targeting Day {selectedDayNumber}. Format: <code>Title | https://resource.url | Optional Label</code> (max 10 tasks/day)
                </p>
                <textarea
                  className="bulk-tasks-textarea"
                  placeholder="LeetCode #1 | https://leetcode.com/problems/two-sum | Two Sum&#10;LeetCode #20 | https://leetcode.com/problems/valid-parentheses | Valid Parentheses"
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                />
                <button
                  type="button"
                  className="secondary-button"
                  style={{ marginTop: 8 }}
                  onClick={() => handleBulkAdd(selectedDayNumber)}
                >
                  Bulk Add to Day {selectedDayNumber}
                </button>
              </div>
            </div>

            {/* Participant x Day Progress Matrix */}
            <div className="challenge-day-card">
              <div className="modular-card-header">
                <div className="modular-card-title-group">
                  <span className="card-squircle-badge"><IconComponent name="target" size={16} /></span>
                  <div>
                    <div className="eyebrow"><span className="eyebrow-dot" />ANALYTICS</div>
                    <h3>Participant Progress Matrix</h3>
                  </div>
                </div>
              </div>

              {loadingMatrix ? (
                <div className="loading-lines"><i /><i /><i /></div>
              ) : progressMatrix && progressMatrix.participants.length > 0 ? (
                <div className="progress-matrix-wrap">
                  <table className="progress-matrix-table">
                    <thead>
                      <tr>
                        <th>Participant</th>
                        {progressMatrix.days.map((d) => (
                          <th key={d.day_number}>D{d.day_number}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {progressMatrix.participants.map((p) => (
                        <tr key={p.user_id}>
                          <td style={{ textAlign: 'left', whiteSpace: 'nowrap' }}>
                            <strong>{p.full_name}</strong>
                          </td>
                          {progressMatrix.days.map((d) => {
                            const cell = progressMatrix.progressMatrix[`${p.user_id}_${d.day_number}`];
                            const cls = cell?.isComplete
                              ? 'matrix-cell-complete'
                              : cell?.partial > 0 || cell?.done > 0
                              ? 'matrix-cell-partial'
                              : 'matrix-cell-empty';
                            return (
                              <td key={d.day_number} className={cls}>
                                {cell?.isComplete ? '✓' : cell?.done > 0 ? `${cell.done}` : '—'}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p style={{ color: 'var(--ink-4)', textAlign: 'center', padding: 20 }}>
                  No participants have checked in yet.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ──────────────────────────────────────────────────────────────────────────
     RENDER: DEDICATED CREATE CHALLENGE FLOW
     ────────────────────────────────────────────────────────────────────────── */
  if (isCreatingChallenge) {
    return (
      <div className="challenges-page-container">
        <div className="create-challenge-view">
          {/* Back button */}
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setIsCreatingChallenge(false);
              setCreateStep(1);
            }}
            style={{ width: 'fit-content' }}
          >
            <IconComponent name="arrow" size={13} style={{ transform: 'rotate(180deg)' }} /> Back to Challenges
          </button>

          <div className="create-challenge-card">
            {/* Stepper Header */}
            <div className="create-stepper-header">
              <div>
                <div className="eyebrow"><span className="eyebrow-dot" />NEW SPRINT</div>
                <h2 style={{ margin: '4px 0', fontSize: 20, color: 'var(--ink)' }}>Create Challenge</h2>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-4)' }}>
                  Set up your daily sprint curriculum, duration, and participant rules.
                </p>
              </div>

              {/* Stepper progress indicator pills */}
              <div className="create-stepper-pills">
                <span className={`stepper-pill ${createStep === 1 ? 'active' : createStep > 1 ? 'completed' : ''}`}>
                  {createStep > 1 ? '✓' : '1'} Info & Dates
                </span>
                <span className={`stepper-pill ${createStep === 2 ? 'active' : createStep > 2 ? 'completed' : ''}`}>
                  {createStep > 2 ? '✓' : '2'} Rules & Privacy
                </span>
                <span className={`stepper-pill ${createStep === 3 ? 'active' : ''}`}>
                  3 Launch
                </span>
              </div>
            </div>

            {/* Step 1: Challenge Info */}
            {createStep === 1 && (
              <div className="form-stack">
                <label className="field-label">
                  Challenge Title *
                  <input
                    type="text"
                    required
                    className="clean-input"
                    placeholder="e.g. 30-Day LeetCode Grind"
                    maxLength={80}
                    value={createTitle}
                    onChange={(e) => setCreateTitle(e.target.value)}
                  />
                </label>

                <label className="field-label">
                  Description
                  <textarea
                    placeholder="What will participants achieve? Provide guidelines, rules, or motivations..."
                    rows={3}
                    maxLength={1000}
                    value={createDesc}
                    onChange={(e) => setCreateDesc(e.target.value)}
                    style={{
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--r-md)',
                      padding: 12,
                      color: 'var(--ink)',
                      fontSize: 13.5,
                      resize: 'vertical',
                      width: '100%',
                    }}
                  />
                </label>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <label className="field-label">
                    Duration in Days (1–100) *
                    <input
                      type="number"
                      min={1}
                      max={100}
                      required
                      className="clean-input"
                      value={createDuration}
                      onChange={(e) => setCreateDuration(parseInt(e.target.value, 10) || 30)}
                    />
                  </label>
                  <label className="field-label">
                    Start Date *
                    <input
                      type="date"
                      required
                      className="clean-input"
                      value={createStartDate}
                      onChange={(e) => setCreateStartDate(e.target.value)}
                    />
                  </label>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
                  <button
                    type="button"
                    className="primary-button"
                    disabled={!createTitle.trim()}
                    onClick={() => setCreateStep(2)}
                  >
                    Next: Rules & Privacy <IconComponent name="arrow" size={14} />
                  </button>
                </div>
              </div>
            )}

            {/* Step 2: Settings & Visibility */}
            {createStep === 2 && (
              <form onSubmit={handleCreateSubmit} className="form-stack">
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <label className="field-label">
                    Visibility
                    <select
                      value={createVisibility}
                      onChange={(e) => setCreateVisibility(e.target.value as any)}
                      className="clean-input"
                    >
                      <option value="public">Public (browsable in discovery feed)</option>
                      <option value="private">Private (accessible only with join code)</option>
                    </select>
                  </label>

                  <label className="field-label">
                    Notes Visibility
                    <select
                      value={createNotesVisibility}
                      onChange={(e) => setCreateNotesVisibility(e.target.value as any)}
                      className="clean-input"
                    >
                      <option value="private">Private (only you & the participant)</option>
                      <option value="everyone">Everyone (public notes)</option>
                    </select>
                  </label>
                </div>

                <label className="field-label">
                  Max Participants
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    className="clean-input"
                    value={createMaxParticipants}
                    onChange={(e) => setCreateMaxParticipants(parseInt(e.target.value, 10) || 500)}
                  />
                </label>

                <div style={{ display: 'flex', gap: 12, marginTop: 12 }}>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setCreateStep(1)}
                  >
                    Back to Info
                  </button>
                  <button
                    type="submit"
                    className="primary-button"
                    disabled={creating}
                    style={{ flex: 1 }}
                  >
                    {creating ? 'Creating Challenge...' : 'Finish & Launch Challenge'}
                  </button>
                </div>
              </form>
            )}

            {/* Step 3: Success with Join Code */}
            {createStep === 3 && (
              <div className="create-success-box">
                <div className="create-success-icon">🎉</div>
                <h3 style={{ margin: 0, fontSize: 20, color: 'var(--ink)' }}>Challenge Created!</h3>
                <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink-3)' }}>
                  Your challenge is live! Share this unique 4-character join code with participants:
                </p>

                {createdCodeResult && (
                  <div className="create-code-highlight-box">
                    <span className="create-code-text">{createdCodeResult}</span>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => {
                        void navigator.clipboard.writeText(createdCodeResult);
                        onMessage('Join code copied to clipboard!');
                      }}
                      title="Copy code"
                    >
                      <IconComponent name="copy" size={14} /> Copy
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  className="primary-button"
                  style={{ width: '100%', maxWidth: 360, marginTop: 8 }}
                  onClick={() => {
                    setIsCreatingChallenge(false);
                    setCreateStep(1);
                    if (createdChallengeId) selectChallenge(createdChallengeId);
                  }}
                >
                  Go to Challenge Curriculum
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  /* ──────────────────────────────────────────────────────────────────────────
     RENDER: CHALLENGES BROWSER / DISCOVER FEED
     ────────────────────────────────────────────────────────────────────────── */
  const currentList = activeTab === 'discover' ? discoverList : activeTab === 'mine' ? myList : createdList;

  return (
    <div className="challenges-page-container">
      {/* Top Header & Join with Code */}
      <div className="challenges-header-row">
        <div className="challenges-header-left">
          <div className="eyebrow"><span className="eyebrow-dot" />COMMUNITY SPRINT</div>
          <h1>Challenges & Sprints</h1>
          <p>Join focused daily sprints, conquer goals together, and track real progress.</p>
        </div>

        <div className="challenges-header-actions">
          {/* Join with Code Input */}
          <form onSubmit={handleJoinByCode} className="challenges-code-bar">
            <input
              type="text"
              className="challenges-code-input"
              placeholder="Enter 4-char code"
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
              maxLength={8}
            />
            <button
              type="submit"
              className="challenges-code-btn"
              disabled={!joinCodeInput.trim() || joiningByCode}
            >
              {joiningByCode ? 'Joining...' : 'Join'}
            </button>
          </form>

          {/* Create Challenge Button */}
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              setIsCreatingChallenge(true);
              setCreateStep(1);
            }}
          >
            <IconComponent name="plus" size={14} /> Create Challenge
          </button>
        </div>
      </div>

      {/* Tabs Row: 1. Ongoing Challenges, 2. Created by Me, 3. Joined Challenges */}
      <div className="challenges-tabs-bar">
        <button
          type="button"
          className={`challenges-tab-btn ${activeTab === 'discover' ? 'active' : ''}`}
          onClick={() => setActiveTab('discover')}
        >
          <IconComponent name="spark" size={14} />
          <span>Ongoing Challenges</span>
          <span className="challenges-tab-count">{discoverList.length}</span>
        </button>

        <button
          type="button"
          className={`challenges-tab-btn ${activeTab === 'created' ? 'active' : ''}`}
          onClick={() => setActiveTab('created')}
        >
          <IconComponent name="edit" size={14} />
          <span>Created by Me</span>
          <span className="challenges-tab-count">{createdList.length}</span>
        </button>

        <button
          type="button"
          className={`challenges-tab-btn ${activeTab === 'mine' ? 'active' : ''}`}
          onClick={() => setActiveTab('mine')}
        >
          <IconComponent name="target" size={14} />
          <span>Joined Challenges</span>
          <span className="challenges-tab-count">{myList.length}</span>
        </button>
      </div>

      {/* Search Filter for Ongoing Challenges */}
      {activeTab === 'discover' && (
        <div className="challenges-search-bar">
          <IconComponent name="search" size={16} />
          <input
            type="text"
            placeholder="Search ongoing challenges by title, author, or keywords..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      )}

      {/* Challenge Cards Stack */}
      {loadingDiscover || loadingLists ? (
        <div className="loading-lines"><i /><i /><i /></div>
      ) : currentList.length > 0 ? (
        <div className="challenges-card-stack">
          {currentList.map((item) => (
            <div
              key={item.id}
              className="challenge-row-card"
              onClick={() => selectChallenge(item.id)}
            >
              <div className="challenge-card-top">
                <div className="challenge-card-main">
                  <div className="challenge-card-title-row">
                    <h3>{item.title}</h3>
                    <span className={`challenge-badge ${item.status}`}>{item.status}</span>
                    <span className={`challenge-badge ${item.visibility}`}>{item.visibility}</span>
                    {item.is_organizer && <span className="challenge-badge organizer">Organizer</span>}
                  </div>

                  {/* Prominent Author Profile Display */}
                  <div className="challenge-card-author-row">
                    <span className="author-tag-prefix">Author:</span>
                    <strong className="author-tag-name">{item.organizer_name || item.organizer_username || 'Anonymous'}</strong>
                    {item.organizer_username && (
                      <span className="author-tag-handle">(@{item.organizer_username})</span>
                    )}
                  </div>

                  <p className="challenge-card-desc">{item.description || 'No description provided.'}</p>

                  {/* Metadata Row */}
                  <div className="challenge-meta-row">
                    <span className="challenge-meta-item">
                      <IconComponent name="calendar" size={13} />
                      <span>{item.duration_days} Days · Starts {dateLabel(item.start_date)}</span>
                    </span>
                    <span className="challenge-meta-item">
                      <IconComponent name="users" size={13} />
                      <span><strong>{item.participant_count || 1}</strong> enrolled</span>
                    </span>
                  </div>

                  {/* Direct Copy Code Pill on "Created by Me" Cards */}
                  {activeTab === 'created' && item.join_code && (
                    <div className="card-direct-code-badge" onClick={(e) => e.stopPropagation()}>
                      <span className="code-label">Join Code:</span>
                      <code className="code-value">{item.join_code}</code>
                      <button
                        type="button"
                        className="code-copy-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigator.clipboard.writeText(item.join_code!);
                          onMessage(`Join code ${item.join_code} copied to clipboard!`);
                        }}
                        title="Copy join code to share"
                      >
                        <IconComponent name="copy" size={12} />
                        <span>Copy Code</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="challenge-card-actions">
                  {activeTab === 'created' ? (
                    <button
                      type="button"
                      className="secondary-button"
                      style={{ padding: '8px 16px', fontSize: 13 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        selectChallenge(item.id);
                      }}
                    >
                      <IconComponent name="edit" size={13} /> Manage Sprint
                    </button>
                  ) : item.is_joined ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                      <span className="status-tag status-tag-completed" style={{ padding: '6px 12px' }}>
                        <span className="status-tag-dot" /> Joined
                      </span>
                      <button
                        type="button"
                        className="text-button"
                        style={{ fontSize: 12.5 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          selectChallenge(item.id);
                        }}
                      >
                        Track Progress <IconComponent name="arrow" size={11} />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="primary-button"
                      style={{ padding: '8px 16px', fontSize: 13 }}
                      onClick={(e) => handleOneClickJoin(item.id, e)}
                    >
                      Join <IconComponent name="arrow" size={13} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}

          {/* Load More for Discover */}
          {activeTab === 'discover' && discoverCursor && (
            <button
              type="button"
              className="secondary-button"
              style={{ margin: '10px auto', padding: '10px 24px' }}
              onClick={() => loadDiscover(true)}
              disabled={loadingDiscover}
            >
              Load more challenges
            </button>
          )}
        </div>
      ) : (
        <div style={{ textAlign: 'center', padding: 48, background: 'var(--surface)', borderRadius: 'var(--r-xl)', border: '1px solid var(--border)' }}>
          <span className="stat-card-icon" style={{ margin: '0 auto 12px' }}>
            <IconComponent name="flag" size={20} />
          </span>
          <h3 style={{ color: 'var(--ink)', margin: '0 0 6px' }}>No challenges found</h3>
          <p style={{ color: 'var(--ink-3)', margin: '0 0 16px', fontSize: 14 }}>
            {activeTab === 'discover'
              ? 'Be the first to create an inspiring challenge for the community!'
              : activeTab === 'mine'
              ? 'You have not joined any challenges yet. Discover one above or enter a code!'
              : 'You have not created any challenges yet.'}
          </p>
          <button
            type="button"
            className="primary-button"
            style={{ margin: '0 auto' }}
            onClick={() => {
              setIsCreatingChallenge(true);
              setCreateStep(1);
            }}
          >
            <IconComponent name="plus" size={14} /> Create a Challenge
          </button>
        </div>
      )}
    </div>
  );
}
