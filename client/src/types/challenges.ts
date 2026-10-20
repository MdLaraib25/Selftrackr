export interface ChallengeTask {
  id: string;
  day_id: string;
  title: string;
  description: string;
  link_url?: string | null;
  link_label?: string | null;
  est_minutes?: number | null;
  order_index: number;
  my_status?: 'pending' | 'done' | 'partial' | 'not_done';
  my_partial_pct?: number;
  my_note?: string;
}

export interface ChallengeDay {
  id: string;
  challenge_id: string;
  day_number: number;
  title: string;
  announcement: string;
  tasks: ChallengeTask[];
}

export interface ChallengeItem {
  id: string;
  organizer_id: string;
  title: string;
  description: string;
  duration_days: number;
  start_date: string;
  visibility: 'public' | 'private';
  join_code?: string;
  notes_visibility: 'private' | 'everyone';
  max_participants: number;
  status: 'active' | 'closed';
  created_at: string;
  organizer_username?: string;
  organizer_name?: string;
  participant_count?: number;
  is_organizer?: boolean;
  is_joined?: boolean;
  joined_at?: string;
}

export interface ChallengeProgressStats {
  progressSoFar: number;
  progressOverall: number;
  totalTasksSoFar: number;
  completedSoFar: number;
  totalTasksOverall: number;
  completedOverall: number;
}

export interface ChallengeDetailResponse {
  challenge: ChallengeItem;
  days: ChallengeDay[];
  currentDayNumber: number;
  stats: ChallengeProgressStats;
}

export interface ChallengeLeaderboardRow {
  rank: number;
  userId: string;
  username: string;
  fullName: string;
  profession?: string;
  progressPct: number;
  completedFraction: string;
  isCurrentUser: boolean;
  streak?: number;
}

export interface ChallengeMember {
  userId: string;
  username: string;
  fullName: string;
  joinedAt: string;
  isOrganizer: boolean;
  doneTasks: number;
  partialTasks: number;
  completedSoFar: number;
  progressPct: number;
}

export interface ChallengeMembersResponse {
  totalMembers: number;
  currentDayNumber: number;
  totalTasksSoFar: number;
  totalTasksOverall: number;
  members: ChallengeMember[];
}
