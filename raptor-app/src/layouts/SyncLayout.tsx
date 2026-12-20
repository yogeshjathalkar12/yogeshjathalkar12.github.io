import { Outlet } from 'react-router-dom';
import SubNav from '../components/SubNav';

// Same shape as CrmLayout.tsx's sub-nav tabs - this section is the
// desktop app's synced data (pipeline/DNA/dossiers/pitches/competitors),
// which previously landed in Supabase with zero webapp visibility.
export default function SyncLayout() {
  return (
    <div style={{ padding: '2rem', height: '100%', display: 'flex', flexDirection: 'column' }}>
      <SubNav label="Synced data" tabs={[
          { name: 'Pipeline', path: '/sync/pipeline' },
          { name: 'DNA', path: '/sync/dna' },
          { name: 'Dossiers', path: '/sync/dossiers' },
          { name: 'Pitches', path: '/sync/pitches' },
          { name: 'Competitors', path: '/sync/competitors' },
        ]} />

      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <Outlet />
      </div>
    </div>
  );
}
