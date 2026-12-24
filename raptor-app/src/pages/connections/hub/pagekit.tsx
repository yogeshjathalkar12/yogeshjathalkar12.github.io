import type { ReactNode } from 'react';
import type { Channel } from './channels';
import ConnectPanel from './ConnectPanel';
import type { Connection, ProviderInfo } from './core';
import type { HubData } from './insights';

export interface PageProps {
  data: HubData;
  providers: ProviderInfo[];
  reload: () => Promise<void>;
  canManage: boolean;
  goTo: (tab: string) => void;
}

/** The connections of one channel, as the full rows the screens need. */
export const connectionsOf = (data: HubData, channel: Channel): Connection[] => data.connections.filter((c) => channel.providers.includes(c.provider)) as Connection[];

// The frame every channel tab shares: the channel's name and one line about it, then ITS connections and the way to add one,
// then (once something is connected) the channel's own numbers and insights. `top` is for a channel that is a page of its own (SMS).
export function Shell({ channel, props, children, intro, top }: { channel: Channel; props: PageProps; children?: ReactNode; intro?: ReactNode; top?: boolean }) {
  const conns = connectionsOf(props.data, channel);
  const Title = top ? 'h2' : 'h3';
  return (
    <div>
      <header className="hb-top"><div><Title>{channel.label}</Title><p>{channel.blurb}</p></div></header>
      <ConnectPanel channel={channel} providers={props.providers} connections={props.data.connections as Connection[]} reload={props.reload} canManage={props.canManage} intro={intro} />
      {conns.length > 0 ? children : null}
    </div>
  );
}

export const grid = (min = 360): React.CSSProperties => ({ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${min}px), 1fr))`, gap: '0 14px' });
