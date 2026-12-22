import { initialState, type GameState } from '../game/data'

const GUEST_SAVE_KEY = 'todoing-guest-backup-v1'

export function saveGuestSnapshot(state: GameState) {
  try {
    localStorage.setItem(GUEST_SAVE_KEY, JSON.stringify(state))
  } catch {
    /* The main local save still works when storage is available. */
  }
}

export function loadGuestSnapshot(): GameState {
  try {
    const raw = localStorage.getItem(GUEST_SAVE_KEY)
    if (raw) {
      const saved = JSON.parse(raw)
      if (saved.version === 1 && Array.isArray(saved.selected) && Array.isArray(saved.owned)) {
        return { ...initialState, ...saved }
      }
    }
  } catch {
    /* Start a fresh guest save if the backup is unavailable. */
  }
  return { ...initialState }
}
