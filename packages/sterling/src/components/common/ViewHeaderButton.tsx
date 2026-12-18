import { Button, buttonClicked } from '@/sterling-connection';
import { PaneHeaderButton } from '@/sterling-ui';
import { Tooltip } from '@chakra-ui/react';
import { useCallback } from 'react';
import { useSterlingDispatch, useSterlingSelector } from '../../state/hooks';
import {
  selectDatumById,
  selectDatumIsTrace,
  selectTimeIndex
} from '../../state/selectors';

interface ViewHeaderButtonProps {
  datumId: string;
  button: Button;
  generatorId?: string;
}

const ViewHeaderButton = (props: ViewHeaderButtonProps) => {
  const dispatch = useSterlingDispatch();
  const { datumId, button, generatorId } = props;
  const { text, onClick, mouseover } = button;

  const state = useSterlingSelector((s) => {
    const datum = selectDatumById(s, datumId);
    return datum && selectDatumIsTrace(s, datum)
      ? selectTimeIndex(s, datum)
      : undefined;
  });

  const handleClick = useCallback(() => {
    dispatch(
      buttonClicked({
        id: datumId,
        onClick: onClick,
        context: {
          generatorName: generatorId,
          id: datumId,
          ...(state === undefined ? {} : { state })
        }
      })
    );
  }, [datumId, onClick, generatorId, state, dispatch]);

  return (
    <Tooltip hasArrow label={mouseover} isDisabled={mouseover === undefined}>
      <PaneHeaderButton onClick={handleClick}>{text}</PaneHeaderButton>
    </Tooltip>
  );
};

export { ViewHeaderButton };
