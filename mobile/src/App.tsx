import { AppShell } from './app/AppShell';
import { mobileStorage } from './platform/storage';

export default function App() {
  return <AppShell storage={mobileStorage} />;
}
