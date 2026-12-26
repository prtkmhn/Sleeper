import { sessionById } from '../../../core/sessions';
import { useSession } from '../../../state/session';
import { Page, Rings, useRide } from '../kit';
import './calm.css';

/** Everything else: nine small rings, and one quiet question. `where.ts` says where each old tool has gone. */
export function More() {
  const { go, tool, sheet, say } = useRide(), s = useSession(), guided = s.sessionId ? sessionById(s.sessionId) : undefined;
  // Whatever leads you ends here: the song goes on.
  const end = guided && (() => { tool('end'); say('The music plays on'); });
  return <Page title="More" right={end && { icon: 'x', label: 'End', name: `End ${guided.name}`, onClick: end }}>{(box) => {
    const foot = (box.h < 480 ? 46 : 70) * box.u;
    return <>
      <Rings box={{ ...box, x0: box.x0 + 12 * box.u, x1: box.x1 - 12 * box.u, y1: box.y1 - foot }} cols={3} r={46} row={148} under={27} lift={.3} label="More" items={[
        { id: 'guided', under: 'Guided', icon: 'sprout', on: !!guided && !guided.journey, onOpen: (at) => go('guided', at) },
        { id: 'focus', under: 'Focus', icon: 'target', on: s.timerKind === 'intervals' && !guided, onOpen: (at) => go('focus', at) },
        { id: 'mood', under: 'Mood', icon: 'smile', onOpen: (at) => go('mood', at) },
        { id: 'nature', under: 'Nature', icon: 'cloud-rain', onOpen: (at) => go('nature', at) },
        { id: 'body', under: 'Body', icon: 'heart-pulse', on: !!s.heartDevice || s.stepsOn, onOpen: (at) => go('body', at) },
        { id: 'map', under: 'Map', icon: 'map', onOpen: () => tool('map') },
        { id: 'journey', under: 'Journey', icon: 'hourglass', on: !!guided?.journey, onOpen: () => tool('journey') },
        { id: 'help', under: 'Help', icon: 'circle-question-mark', onOpen: (at) => go('help', at) },
        { id: 'settings', under: 'Settings', icon: 'settings', onOpen: (at) => go('settings', at) },
      ]} />
      <div className="more-low" style={{ bottom: box.h - box.y1 + (box.h < 480 ? 0 : 10) * box.u }}>
        {guided && <span role="status">{guided.name} is on</span>}
        <button type="button" className="quiet-word" onClick={() => sheet('feel')}>How is it?</button>
      </div>
    </>;
  }}</Page>;
}
