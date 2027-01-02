export interface Repo {
  id: number;
  name: string;
  owner: string;
  fullName: string;
  htmlUrl: string;
  description: string;
  language: string | null;
  stars: number;
  forks: number;
  watchers: number;
  openIssues: number;
  sizeKb: number | null;
  license: string | null;
  topics: string[];
  inTopicBlood: boolean;
  fork: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  pushedAt: string;
  verifiedAt?: number;
  sources: string[];
  hasPackageBlood: boolean;
  hasWorkspaceBlood: boolean;
  workspaceMembers: string[];
  /** .blood files anywhere in the repo (lower bound for truncated trees / sweep-only evidence). Optional for old snapshots. */
  bloodFileCount?: number;
  /** package.blood in a subdirectory (root manifest is hasPackageBlood). */
  hasSubdirPackageBlood?: boolean;
  /** workspace.blood in a subdirectory (root manifest is hasWorkspaceBlood). */
  hasSubdirWorkspaceBlood?: boolean;
}

export interface Totals {
  topicBlood?: number;
  bloodLang?: number;
  bloodLanguage?: number;
  readmeMentions?: number;
  workspaceReadmeMentions?: number;
  toBlood?: number;
  inBlood?: number;
}

export interface Snapshot {
  repos: Repo[];
  totals: Totals;
  asOf: string;
  /** A saved snapshot was served because the registry could not be read. */
  warnings?: string[];
}
