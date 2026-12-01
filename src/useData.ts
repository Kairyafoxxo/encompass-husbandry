import { useLiveQuery } from 'dexie-react-hooks';
import { db, getProfile, type Animal, type CareEvent, type Profile, type Rack } from './db';

export interface Data {
  loaded: boolean;
  animals: Animal[];
  racks: Rack[];
  events: CareEvent[];
  profile: Profile;
}

const EMPTY: Data = { loaded: false, animals: [], racks: [], events: [], profile: { id: 'me', name: '', onboarded: false } };

/** Everything the screens need, kept live: any write anywhere re-renders. */
export function useData(): Data {
  return (
    useLiveQuery(async () => {
      const [animals, racks, events, profile] = await Promise.all([
        db.animals.orderBy('name').toArray(),
        db.racks.orderBy('name').toArray(),
        db.events.toArray(),
        getProfile()
      ]);
      return { loaded: true, animals, racks, events, profile };
    }, []) ?? EMPTY
  );
}
