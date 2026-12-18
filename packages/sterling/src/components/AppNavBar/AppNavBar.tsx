import { useEffect } from 'react';
import { useSterlingSelector } from '../../state/hooks';
import { selectActiveDatum, selectHostName } from '../../state/selectors';
import { NavBar } from '@/sterling-ui';
import { Spacer } from '@chakra-ui/react';
import { NavConnection } from './NavConnection';
import { NavDatumInfo } from './NavDatumInfo';
import { OverflowMenu } from './OverflowMenu';
import { PanelToggle } from './PanelToggle';
import { ThemeToggle } from './ThemeToggle';
import { ViewMenu } from './ViewMenu';

const AppNavBar = () => {
  const hostName = useSterlingSelector(selectHostName);
  const datum = useSterlingSelector(selectActiveDatum);
  const diagnostic = datum?.nearMiss || datum?.nearMissOptions;
  const rulesOnly = datum?.nearMissOptions || datum?.nearMiss?.reason;
  useEffect(() => {
    if (!hostName) return;
    const oldTitle = document.title;
    document.title = hostName;
    return () => { document.title = oldTitle; };
  }, [hostName]);
  return (
    <NavBar className={diagnostic ? 'border-b border-rule' : 'shadow'}>
      {hostName && <strong className="max-w-[25vw] truncate px-2 text-sm">{hostName}</strong>}
      {!rulesOnly && <ViewMenu />}
      <NavDatumInfo />
      <Spacer />
      {!diagnostic && <NavConnection />}
      <PanelToggle />
      <ThemeToggle />
      <OverflowMenu />
    </NavBar>
  );
};

export { AppNavBar };
