import { CHANNELS } from './channels';
import { fmtNum, named } from './insights';
import { Shell } from './pagekit';
import type { PageProps } from './pagekit';
import { Notice, Tile, TileRow } from './ui';

const channel = CHANNELS.find((c) => c.key === 'crm')!;

/** HubSpot: contacts both ways and call summaries as notes, only ever added. While the server does not offer it, the page says so. */
export default function HubSpotPage(props: PageProps) {
  const sigs = props.data.signals.crm || [];
  const total = (name: string) => fmtNum(named(sigs, name).reduce((sum, s) => sum + (s.value || 0), 0));
  const offered = props.providers.some((p) => p.provider === 'hubspot');
  return (
    <>
      <Shell channel={channel} props={props}>
        <TileRow>
          <Tile label="Contacts added to Raptor" value={total('contacts_added_to_raptor')} sub="last two months" />
          <Tile label="Contacts added to HubSpot" value={total('contacts_added_to_hubspot')} sub="last two months" />
          <Tile label="Call summaries added" value={total('call_notes_added')} sub="last two months" />
        </TileRow>
      </Shell>
      {props.providers.length > 0 && !offered ? <Notice tone="info">HubSpot is not open yet.</Notice> : null}
    </>
  );
}
