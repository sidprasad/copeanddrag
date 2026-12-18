import { current, PayloadAction } from '@reduxjs/toolkit';
import { DataState, EvidenceFocus } from './data';

function evidenceFocused(
  state: DataState,
  { payload: { id, focus } }: PayloadAction<{ id: string; focus?: EvidenceFocus }>
) {
  if (focus) state.evidenceFocus[id] = focus;
  else delete state.evidenceFocus[id];
}

/**
 * Set the active datum id.
 */
function activeDatumSet(state: DataState, action: PayloadAction<string>) {
  state.active = action.payload;
}

/**
 * Dump the data state to console.
 */
function dumpClicked(state: DataState) {
  console.log(current(state));
}

export default {
  activeDatumSet,
  evidenceFocused,
  dumpClicked
};
