import { AppShell } from './app/AppShell';
import { useLaunch, watchStorage } from './app/launch-screen';
import { LaunchGuard } from './app/LaunchGuard';
import { mobileStorage } from './platform/storage';

// Counted, so the launch screen knows when the first screen has its content.
const { storage, quiet } = watchStorage(mobileStorage);

function Start() {
  useLaunch(quiet);
  return <AppShell storage={storage} />;
}

export default function App() {
  return (
    <LaunchGuard>
      <Start />
    </LaunchGuard>
  );
}
