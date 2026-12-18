import { DatumParsed } from '@/sterling-connection';

export type EvidenceFocus = { clause: number; binding?: number };

export interface DataState {
  // the id of the active datum
  active: string | null;
  // data stored by datum id
  datumById: Record<string, DatumParsed<any>>;
  // an ordered array of datum ids
  datumIds: string[];
  // The original UNSAT result owns the search, even while viewing a witness.
  searches: Record<string, { from: string; keep: number[] }>;
  // Store actual navigation links. Forge prepends and Alloy appends to previous.
  previousWitness: Record<string, string>;
  // Focus belongs to this result, independent of solver rule selections.
  evidenceFocus: Record<string, EvidenceFocus>;
}

/**
 * Create an empty data state.
 */
export const newDataState = (): DataState => {
  return {
    active: null,
    datumById: {},
    datumIds: [],
    searches: {},
    previousWitness: {},
    evidenceFocus: {}
  };
};
