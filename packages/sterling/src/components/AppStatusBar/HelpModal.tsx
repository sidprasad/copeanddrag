import { Modal, ModalBody, ModalCloseButton,
         ModalContent, ModalFooter, ModalHeader, ModalOverlay, Center,
         Box, Link,
         Divider} from '@chakra-ui/react';
import { useSterlingSelector } from 'sterling/src/state/hooks';
import { selectMainView, selectHostName } from 'sterling/src/state/selectors';

interface HelpProps {
  isOpen: boolean,
  onClose: () => void
}
        
export const TEXT_close_help_modal = "Close"

/**
 * A modal dialogue box that shows some simple help information on
 * interacting with Cope and Drag in various visualizers.
 */
export function HelpModal({isOpen, onClose}: HelpProps) {  
  const hostName = useSterlingSelector(selectHostName);
  const mainView = useSterlingSelector(selectMainView);
 
  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
      >
        <ModalOverlay />
        <ModalContent maxW="70rem" >
          <ModalHeader><Center>Using {hostName || 'Cope and Drag'}</Center></ModalHeader>
          <ModalCloseButton />

          <ModalBody pb={6}>
            <Box as="ul" listStyleType="circle">
                <li>Use the <strong>evaluator</strong> tab to query the value of expressions and constraints.</li>
                <li>Use <strong>Explorer</strong> to return to an earlier result.</li>
                {!hostName && <li>Read the full <Link color="blue.500" fontWeight="semibold" href="https://www.siddharthaprasad.com/copeanddrag/cnd/" isExternal>Cope and Drag documentation</Link> for a complete guide.</li>}
            </Box>
            <Divider orientation="horizontal" colorScheme="blackAlpha" />
            {mainView === 'ScriptView' && <ScriptViewHelp/>}
            {mainView === 'GraphView' && <GraphViewHelp/>}
            {mainView === 'TableView' && <TableViewHelp/>}
          </ModalBody>

        </ModalContent>
      </Modal>
    </>
  )
}

function GraphViewHelp() {
    return (
      <>
      <Center><strong>Graph View</strong></Center>
      <Box as="ul" listStyleType="circle">
        <li><strong>Zoom</strong> with the mouse wheel or with <em>two fingers</em> on the trackpad.</li>
        <li>The <strong>time</strong> tab will let you adjust the layout according to time index, if 
          that is appropriate for your model. In a Temporal model, you'll see a minimap and have the option 
          to move back and forth in time. In a model that isn't explicitly temporal, you can still declare 
          a sig as the time index and use it to navigate.</li>
        <li>The <strong>layout</strong> tab opens the Spytial interface, which gives more control over your instance diagram.</li>
      </Box></>)
}
function ScriptViewHelp() {
    return (
    <>
      <Center><strong>Script View</strong></Center>
      <Box as="ul" listStyleType="circle">
      </Box></>)
}
function TableViewHelp() {
    return (
    <>
        <Center><strong>Table View</strong></Center>
        <Box as="ul" listStyleType="circle">
        </Box></>)    
}
