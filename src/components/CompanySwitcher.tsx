import { createContext, useContext } from "react";
import { Button } from "./CompanyControls";
import type { World } from "./WorldDetails";

interface CompanyNavigation {
  current: World | null;
  worlds: World[];
  open: (id: string) => void;
  create: () => void;
  showDirectory: () => void;
}

export const CompanyNavigationContext = createContext<CompanyNavigation | null>(null);

export function CompanySwitcher({showWorld=false}:{showWorld?:boolean}) {
  const navigation = useContext(CompanyNavigationContext);
  if (!navigation?.current) return null;
  const { current, worlds, open, create } = navigation;
  const active = worlds.filter(world => !world.archived);
  const archived = worlds.filter(world => world.archived);

  return <nav aria-label="Company navigation" className="company-switcher">
    {showWorld&&<Button variant="ghost" onClick={navigation.showDirectory}>World directory</Button>}
    <label>Company{" "}
      <select aria-label="Switch company" value={current.id} onChange={event => open(event.target.value)}>
        {!!active.length && <optgroup label="Active companies">
          {active.map(world => <option key={world.id} value={world.id}>{world.name}</option>)}
        </optgroup>}
        {!!archived.length && <optgroup label="Archived companies">
          {archived.map(world => <option key={world.id} value={world.id}>{world.name} (archived)</option>)}
        </optgroup>}
      </select>
    </label>
    <Button onClick={create}>New company</Button>
  </nav>;
}
