import { NavLink } from 'react-router-dom';
import { GearIcon, GridIcon, PlusIcon, RackIcon, SunIcon } from './Icons';

export function TabBar({ onLog }: { onLog: () => void }) {
  const cls = ({ isActive }: { isActive: boolean }) => `tab${isActive ? ' active' : ''}`;
  return (
    <nav className="tabbar no-print" aria-label="Main">
      <NavLink to="/" end className={cls}>
        <SunIcon />
        <span>Today</span>
      </NavLink>
      <NavLink to="/animals" className={cls}>
        <GridIcon />
        <span>Animals</span>
      </NavLink>
      <button className="egg-btn iri tex" aria-label="Log an event" onClick={onLog}>
        <PlusIcon size={24} />
      </button>
      <NavLink to="/racks" className={cls}>
        <RackIcon />
        <span>Racks</span>
      </NavLink>
      <NavLink to="/settings" className={cls}>
        <GearIcon />
        <span>Settings</span>
      </NavLink>
    </nav>
  );
}
