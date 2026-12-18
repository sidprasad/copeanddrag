import { DataJoinParsed } from '@/sterling-connection';
import { PayloadAction } from '@reduxjs/toolkit';
import { eachRight, forEach, indexOf, last, merge } from 'lodash-es';
import { DataState } from './data';

/**
 * Update stored data based on the contents of a data join.
 */
function dataReceived(state: DataState, action: PayloadAction<DataJoinParsed>) {
  const { enter, update, exit } = action.payload;

  /**
   * Add all entering data, checking that the datum id does not already exist.
   */
  if (enter) {
    let activate = true;
    eachRight(enter, (datum) => {
      const id = datum.id;
      if (!state.datumById[id]) {
        const report = datum.nearMiss;
        const request = report && state.searches[report.originalId];
        if (report && request) {
          // A failed refinement has no diagram of its own. Leave the witness
          // and its navigation history intact, including if the user moved on.
          if (
            report.reason &&
            state.datumById[request.from]?.nearMiss?.violations
          ) {
            state.failedSearches[request.from] = report.keep ?? request.keep;
            if (datum === last(enter)) activate = false;
            delete state.searches[report.originalId];
            return;
          }
          // Forge can omit keep on a failed search. Preserve the submitted
          // selection on that history entry, without mutating the wire payload.
          state.datumById[id] = {
            ...datum,
            nearMiss: { ...report, keep: report.keep ?? request.keep }
          };
          if (
            state.datumById[request.from]?.nearMiss?.violations &&
            !report.reason &&
            (report.previous?.length ?? 0) > 1
          ) {
            state.previousWitness[id] = request.from;
          }
          if (datum === last(enter)) activate = state.active === request.from;
          delete state.searches[report.originalId];
        } else {
          state.datumById[id] = datum;
        }
        state.datumIds.push(id);
      }
    });
    // ** Auto-load the last datum received **
    // Note well: this logic echoes the event-handler for dataReceive in the script
    // slice, and possibly other slices as well. If editing this, check!
    // These MUST be synched, or the wrong visualizer may load for an instance.
    const active = last(enter);
    if (active && activate) state.active = active.id;
  }

  /**
   * Update existing data
   */
  if (update) {
    forEach(update, (meta) => {
      const datumId = meta.id;
      if (state.datumById[datumId]) {
        merge(state.datumById[datumId], meta);
        const originalId =
          state.datumById[datumId].nearMiss?.originalId ?? datumId;
        if (
          state.searches[originalId]?.from === datumId &&
          (meta.diagnosticError ||
            (meta.nearMiss &&
              'more' in meta.nearMiss &&
              meta.nearMiss.more === 'exhausted'))
        ) {
          delete state.searches[originalId];
        }
      }
    });
  }

  /**
   * Remove data
   */
  if (exit) {
    forEach(exit, (datumId) => {
      if (state.datumById[datumId]) {
        // remove from the datumById object
        delete state.datumById[datumId];
        delete state.previousWitness[datumId];
        delete state.failedSearches[datumId];
        delete state.searches[datumId];

        // remove from the array of datum ids
        const index = indexOf(state.datumIds, datumId);
        if (index > -1) state.datumIds.splice(index, 1);

        // remove as active datum
        if (state.active === datumId) {
          state.active = state.datumIds.length ? state.datumIds[0] : null;
        }
      }
    });
  }
}

export default {
  dataReceived
};
