import { create } from 'zustand';
import {
  REQUIRED_REPETITIONS,
  type SessionKind,
  type SessionTiming,
} from '@/shared/api/activities.client';
import { readSessionDraft, writeSessionDraft } from './session-draft-storage';

interface SessionKey {
  userId: string;
  date: string;
  kind: SessionKind;
}

export interface SessionDraft extends SessionKey {
  startedAt: number;
  runningSince: number | null;
  elapsedMs: number;
  count: number;
  finishedAt: number | null;
}

export function matchesSession(draft: SessionDraft | null, key: SessionKey) {
  return (
    draft?.userId === key.userId &&
    draft.date === key.date &&
    draft.kind === key.kind
  );
}

export function elapsedMilliseconds(draft: SessionDraft, at: number) {
  return (
    draft.elapsedMs +
    (draft.runningSince === null ? 0 : Math.max(0, at - draft.runningSince))
  );
}

export function draftTiming(draft: SessionDraft): SessionTiming | null {
  const seconds = Math.floor(draft.elapsedMs / 1000);
  if (draft.finishedAt === null) return null;
  return {
    started_at: new Date(draft.startedAt).toISOString(),
    ended_at: new Date(draft.finishedAt).toISOString(),
    duration_seconds: seconds,
  };
}

function restore(): SessionDraft | null {
  try {
    return JSON.parse(readSessionDraft() ?? 'null') as SessionDraft | null;
  } catch {
    return null;
  }
}

interface SessionDraftStore {
  draft: SessionDraft | null;
  start: (key: SessionKey, at: number) => void;
  pause: (at: number) => void;
  resume: (at: number) => void;
  countOne: (at: number) => SessionDraft | null;
  finish: (at: number) => SessionDraft | null;
  clear: () => void;
}

export const useSessionDraft = create<SessionDraftStore>((set, get) => {
  const save = (draft: SessionDraft | null) => {
    set({ draft });
    try {
      writeSessionDraft(JSON.stringify(draft));
    } catch {
      // Storage can be unavailable in private browsing or while Android is
      // locked. The in-process timer remains usable.
    }
    return draft;
  };

  const ended = (draft: SessionDraft, at: number): SessionDraft => ({
    ...draft,
    elapsedMs: elapsedMilliseconds(draft, at),
    finishedAt: at,
    runningSince: null,
  });

  const finish = (at: number) => {
    const { draft } = get();
    if (!draft || draft.finishedAt !== null) return draft;
    return save(ended(draft, at));
  };

  return {
    draft: restore(),
    start: (key, at) => {
      if (!matchesSession(get().draft, key)) {
        save({
          ...key,
          startedAt: at,
          runningSince: at,
          elapsedMs: 0,
          count: 0,
          finishedAt: null,
        });
      }
    },
    pause: (at) => {
      const { draft } = get();
      if (!draft || draft.runningSince === null || at < draft.runningSince)
        return;
      save({
        ...draft,
        elapsedMs: elapsedMilliseconds(draft, at),
        runningSince: null,
      });
    },
    resume: (at) => {
      const { draft } = get();
      if (draft?.runningSince === null && draft.finishedAt === null)
        save({ ...draft, runningSince: at });
    },
    countOne: (at) => {
      const { draft } = get();
      if (
        draft?.kind !== 'repetition' ||
        draft.runningSince === null ||
        draft.count >= REQUIRED_REPETITIONS
      )
        return null;
      const count = draft.count + 1;
      const updated = { ...draft, count };
      if (count === REQUIRED_REPETITIONS) return save(ended(updated, at));
      save(updated);
      return null;
    },
    finish,
    clear: () => {
      save(null);
    },
  };
});
