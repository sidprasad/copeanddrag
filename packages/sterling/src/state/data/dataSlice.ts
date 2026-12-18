import {
  buttonClicked,
  dataReceived,
  sterlingDisconnected
} from '@/sterling-connection';
import { createSlice } from '@reduxjs/toolkit';
import { DataState, newDataState } from './data';
import reducers from './dataReducers';
import extraReducers from './dataExtraReducers';

const initialState: DataState = newDataState();

const dataSlice = createSlice({
  name: 'data',
  initialState,
  reducers,
  extraReducers: (builder) =>
    builder
      .addCase(dataReceived, extraReducers.dataReceived)
      .addCase(buttonClicked, (state, { payload }) => {
        if (
          payload.onClick !== 'near-miss' ||
          !payload.id ||
          !state.datumById[payload.id]
        )
          return;
        const { originalId, keep } = payload.context;
        state.searches[originalId] = { from: payload.id, keep };
        delete state.failedSearches[payload.id];
        delete state.datumById[payload.id].diagnosticError;
      })
      .addCase(sterlingDisconnected, (state) => {
        state.searches = {};
      })
});

export const { activeDatumSet, dumpClicked, failedSearchCleared } =
  dataSlice.actions;
export default dataSlice.reducer;
