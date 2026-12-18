import { DatumParsed } from '@/sterling-connection';
import { Icon } from '@chakra-ui/react';
import { MouseEvent } from 'react';
import { FaFilm } from 'react-icons/fa';
import { GoTerminal } from 'react-icons/go';
import { GiFilmProjector } from 'react-icons/gi';
import { useSterlingSelector } from '../../../../../state/hooks';
import {
  selectDatumIsStateful,
  selectDatumIsStatefulProjected
} from '../../../../../state/selectors';
import { Row, RowItem } from './Row';

interface ListViewDatumItemProps {
  datum: DatumParsed<any>;
  active: boolean;
  onClickItem: (event: MouseEvent, datum: DatumParsed<any>) => void;
}

const ListViewDatumItem = (props: ListViewDatumItemProps) => {
  const { datum, active, onClickItem } = props;
  const statefulNative = useSterlingSelector((state) =>
    selectDatumIsStateful(state, datum)
  );
  const statefulProjected = useSterlingSelector((state) =>
    selectDatumIsStatefulProjected(state, datum)
  );
  const report = datum.nearMiss;
  const summary = report?.violations
    ?.map(
      ({ formula }) => formula.predicate || formula.signature || formula.text
    )
    .join(', ');
  const label = report?.violations
    ? `Counterfactual ${report.previous?.length || 1}`
    : report?.reason
    ? 'No counterfactual'
    : datum.nearMissOptions
    ? 'UNSAT'
    : `Instance ${datum.id}`;
  const cn = active ? 'text-on-accent bg-accent' : '';

  return (
    <Row
      aria-current={active || undefined}
      onClick={(event) => onClickItem(event, datum)}
    >
      <RowItem className={cn} title={summary ? `${label} (${summary})` : label}>
        {label}
        {summary && <span className='block truncate text-xs'>{summary}</span>}
      </RowItem>
      <RowItem className={cn}>
        {datum.evaluator && <Icon as={GoTerminal} />}
      </RowItem>
      <RowItem className={cn}>
        {statefulNative && <Icon as={FaFilm} />}
        {statefulProjected && <Icon as={GiFilmProjector} />}
      </RowItem>
    </Row>
  );
};

export { ListViewDatumItem };
